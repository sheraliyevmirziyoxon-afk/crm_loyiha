import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { EmailService } from '../src/common/email/email.service.js';
import { RedisService } from '../src/common/redis/redis.service.js';
import { UPLOADS_DIR } from '../src/common/upload/photo-upload.js';
import { configureApp } from '../src/configure-app.js';
import { PrismaService } from '../src/core/database/prisma.service.js';
import { AuthService } from '../src/modules/auth/auth.service.js';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const PASSWORD = 'password1';

let app: INestApplication;
let prisma: PrismaService;
let sentCodes: string[] = [];

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete';
const call = (method: Method, path: string, token?: string, body?: object) => {
    const req = request(app.getHttpServer())[method](`/api/v1${path}`);
    if (token) req.set('Authorization', `Bearer ${token}`);
    return body ? req.send(body) : req;
};
const login = async (phone: string, password = PASSWORD, path = '/auth/login') =>
    (await call('post', path, undefined, { phone, password }).expect(200)).body.accessToken as string;
const id = async (req: request.Test) => {
    const res = await req;
    expect(res.status, JSON.stringify(res.body)).toBe(201);
    return (Array.isArray(res.body.data) ? res.body.data[0].id : res.body.data.id) as number;
};

let counter = 0;
const phone = () => `+99890${String(1_000_000 + ++counter)}`;
const person = (branch_id: number, extra: object = {}) => ({
    fullname: 'Test Person', phone: phone(), email: `user${counter}@example.com`,
    birthdate: '2000-01-31', gender: 'male', password: PASSWORD, branch_id, ...extra,
});
const staffData = (branch_id: number, extra: object = {}) => ({ ...person(branch_id), role: 'admin', ...extra });
const courseData = (branchId: number, extra: object = {}) => ({
    name: `Course ${++counter}`, duration_minutes: 120, duration_month: 3, price: 500000,
    description: 'desc', branchIds: [branchId], ...extra,
});

/** Bitta markaz: creator, filial, admin. */
async function makeCenter(superadmin: string) {
    const centerId = await id(call('post', '/centers', superadmin, { name: `Center ${++counter}` }));
    const creatorPhone = phone();
    await call('post', `/creators/${centerId}`, superadmin, { fullname: 'Creator', phone: creatorPhone, email: 'creator@example.com', gender: 'female', password: PASSWORD }).expect(201);
    const creator = await login(creatorPhone, PASSWORD, '/auth/login/creator');
    const branchId = await id(call('post', '/branches', creator, { name: `Branch ${counter}`, phone: phone(), address: 'Tashkent' }));
    const adminData = staffData(branchId);
    const adminId = await id(call('post', '/staff', creator, adminData));
    return { centerId, creatorPhone, creator, branchId, adminId, adminData, admin: await login(adminData.phone) };
}
type Center = Awaited<ReturnType<typeof makeCenter>>;

let superadmin: string;
let a: Center;
let b: Center;

beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(EmailService)
        .useValue({ sendOtp: async (_email: string, code: string) => { sentCodes.push(code); } })
        .compile();
    app = module.createNestApplication({ logger: ['error'] });
    configureApp(app);
    prisma = app.get(PrismaService);
    await prisma.$connect();
    await prisma.$executeRaw`TRUNCATE "centers", "Creators", "Branches", "Staff", "Rooms", "Courses", "Teachers", "Groups", "Students", "TeachersGroup", "GroupStudents" RESTART IDENTITY CASCADE`;
    await app.init();
    superadmin = await login('+998900000000', 'super-password');
    // id'lar jadvallar orasida mos kelib qolmasin: xato bog'lanish tasodifan ishlab ketadi
    await prisma.$executeRaw`ALTER SEQUENCE "Creators_id_seq" RESTART WITH 5000`;
    a = await makeCenter(superadmin);
    b = await makeCenter(superadmin);
});

afterAll(async () => {
    await app?.close();
});

describe('auth', () => {
    it("token ichida parol va shaxsiy ma'lumot yo'q", () => {
        const payload = JSON.parse(Buffer.from(a.admin.split('.')[1], 'base64url').toString());
        expect(Object.keys(payload).sort()).toEqual(['exp', 'iat', 'id', 'type']);
    });

    it("noto'g'ri parol va noma'lum raqam bir xil javob oladi", async () => {
        const wrong = await call('post', '/auth/login', undefined, { phone: a.adminData.phone, password: 'wrong-password' }).expect(401);
        const unknown = await call('post', '/auth/login', undefined, { phone: phone(), password: 'wrong-password' }).expect(401);
        expect(wrong.body).toEqual(unknown.body);
    });

    it('telefon har xil yozilsa ham taniladi', async () => {
        await login(a.adminData.phone.slice(4));
    });

    it('token talab qilinadi va rol tekshiriladi', async () => {
        for (const path of ['/centers', '/creators', '/branches', `/rooms/${a.branchId}`, `/courses/${a.branchId}`, `/staff/${a.branchId}`, '/teachers', '/teachers/1', '/students', '/groups', '/auth/me']) {
            await call('get', path).expect(401);
        }
        await call('get', '/auth/me', 'broken').expect(401);
        await call('get', '/centers', a.admin).expect(403);
        await call('get', '/branches', a.admin).expect(403);
        await call('get', '/teachers', superadmin).expect(403);
    });

    it('me va parol almashtirish', async () => {
        const { body } = await call('get', '/auth/me', a.admin).expect(200);
        expect(body.data.branch.center.id).toBe(a.centerId);
        expect(body.data.password).toBeUndefined();

        await call('patch', '/auth/password', a.creator, { oldPassword: 'wrong', newPassword: 'new-password' }).expect(400);
        await call('patch', '/auth/password', a.creator, { oldPassword: PASSWORD, newPassword: 'new-password' }).expect(200);
        await login(a.creatorPhone, 'new-password', '/auth/login/creator');
    });
});

describe('parolni tiklash', () => {
    let staffPhone: string;
    let otpKey: string;
    const send = () => call('post', '/auth/send/otp', undefined, { phone: staffPhone }).expect(200);
    const reset = (code: string, newPassword = 'after-reset') =>
        call('patch', '/auth/forget/password', undefined, { phone: staffPhone, code, newPassword });

    beforeEach(async () => {
        const data = staffData(a.branchId);
        staffPhone = data.phone;
        const staffId = await id(call('post', '/staff', a.creator, data));
        otpKey = `otp:staff:${staffId}`;
        await app.get(RedisService).del(otpKey, `${otpKey}:hourly`);
        sentCodes = [];
    });

    it("to'g'ri kod bir marta ishlaydi", async () => {
        await send();
        await reset(sentCodes[0]).expect(200);
        await login(staffPhone, 'after-reset');
        await reset(sentCodes[0]).expect(400);
    });

    it("kod amalda bo'lsa yangisi yuborilmaydi, noma'lum raqam ham bir xil javob oladi", async () => {
        const known = await send();
        await send();
        expect(sentCodes).toHaveLength(1);
        const unknown = await call('post', '/auth/send/otp', undefined, { phone: phone() }).expect(200);
        expect(unknown.body).toEqual(known.body);
    });

    it("ikki parallel so'rovdan faqat bittasi parolni o'zgartiradi", async () => {
        await send();
        const passwords = ['first-password', 'second-password'];
        const results = await Promise.all(passwords.map((password) => reset(sentCodes[0], password)));
        expect(results.map((res) => res.status).sort()).toEqual([200, 400]);
        const winner = results.findIndex((res) => res.status === 200);
        await login(staffPhone, passwords[winner]);
        await call('post', '/auth/login', undefined, { phone: staffPhone, password: passwords[1 - winner] }).expect(401);
    });

    it("xat yuborilmasa kod o'chadi, lekin o'rniga kelgan yangi kodga tegilmaydi", async () => {
        const redis = app.get(RedisService);
        let fail: (error: Error) => void = () => undefined;
        const spy = vi.spyOn(app.get(EmailService), 'sendOtp')
            .mockImplementation(() => new Promise((_resolve, reject) => { fail = reject; }));
        await send();
        await redis.del(otpKey);
        await redis.setIfAbsent(otpKey, 'newer-code', 60);
        fail(new Error('timeout'));
        await new Promise((resolve) => setTimeout(resolve, 100));
        expect(await redis.get(otpKey)).toBe('newer-code');
        spy.mockRestore();
    });

    it('soatlik hisoblagich muddatsiz qolmaydi', async () => {
        const redis = app.get(RedisService);
        expect(await redis.increment(`${otpKey}:hourly`, 3600)).toBe(1);
        expect(await (redis as any).client.ttl(`${otpKey}:hourly`)).toBeGreaterThan(3500);
    });

    it("Redis ishlamasa ham bor va yo'q raqam bir xil javob oladi", async () => {
        const spy = vi.spyOn((app.get(RedisService) as any).client, 'ping').mockRejectedValue(new Error('down'));
        const body = { code: '123456', newPassword: 'new-password' };
        for (const number of [staffPhone, phone()]) {
            await call('post', '/auth/send/otp', undefined, { phone: number }).expect(503);
            await call('patch', '/auth/forget/password', undefined, { phone: number, ...body }).expect(503);
        }
        spy.mockRestore();
    });

    it("5 ta xato urinishdan keyin to'g'ri kod ham o'tmaydi", async () => {
        await send();
        const wrong = sentCodes[0] === '000000' ? '000001' : '000000';
        for (let i = 0; i < 5; i++) await reset(wrong).expect(400);
        await reset(sentCodes[0]).expect(400);
    });
});

describe('creator parolini tiklash', () => {
    it("kod creator emailiga boradi va xodim hisobiga ta'sir qilmaydi", async () => {
        const c = await makeCenter(superadmin);
        // Shu raqamli xodim ham bor: har bir hisob faqat o'z turi bilan tiklanadi
        await call('post', '/staff', c.creator, staffData(c.branchId, { phone: c.creatorPhone })).expect(201);
        const creator = await prisma.creators.findFirstOrThrow({ where: { center_id: c.centerId } });
        const redis = app.get(RedisService);
        await redis.del(`otp:creator:${creator.id}`, `otp:creator:${creator.id}:hourly`);
        const spy = vi.spyOn(app.get(EmailService), 'sendOtp');
        sentCodes = [];
        const body = { phone: c.creatorPhone, type: 'creator' };
        await call('post', '/auth/send/otp', undefined, body).expect(200);
        expect(spy.mock.calls[0][0]).toBe('creator@example.com');
        spy.mockRestore();

        const reset = { phone: c.creatorPhone, code: sentCodes[0], newPassword: 'after-reset' };
        await call('patch', '/auth/forget/password', undefined, reset).expect(400);
        await call('patch', '/auth/forget/password', undefined, { ...reset, type: 'creator' }).expect(200);
        await login(c.creatorPhone, 'after-reset', '/auth/login/creator');
        await login(c.creatorPhone);
        await call('post', '/auth/send/otp', undefined, { ...body, type: 'teacher' }).expect(400);
    });

    it("emaili yo'q eski hisob ham odatdagi javobni oladi, kod yuborilmaydi", async () => {
        const c = await makeCenter(superadmin);
        await prisma.creators.updateMany({ where: { center_id: c.centerId }, data: { email: null } });
        sentCodes = [];
        const known = await call('post', '/auth/send/otp', undefined, { phone: c.creatorPhone, type: 'creator' }).expect(200);
        const unknown = await call('post', '/auth/send/otp', undefined, { phone: phone(), type: 'creator' }).expect(200);
        expect(known.body).toEqual(unknown.body);
        expect(sentCodes).toHaveLength(0);
    });
});

describe('profil', () => {
    it('hamma rol bitta API orqali yangilaydi, faqat yuborilgan maydon oʻzgaradi', async () => {
        const c = await makeCenter(superadmin);
        for (const token of [superadmin, c.creator, c.admin]) {
            const old = (await call('get', '/auth/me', token).expect(200)).body.data;
            const { body } = await call('patch', '/auth/me', token, { fullname: 'Yangi Ism', gender: 'female' }).expect(200);
            expect(body.data).toEqual({ ...old, fullname: 'Yangi Ism', gender: 'female' });
            expect(body.data.password).toBeUndefined();
        }
        await call('patch', '/auth/me', undefined, { fullname: 'Yangi Ism' }).expect(401);
    });

    it('telefon va email joriy parol bilan almashadi', async () => {
        const c = await makeCenter(superadmin);
        for (const [token, path] of [[c.creator, '/auth/login/creator'], [c.admin, '/auth/login']]) {
            const next = { phone: phone(), email: 'Yangi@Example.com' };
            await call('patch', '/auth/me', token, next).expect(400);
            await call('patch', '/auth/me', token, { ...next, currentPassword: 'wrong' }).expect(400);
            const { body } = await call('patch', '/auth/me', token, { ...next, currentPassword: PASSWORD }).expect(200);
            expect(body.data).toMatchObject({ phone: next.phone, email: 'yangi@example.com' });
            await login(next.phone, PASSWORD, path);
            // O'zgarmagan qiymat uchun parol so'ralmaydi
            await call('patch', '/auth/me', token, next).expect(200);
        }
        await call('patch', '/auth/me', c.admin, { phone: a.adminData.phone, currentPassword: PASSWORD }).expect(409);
    });

    it("noto'g'ri qiymat o'tmaydi, rol, parol va filial o'zgarmaydi", async () => {
        const c = await makeCenter(superadmin);
        for (const bad of [{ gender: 'x' }, { gender: null }, { email: 'x' }, { phone: '123' }, { fullname: '' }]) {
            await call('patch', '/auth/me', c.admin, { ...bad, currentPassword: PASSWORD }).expect(400);
        }
        await call('patch', '/auth/me', c.admin, { role: 'superadmin', password: 'hacked-password', branch_id: a.branchId, status: 'inactive' }).expect(200);
        const staff = await prisma.staff.findUniqueOrThrow({ where: { id: c.adminId } });
        expect(staff).toMatchObject({ role: 'admin', branch_id: c.branchId, status: 'active' });
        await login(c.adminData.phone);
    });

    it('rasm almashganda eskisi oʻchadi, parallel soʻrovda ham ortiqcha fayl qolmaydi', async () => {
        const c = await makeCenter(superadmin);
        const upload = () => call('patch', '/auth/me', c.creator).attach('photo', PNG, { filename: 'x.png', contentType: 'image/png' }).expect(200);
        const before = readdirSync(UPLOADS_DIR).length;
        await upload();
        await Promise.all([upload(), upload(), upload()]);
        expect(readdirSync(UPLOADS_DIR).length).toBe(before + 1);
        const { body } = await call('get', '/auth/me', c.creator).expect(200);
        expect(existsSync(join(UPLOADS_DIR, body.data.photo))).toBe(true);
        const { removePhoto } = await import('../src/common/upload/photo-upload.js');
        await removePhoto(body.data.photo);
    });

    it("parallel almashtirilgan emailni eski qiymat bilan parolsiz qaytarib bo'lmaydi", async () => {
        const c = await makeCenter(superadmin);
        let stale: Promise<request.Response> | undefined;
        await prisma.$transaction(async (tx) => {
            await tx.creators.updateMany({ where: { center_id: c.centerId }, data: { email: 'yangi@example.com' } });
            stale = call('patch', '/auth/me', c.creator, { email: 'creator@example.com' }).then((res) => res);
            await new Promise((resolve) => setTimeout(resolve, 500));
        });
        expect((await stale!).status).toBe(400);
        expect(await prisma.creators.findFirst({ where: { center_id: c.centerId } })).toMatchObject({ email: 'yangi@example.com' });
    });

    it('creator va xodim rasmni birga almashtirsa ham bitta fayl qoladi', async () => {
        const c = await makeCenter(superadmin);
        const upload = (method: Method, path: string, token: string) =>
            call(method, path, token).attach('photo', PNG, { filename: 'x.png', contentType: 'image/png' }).expect(200);
        const before = readdirSync(UPLOADS_DIR).length;
        for (let i = 0; i < 8; i++) {
            await Promise.all([
                upload('patch', '/auth/me', c.admin),
                upload('put', `/staff/${c.branchId}/${c.adminId}`, c.creator),
                upload('patch', '/auth/me', c.admin),
            ]);
        }
        const count = readdirSync(UPLOADS_DIR).length;
        const { body } = await call('get', '/auth/me', c.admin).expect(200);
        const exists = existsSync(join(UPLOADS_DIR, body.data.photo));
        const { removePhoto } = await import('../src/common/upload/photo-upload.js');
        await removePhoto(body.data.photo);
        expect(exists).toBe(true);
        expect(count).toBe(before + 1);
    });

    it("saqlangandan keyin profilni qayta o'qish shart emas: rasm yo'qolmaydi", async () => {
        const c = await makeCenter(superadmin);
        const spy = vi.spyOn(app.get(AuthService), 'me').mockRejectedValue(new Error('down'));
        const res = await call('patch', '/auth/me', c.creator).attach('photo', PNG, { filename: 'x.png', contentType: 'image/png' });
        spy.mockRestore();
        const { photo } = await prisma.creators.findFirstOrThrow({ where: { center_id: c.centerId } });
        const exists = existsSync(join(UPLOADS_DIR, photo!));
        const { removePhoto } = await import('../src/common/upload/photo-upload.js');
        await removePhoto(photo);
        expect(res.status).toBe(200);
        expect(exists).toBe(true);
    });

    it('email va jins yaratishda majburiy', async () => {
        const centerId = await id(call('post', '/centers', superadmin, { name: `Center ${++counter}` }));
        const creator = { fullname: 'Creator', phone: phone(), email: 'c@example.com', gender: 'male', password: PASSWORD };
        for (const field of ['email', 'gender']) {
            await call('post', `/creators/${centerId}`, superadmin, { ...creator, [field]: undefined }).expect(400);
            await call('post', '/staff', a.creator, staffData(a.branchId, { [field]: undefined })).expect(400);
            for (const path of ['/teachers', '/students']) {
                await call('post', path, a.admin, person(a.branchId, { [field]: undefined })).expect(400);
            }
        }
    });
});

describe('centers va creators', () => {
    it("CRUD, takroriy nom va o'chirilganini tiklash", async () => {
        const name = `Center ${++counter}`;
        const centerId = await id(call('post', '/centers', superadmin, { name }));
        await call('post', '/centers', superadmin, { name }).expect(409);
        await call('post', '/centers', superadmin, { name: '   ' }).expect(400);
        await call('put', `/centers/${centerId}`, superadmin, { name: null }).expect(400);
        await call('put', `/centers/${centerId}`, superadmin, { name: `${name} new` }).expect(200);
        await call('get', `/centers/${centerId}`, superadmin).expect(200);
        await call('patch', `/centers/${centerId}/restore`, superadmin).expect(404);
        await call('delete', `/centers/${centerId}`, superadmin).expect(200);
        await call('patch', `/centers/${centerId}/restore`, superadmin).expect(200);
    });

    it("creator markaz bo'yicha o'chiriladi va darhol chiqib ketadi", async () => {
        const c = await makeCenter(superadmin);
        await call('post', `/creators/${c.centerId}`, superadmin, { fullname: 'Second', phone: phone(), email: 'second@example.com', gender: 'male', password: PASSWORD }).expect(409);
        await call('put', `/creators/${c.centerId}`, superadmin, { phone: a.creatorPhone }).expect(409);
        await call('delete', `/creators/${c.centerId}`, superadmin).expect(200);
        await call('get', '/branches', c.creator).expect(401);
        await call('post', '/auth/login/creator', undefined, { phone: c.creatorPhone, password: PASSWORD }).expect(401);
        await call('get', '/branches', b.creator).expect(200);
        await call('patch', `/creators/${c.centerId}/restore`, superadmin).expect(200);
        await call('get', '/branches', c.creator).expect(200);
    });

    it("markaz o'chirilsa hamma xodimi bloklanadi", async () => {
        const c = await makeCenter(superadmin);
        await call('delete', `/centers/${c.centerId}`, superadmin).expect(200);
        await call('get', '/branches', c.creator).expect(401);
        await call('get', '/groups', c.admin).expect(401);
    });
});

describe('markazlar bir-biridan ajratilgan', () => {
    it("boshqa markaz ma'lumoti ko'rinmaydi va o'zgarmaydi", async () => {
        const roomId = await id(call('post', `/rooms/${b.branchId}`, b.admin, { name: 'Secret', capacity: 5 }));
        const courseId = await id(call('post', '/courses', b.admin, courseData(b.branchId)));
        const teacherId = await id(call('post', '/teachers', b.admin, person(b.branchId)));
        const studentId = await id(call('post', '/students', b.admin, person(b.branchId)));

        for (const token of [a.admin, a.creator]) {
            for (const path of [`/rooms/${b.branchId}`, `/courses/${b.branchId}`, `/staff/${b.branchId}`, `/teachers?branch_id=${b.branchId}`, `/students?branch_id=${b.branchId}`, `/groups?branch_id=${b.branchId}`]) {
                await call('get', path, token).expect(403);
            }
            for (const list of ['/teachers', '/students', '/groups']) {
                const { body } = await call('get', list, token).expect(200);
                expect(body.data.every((item: any) => item.branch.id === a.branchId)).toBe(true);
            }
            await call('get', `/rooms/${a.branchId}/${roomId}`, token).expect(404);
            await call('put', `/courses/${a.branchId}/${courseId}`, token, { name: 'Hacked' }).expect(404);
            await call('delete', `/teachers/${teacherId}`, token).expect(404);
            await call('get', `/students/${studentId}`, token).expect(404);
            await call('post', '/teachers', token, person(b.branchId)).expect(403);
            await call('post', '/students', token, person(b.branchId)).expect(403);
            await call('post', '/staff', token, staffData(b.branchId)).expect(403);
            await call('post', '/courses', token, courseData(a.branchId, { branchIds: [a.branchId, b.branchId] })).expect(403);
        }
        await call('put', `/branches/${b.branchId}`, a.creator, { name: 'Hacked' }).expect(404);
        await call('delete', `/branches/${b.branchId}`, a.creator).expect(404);
    });
});

describe('branches', () => {
    it('CRUD va takroriy qiymatlar', async () => {
        const data = { name: `Branch ${++counter}`, phone: phone(), address: 'Samarkand' };
        const branchId = await id(call('post', '/branches', a.creator, data));
        await call('post', '/branches', a.creator, { ...data, phone: phone() }).expect(409);
        await call('post', '/branches', b.creator, { ...data, name: 'Other' }).expect(409);
        await call('put', `/branches/${branchId}`, a.creator, { address: 'Bukhara' }).expect(200);
        await call('delete', `/branches/${branchId}`, a.creator).expect(200);
        await call('get', `/rooms/${branchId}`, a.creator).expect(403);
        await call('patch', `/branches/${branchId}/restore`, a.creator).expect(200);
        const { body } = await call('get', `/branches/${branchId}`, a.creator).expect(200);
        expect(body.data.address).toBe('Bukhara');
    });
});

describe('rooms va courses', () => {
    it("xona: tekshiruvlar, sig'imning o'zini yangilash, o'chirish", async () => {
        const base = `/rooms/${a.branchId}`;
        const roomId = await id(call('post', base, a.admin, { name: 'R1', capacity: 10 }));
        await id(call('post', base, a.creator, { name: 'R2', capacity: 10 }));
        for (const capacity of [-5, 0, 1.5, '10', 1001]) {
            await call('post', base, a.admin, { name: 'Bad', capacity }).expect(400);
        }
        await call('post', base, a.admin, { name: ' R1 ', capacity: 10 }).expect(409);
        await call('put', `${base}/${roomId}`, a.admin, { capacity: 12 }).expect(200);
        await call('put', `${base}/${roomId}`, a.admin, { name: 'R2' }).expect(409);
        await call('delete', `${base}/${roomId}`, a.admin).expect(200);
        const active = await call('get', base, a.admin).expect(200);
        expect(active.body.data.map((room: any) => room.id)).not.toContain(roomId);
        const inactive = await call('get', `${base}?status=inactive`, a.admin).expect(200);
        expect(inactive.body.data.map((room: any) => room.id)).toEqual([roomId]);
        await call('patch', `${base}/${roomId}/restore`, a.admin).expect(200);
    });

    it("kursni admin ham, creator ham to'g'ri egasi bilan yaratadi", async () => {
        const byAdmin = await id(call('post', '/courses', a.admin, courseData(a.branchId)));
        const byCreator = await id(call('post', '/courses', a.creator, courseData(a.branchId, { price: '150000.50' })));
        expect(await prisma.courses.findUnique({ where: { id: byAdmin } })).toMatchObject({ created_by: a.adminId, created_by_creator: null });
        expect(await prisma.courses.findUnique({ where: { id: byCreator } })).toMatchObject({ created_by: null, created_by_creator: expect.any(Number) });

        await call('post', '/courses', a.admin, courseData(a.branchId, { price: -1 })).expect(400);
        for (const price of ['', ' ', false, true, null]) {
            await call('post', '/courses', a.admin, courseData(a.branchId, { price })).expect(400);
        }
        await call('post', '/courses', a.admin, courseData(a.branchId, { branchIds: [] })).expect(400);
        await call('post', '/courses', a.admin, courseData(a.branchId, { branchIds: ['x'] })).expect(400);
        await call('put', `/courses/${a.branchId}/${byAdmin}`, a.admin, { price: 1 }).expect(200);
        await call('delete', `/courses/${a.branchId}/${byAdmin}`, a.admin).expect(200);
        await call('patch', `/courses/${a.branchId}/${byAdmin}/restore`, a.admin).expect(200);
    });

    it('sahifalash va qidiruv', async () => {
        await id(call('post', '/courses', a.admin, courseData(a.branchId, { name: 'Unique Python' })));
        const { body } = await call('get', `/courses/${a.branchId}?search=python&limit=1&page=1`, a.admin).expect(200);
        expect(body.data).toHaveLength(1);
        expect(body.meta).toEqual({ total: 1, page: 1, limit: 1, pages: 1 });
        await call('get', `/courses/${a.branchId}?limit=1000`, a.admin).expect(400);
    });
});

describe('staff', () => {
    it('superadmin, creator yoki teacher rolini berib bo\'lmaydi', async () => {
        for (const role of ['superadmin', 'creator', 'teacher', 'student']) {
            await call('post', '/staff', a.admin, staffData(a.branchId, { role })).expect(400);
        }
    });

    it("telefon boshqa filialda bo'lsa ham takrorlanmaydi", async () => {
        await call('post', '/staff', b.creator, staffData(b.branchId, { phone: a.adminData.phone })).expect(409);
    });

    it("xodimni faqat creator o'zgartiradi va o'chiradi", async () => {
        const other = await id(call('post', '/staff', a.admin, staffData(a.branchId)));
        await call('put', `/staff/${a.branchId}/${other}`, a.admin, { password: 'stolen-password' }).expect(403);
        await call('put', `/staff/${a.branchId}/${a.adminId}`, a.admin, { fullname: 'New Name' }).expect(403);
        await call('delete', `/staff/${a.branchId}/${other}`, a.admin).expect(403);
        await call('put', `/staff/${a.branchId}/${other}`, a.creator, { fullname: 'By Creator' }).expect(200);
        await call('delete', `/staff/${a.branchId}/${other}`, a.creator).expect(200);
        await call('patch', `/staff/${a.branchId}/${other}/restore`, a.creator).expect(200);
    });
});

describe.each(['teachers', 'students'])('%s', (path) => {
    it("CRUD: parol qaytmaydi, noto'g'ri qiymatlar o'tmaydi", async () => {
        const data = person(a.branchId);
        const created = await call('post', `/${path}`, a.creator, data).expect(201);
        expect(JSON.stringify(created.body)).not.toContain('argon2');
        const personId = created.body.data.id;

        await call('post', `/${path}`, a.admin, person(a.branchId, { phone: data.phone })).expect(409);
        await call('post', `/${path}`, a.admin, person(a.branchId, { email: data.email.toUpperCase() })).expect(409);
        for (const bad of [{ birthdate: '2000-02-31' }, { birthdate: '2999-01-01' }, { gender: 'x' }, { email: 'x' }, { phone: '123' }, { password: 'short' }, { branch_id: 99999999999 }]) {
            await call('post', `/${path}`, a.admin, person(a.branchId, bad)).expect(400);
        }
        const updated = await call('put', `/${path}/${personId}`, a.admin, { fullname: 'Updated' }).expect(200);
        expect(updated.body.data).toMatchObject({ fullname: 'Updated', phone: data.phone });
        await call('delete', `/${path}/${personId}`, a.admin).expect(200);
        await call('put', `/${path}/${personId}`, a.admin, { fullname: 'Nope' }).expect(404);
        await call('patch', `/${path}/${personId}/restore`, a.admin).expect(200);
        await call('get', `/${path}/99999999999`, a.admin).expect((res) => expect([400, 404]).toContain(res.status));
    });
});

describe('rasm', () => {
    const upload = (method: 'post' | 'put', path: string, data: object, name: string, type: string) => {
        const req = call(method, path, a.admin);
        for (const [key, value] of Object.entries(data)) req.field(key, String(value));
        return req.attach('photo', PNG, { filename: name, contentType: type });
    };
    const files = () => readdirSync(UPLOADS_DIR).length;

    it("rasm saqlanadi, almashtirilganda eskisi o'chadi, xatoda fayl qolmaydi", async () => {
        const before = files();
        const { body } = await upload('post', '/students', person(a.branchId), 'x.PNG', 'image/png').expect(201);
        const photo = join(UPLOADS_DIR, body.data.photo);
        expect(existsSync(photo)).toBe(true);

        const updated = await upload('put', `/students/${body.data.id}`, {}, 'y.png', 'image/png').expect(200);
        expect(existsSync(photo)).toBe(false);

        await upload('post', '/students', person(a.branchId, { gender: 'x' }), 'x.png', 'image/png').expect(400);
        await upload('post', '/students', person(a.branchId, { phone: body.data.phone }), 'x.png', 'image/png').expect(409);
        await call('post', '/students', a.admin).field('fullname', 'x')
            .attach('photo', Buffer.from('oddiy matn'), { filename: 'x.png', contentType: 'image/png' }).expect(415);
        await upload('post', '/students', person(a.branchId), 'x.html', 'text/html').expect(415);
        await upload('post', '/students', person(a.branchId), 'x.svg', 'image/svg+xml').expect(415);
        expect(files()).toBe(before + 1);
        const { removePhoto } = await import('../src/common/upload/photo-upload.js');
        await removePhoto(updated.body.data.photo);
    });
});

describe('groups', () => {
    let roomId: number;
    let otherRoom: number;
    let courseId: number;
    let teacherId: number;
    let students: number[];
    const group = (extra: object = {}) => ({
        name: `Group ${++counter}`, course_id: courseId, room_id: roomId, week_days: ['monday'],
        start_time: '10:00', start_date: '2090-01-02', ...extra,
    });
    const create = (extra: object = {}, token = a.admin) => call('post', '/groups', token, group(extra));

    beforeEach(async () => {
        roomId = await id(call('post', `/rooms/${a.branchId}`, a.admin, { name: `Room ${++counter}`, capacity: 2 }));
        otherRoom = await id(call('post', `/rooms/${a.branchId}`, a.admin, { name: `Room ${++counter}`, capacity: 2 }));
        courseId = await id(call('post', '/courses', a.admin, courseData(a.branchId)));
        teacherId = await id(call('post', '/teachers', a.admin, person(a.branchId)));
        students = [];
        for (let i = 0; i < 3; i++) students.push(await id(call('post', '/students', a.admin, person(a.branchId))));
    });

    it("noto'g'ri qiymatlar o'tmaydi", async () => {
        for (const bad of [{ start_time: 'abc' }, { start_time: '25:00' }, { start_time: '23:00' }, { week_days: ['xday'] }, { week_days: [] }, { week_days: ['monday', 'monday'] }, { start_date: '2020-01-01' }, { start_date: '2090-02-31' }]) {
            await create(bad).expect(400);
        }
        await create({ course_id: 999999 }).expect(404);
        await create({ room_id: 999999 }).expect(404);
        await create({ teacherIds: [999999] }).expect(404);
    });

    it("xona band bo'lsa ochilmaydi, ketma-ket dars ochiladi", async () => {
        await create().expect(201);
        await create({ start_time: '11:00' }).expect(409);
        await create({ start_time: '12:00' }).expect(201);
        await create({ week_days: ['tuesday'] }).expect(201);
        await create({ start_date: '2090-04-02' }).expect(201);
    });

    it("parallel so'rovlardan faqat bittasi xonani band qiladi", async () => {
        const results = await Promise.all(Array.from({ length: 6 }, () => create()));
        expect(results.map((res) => res.status).sort()).toEqual([201, 409, 409, 409, 409, 409]);
    });

    it("o'qituvchi va talaba bir vaqtda ikki guruhda bo'lolmaydi", async () => {
        await create({ teacherIds: [teacherId], studentIds: [students[0]] }).expect(201);
        await create({ room_id: otherRoom, teacherIds: [teacherId] }).expect(409);
        await create({ room_id: otherRoom, studentIds: [students[0]] }).expect(409);
        await create({ room_id: otherRoom, studentIds: [students[1]] }).expect(201);
    });

    it("a'zolar: sig'im, takror, chiqarish va qayta qo'shish", async () => {
        const groupId = await id(create({ studentIds: students.slice(0, 2) }, a.creator));
        const url = `/groups/${groupId}`;
        await call('post', `${url}/students`, a.admin, { studentIds: [students[2]] }).expect(409);
        await call('delete', `${url}/students/${students[0]}`, a.admin).expect(200);
        await call('delete', `${url}/students/${students[0]}`, a.admin).expect(404);
        await call('post', `${url}/students`, a.admin, { studentIds: [students[1]] }).expect(409);
        await call('post', `${url}/students`, a.admin, { studentIds: [students[0]] }).expect(201);
        await call('post', `${url}/teachers`, a.admin, { teacherIds: [teacherId] }).expect(201);

        const { body } = await call('get', url, a.admin).expect(200);
        expect(body.data.students.map((s: any) => s.id).sort()).toEqual(students.slice(0, 2).sort());
        expect(body.data.teachers).toHaveLength(1);
        await call('put', `/rooms/${a.branchId}/${roomId}`, a.admin, { capacity: 1 }).expect(409);
    });

    it("groupIds bilan yaratishda ham shu qoidalar ishlaydi va xatoda hech narsa saqlanmaydi", async () => {
        const groupId = await id(create({ studentIds: students.slice(0, 2) }));
        const data = person(a.branchId, { groupIds: [groupId] });
        await call('post', '/students', a.admin, data).expect(409);
        expect(await prisma.students.findFirst({ where: { phone: data.phone } })).toBeNull();
        await call('post', '/teachers', a.admin, person(a.branchId, { groupIds: `${groupId}` })).expect(201);
        await call('post', '/students', b.admin, person(b.branchId, { groupIds: [groupId] })).expect(404);
    });

    it("yangilash: o'zi bilan to'qnashmaydi, boshqasi bilan to'qnashadi", async () => {
        const first = await id(create());
        const second = await id(create({ start_time: '14:00' }));
        await call('put', `/groups/${second}`, a.admin, { start_time: '14:30' }).expect(200);
        await call('put', `/groups/${second}`, a.admin, { start_time: '11:00' }).expect(409);
        await call('put', `/groups/${second}`, a.admin, { room_id: otherRoom, start_time: '10:00' }).expect(200);
        await call('put', `/groups/${second}`, a.admin, { room_id: roomId }).expect(409);
        await call('put', `/groups/${first}`, b.admin, { name: 'Hacked' }).expect(404);
    });

    it("faol guruh ishlatayotgan narsani o'chirib bo'lmaydi, guruh o'chsa bo'ladi", async () => {
        const groupId = await id(create({ teacherIds: [teacherId], studentIds: [students[0]] }));
        await call('delete', `/rooms/${a.branchId}/${roomId}`, a.admin).expect(409);
        await call('delete', `/courses/${a.branchId}/${courseId}`, a.admin).expect(409);
        await call('put', `/courses/${a.branchId}/${courseId}`, a.admin, { duration_minutes: 60 }).expect(409);
        await call('delete', `/teachers/${teacherId}`, a.admin).expect(409);
        await call('delete', `/branches/${a.branchId}`, a.creator).expect(409);

        await call('delete', `/students/${students[0]}`, a.admin).expect(200);
        const { body } = await call('get', `/groups/${groupId}`, a.admin).expect(200);
        expect(body.data.students).toEqual([]);

        await call('delete', `/groups/${groupId}`, a.admin).expect(200);
        await create().expect(201);
        await call('patch', `/groups/${groupId}/restore`, a.admin).expect(409);
        await call('delete', `/teachers/${teacherId}`, a.admin).expect(200);
    });
});

describe("arxiv va butunlay o'chirish", () => {
    /** active -> arxiv -> tiklash -> arxiv -> butunlay o'chirish */
    async function lifecycle(url: string, token: string) {
        const archived = await call('delete', url, token).expect(200);
        expect(archived.body.message).toContain('archive');
        await call('get', url, token).expect(200);
        await call('patch', `${url}/restore`, token).expect(200);
        await call('delete', url, token).expect(200);
        const deleted = await call('delete', url, token).expect(200);
        expect(deleted.body.message).toContain('deleted');
        await call('get', url, token).expect(404);
        await call('patch', `${url}/restore`, token).expect(404);
        await call('delete', url, token).expect(404);
    }

    it.each(['teachers', 'students'])("%s: bazada qoladi, telefon va email bo'shaydi", async (path) => {
        const data = person(a.branchId);
        const oldId = await id(call('post', `/${path}`, a.admin, data));
        await call('delete', `/${path}/${oldId}`, a.admin).expect(200);
        await call('post', `/${path}`, a.admin, data).expect(409);
        await call('patch', `/${path}/${oldId}/restore`, a.admin).expect(200);
        await lifecycle(`/${path}/${oldId}`, a.admin);

        const list = await call('get', `/${path}?status=inactive&limit=100`, a.admin).expect(200);
        expect(list.body.data.map((item: any) => item.id)).not.toContain(oldId);
        await call('get', `/${path}?status=delete`, a.admin).expect(400);
        const saved = await (prisma as any)[path].findUnique({ where: { id: oldId } });
        expect(saved).toMatchObject({ status: 'delete', phone: data.phone });
        expect(await id(call('post', `/${path}`, a.admin, data))).not.toBe(oldId);
    });

    it("xodim, xona, kurs va guruh", async () => {
        const staff = staffData(a.branchId);
        const staffId = await id(call('post', '/staff', a.creator, staff));
        await lifecycle(`/staff/${a.branchId}/${staffId}`, a.creator);
        await id(call('post', '/staff', a.creator, staff));
        await login(staff.phone);

        const room = { name: `Room ${++counter}`, capacity: 5 };
        const course = courseData(a.branchId);
        const roomId = await id(call('post', `/rooms/${a.branchId}`, a.admin, room));
        const courseId = await id(call('post', '/courses', a.admin, course));
        const group = { name: `Group ${++counter}`, room_id: roomId, course_id: courseId, week_days: ['sunday'], start_time: '10:00', start_date: '2090-01-01' };
        const groupId = await id(call('post', '/groups', a.admin, group));
        await lifecycle(`/groups/${groupId}`, a.admin);
        const again = await id(call('post', '/groups', a.admin, group));
        await call('delete', `/groups/${again}`, a.admin).expect(200);
        await lifecycle(`/rooms/${a.branchId}/${roomId}`, a.admin);
        await lifecycle(`/courses/${a.branchId}/${courseId}`, a.admin);
        await call('patch', `/groups/${again}/restore`, a.admin).expect(404);
        await id(call('post', `/rooms/${a.branchId}`, a.admin, room));
        await id(call('post', '/courses', a.admin, course));
    });

    it("creator o'chirilsa markazga yangisi qo'shiladi", async () => {
        const c = await makeCenter(superadmin);
        const creator = { fullname: 'New Creator', phone: c.creatorPhone, email: 'new@example.com', gender: 'male', password: PASSWORD };
        await call('delete', `/creators/${c.centerId}`, superadmin).expect(200);
        await call('post', `/creators/${c.centerId}`, superadmin, creator).expect(409);
        await call('delete', `/creators/${c.centerId}`, superadmin).expect(200);
        await call('post', `/creators/${c.centerId}`, superadmin, creator).expect(201);
        await call('get', '/branches', c.creator).expect(401);
        const { body } = await call('get', `/centers/${c.centerId}`, superadmin).expect(200);
        expect(body.data.creators.phone).toBe(c.creatorPhone);
    });

    it("filial va markaz o'chirilsa odamlarining raqami ham bo'shaydi", async () => {
        const c = await makeCenter(superadmin);
        const teacher = person(c.branchId);
        await id(call('post', '/teachers', c.admin, teacher));
        await lifecycle(`/branches/${c.branchId}`, c.creator);
        await call('post', '/teachers', a.admin, { ...teacher, branch_id: a.branchId }).expect(201);
        await call('post', '/staff', a.creator, { ...c.adminData, branch_id: a.branchId }).expect(201);

        const d = await makeCenter(superadmin);
        const student = person(d.branchId);
        await id(call('post', '/students', d.admin, student));
        await lifecycle(`/centers/${d.centerId}`, superadmin);
        await call('post', '/students', a.admin, { ...student, branch_id: a.branchId }).expect(201);
        expect(await prisma.creators.findFirst({ where: { center_id: d.centerId } })).toMatchObject({ status: 'delete' });
        await call('get', '/branches', b.creator).expect(200);
    });
});

describe("parallel so'rovlar", () => {
    const times = (n: number) => Array.from({ length: n }, (_, i) => i);

    it("arxivdan o'chirish va tiklash: filial ham, odamlari ham bir xil holatda qoladi", async () => {
        const c = await makeCenter(superadmin);
        for (const _ of times(6)) {
            const branchId = await id(call('post', '/branches', c.creator, { name: `Branch ${++counter}`, phone: phone(), address: 'Tashkent' }));
            const staffId = await id(call('post', '/staff', c.creator, staffData(branchId)));
            await call('delete', `/branches/${branchId}`, c.creator).expect(200);
            await Promise.all([
                call('delete', `/branches/${branchId}`, c.creator),
                call('patch', `/branches/${branchId}/restore`, c.creator),
            ]);
            const branch = await prisma.branches.findUniqueOrThrow({ where: { id: branchId } });
            const staff = await prisma.staff.findUniqueOrThrow({ where: { id: staffId } });
            expect(staff.status === 'delete').toBe(branch.status === 'delete');
        }
    });

    it("filial o'chirilayotganda unga yangi odam qo'shilib qolmaydi", async () => {
        const c = await makeCenter(superadmin);
        for (const i of times(6)) {
            const branchId = await id(call('post', '/branches', c.creator, { name: `Branch ${++counter}`, phone: phone(), address: 'Tashkent' }));
            const path = ['/students', '/teachers', '/staff'][i % 3];
            const data = path === '/staff' ? staffData(branchId) : person(branchId);
            const [created] = await Promise.all([
                call('post', path, c.creator, data),
                call('delete', `/branches/${branchId}`, c.creator).then(() => call('delete', `/branches/${branchId}`, c.creator)),
            ]);
            expect([201, 403]).toContain(created.status);
            const table = (prisma as any)[path.slice(1)];
            expect(await table.count({ where: { branch_id: branchId, status: { not: 'delete' } } })).toBe(0);
        }
    });

    it("boshqa filialga o'tish va guruhga qo'shish birga bajarilmaydi", async () => {
        const c = await makeCenter(superadmin);
        const other = await id(call('post', '/branches', c.creator, { name: `Branch ${++counter}`, phone: phone(), address: 'Tashkent' }));
        const room_id = await id(call('post', `/rooms/${c.branchId}`, c.admin, { name: 'Room R', capacity: 50 }));
        const course_id = await id(call('post', '/courses', c.admin, courseData(c.branchId)));
        const groupId = await id(call('post', '/groups', c.admin, { name: 'Group G', room_id, course_id, week_days: ['monday'], start_time: '10:00', start_date: '2090-01-02' }));
        for (const _ of times(6)) {
            const studentId = await id(call('post', '/students', c.creator, person(c.branchId)));
            await Promise.all([
                call('put', `/students/${studentId}`, c.creator, { branch_id: other }),
                call('post', `/groups/${groupId}/students`, c.creator, { studentIds: [studentId] }),
                call('put', `/students/${studentId}`, c.creator, { fullname: 'Renamed' }),
            ]);
            const student = await prisma.students.findUniqueOrThrow({ where: { id: studentId }, include: { groupStudents: { where: { status: 'active' } } } });
            expect(student.groupStudents.length ? c.branchId : other).toBe(student.branch_id);
        }
    });

    it("boshqa filialga o'tgan talaba eski filialning arxivdagi guruhida ko'rinmaydi, guruh tiklanadi", async () => {
        const c = await makeCenter(superadmin);
        const other = await id(call('post', '/branches', c.creator, { name: `Branch ${++counter}`, phone: phone(), address: 'Tashkent' }));
        const room_id = await id(call('post', `/rooms/${c.branchId}`, c.admin, { name: 'Room R', capacity: 5 }));
        const course_id = await id(call('post', '/courses', c.admin, courseData(c.branchId)));
        const studentId = await id(call('post', '/students', c.admin, person(c.branchId)));
        const teacherId = await id(call('post', '/teachers', c.admin, person(c.branchId)));
        const groupId = await id(call('post', '/groups', c.admin, { name: 'Group G', room_id, course_id, week_days: ['monday'], start_time: '10:00', start_date: '2090-01-02', studentIds: [studentId], teacherIds: [teacherId] }));
        await call('put', `/students/${studentId}`, c.creator, { branch_id: other }).expect(409);
        await call('delete', `/groups/${groupId}`, c.admin).expect(200);
        await call('put', `/students/${studentId}`, c.creator, { branch_id: other }).expect(200);
        await call('put', `/teachers/${teacherId}`, c.creator, { branch_id: other }).expect(200);
        const { body } = await call('get', `/groups/${groupId}`, c.admin).expect(200);
        expect(body.data).toMatchObject({ students: [], teachers: [] });
        await call('patch', `/groups/${groupId}/restore`, c.admin).expect(200);
    });
});

it('swagger hujjati yaratiladi', async () => {
    const { body } = await request(app.getHttpServer()).get('/swagger-json').expect(200);
    expect(Object.keys(body.paths).length).toBeGreaterThan(20);
});
