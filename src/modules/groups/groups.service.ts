import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createdBy, type AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService } from '../../common/branch-access/branch-access.service.js';
import { BranchListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { Weekdays } from '../../generated/prisma/enums.js';
import { CreateGroupDto } from './dto/create-group.dto.js';
import { UpdateGroupDto } from './dto/update-group.dto.js';
import { endsAfterMidnight, overlaps } from './schedule.js';

type Tx = Prisma.TransactionClient;

const ACTIVE = { status: 'active' } as const;

const groupSelect = {
    id: true,
    name: true,
    week_days: true,
    start_time: true,
    start_date: true,
    status: true,
    branch: { select: { id: true, name: true } },
    courses: { select: { id: true, name: true, duration_minutes: true, duration_month: true } },
    rooms: { select: { id: true, name: true, capacity: true } },
    _count: { select: { groupStudents: { where: ACTIVE } } },
    created_at: true,
    updated_at: true,
} as const;

const withMembers = {
    teachersGroups: { where: ACTIVE, select: { teacher_id: true } },
    groupStudents: { where: ACTIVE, select: { student_id: true } },
} as const;

interface Members {
    teacherIds?: number[];
    studentIds?: number[];
}

/** Guruhning yakuniy ko'rinishi: saqlashdan oldin hamma qoidalar shu bo'yicha tekshiriladi. */
interface GroupPlan {
    id?: number;
    branch_id: number;
    course_id: number;
    room_id: number;
    week_days: Weekdays[];
    start_time: string;
    start_date: Date;
    teacherIds: number[];
    studentIds: number[];
}

@Injectable()
export class GroupsService {
    constructor(
        private prisma: PrismaService,
        private branchAccess: BranchAccessService,
    ) { }

    async findAll(query: BranchListQueryDto, user: AuthUser) {
        if (query.branch_id) {
            await this.branchAccess.assertBranch(user, query.branch_id);
        }
        const where = {
            branch_id: query.branch_id,
            branch: this.branchAccess.branchWhere(user),
            status: query.status,
            ...searchWhere(query.search, 'name'),
        };
        const [data, total] = await Promise.all([
            this.prisma.groups.findMany({ where, select: groupSelect, ...pageArgs(query) }),
            this.prisma.groups.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(id: number, user: AuthUser) {
        const person = { select: { id: true, fullname: true, phone: true, photo: true } };
        const group = await this.prisma.groups.findFirst({
            where: { id, ...NOT_DELETED, branch: this.branchAccess.branchWhere(user) },
            select: {
                ...groupSelect,
                teachersGroups: { where: ACTIVE, select: { teacher: person } },
                groupStudents: { where: ACTIVE, select: { student: person } },
            },
        });
        if (!group) {
            throw new NotFoundException('Group not found');
        }
        const { teachersGroups, groupStudents, ...data } = group;
        return {
            success: true,
            data: {
                ...data,
                teachers: teachersGroups.map(({ teacher }) => teacher),
                students: groupStudents.map(({ student }) => student),
            },
        };
    }

    async create({ teacherIds = [], studentIds = [], ...payload }: CreateGroupDto, user: AuthUser) {
        const room = await this.prisma.rooms.findFirst({
            where: { id: payload.room_id, ...ACTIVE, branch: this.branchAccess.branchWhere(user) },
        });
        if (!room) {
            throw new NotFoundException('Room not found');
        }
        const start_date = new Date(payload.start_date);
        this.assertNotPast(start_date);

        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, room.branch_id);
            await this.assertPlan(tx, {
                ...payload, start_date, branch_id: room.branch_id, teacherIds, studentIds,
            });
            return tx.groups.create({
                data: {
                    ...payload,
                    start_date,
                    branch_id: room.branch_id,
                    ...createdBy(user),
                    teachersGroups: { create: teacherIds.map((teacher_id) => ({ teacher_id })) },
                    groupStudents: { create: studentIds.map((student_id) => ({ student_id })) },
                },
                select: groupSelect,
            });
        });
        return { success: true, message: 'Group created', data };
    }

    async update(id: number, payload: UpdateGroupDto, user: AuthUser) {
        const { branch_id } = await this.getByStatus(this.prisma, id, user, 'active');
        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branch_id);
            const current = await this.loadPlan(tx, id, 'active');
            const start_date = payload.start_date ? new Date(payload.start_date) : current.start_date;
            // Boshlanib bo'lgan guruhning boshqa maydonlarini o'zgartirsa bo'ladi
            if (start_date.getTime() !== current.start_date.getTime()) {
                this.assertNotPast(start_date);
            }
            await this.assertPlan(tx, {
                ...current,
                course_id: payload.course_id ?? current.course_id,
                room_id: payload.room_id ?? current.room_id,
                week_days: payload.week_days ?? current.week_days,
                start_time: payload.start_time ?? current.start_time,
                start_date,
            });
            return tx.groups.update({ where: { id }, data: { ...payload, start_date }, select: groupSelect });
        });
        return { success: true, message: 'Group updated', data };
    }

    async remove(id: number, user: AuthUser) {
        const { branch_id } = await this.getByStatus(this.prisma, id, user);
        const status = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branch_id);
            const status = removedStatus((await this.getByStatus(tx, id, user)).status);
            await tx.groups.update({ where: { id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Group', status) };
    }

    /** Guruh o'chirilgan paytda xona yoki o'qituvchi band bo'lib qolgan bo'lishi mumkin, shuning uchun qayta tekshiriladi. */
    async restore(id: number, user: AuthUser) {
        const { branch_id } = await this.getByStatus(this.prisma, id, user, 'inactive');
        await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branch_id);
            await this.assertPlan(tx, await this.loadPlan(tx, id, 'inactive'));
            await tx.groups.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Group restored' };
    }

    async addMembers(id: number, members: Members, user: AuthUser) {
        const { branch_id } = await this.getByStatus(this.prisma, id, user, 'active');
        await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branch_id);
            await this.join(tx, id, branch_id, members);
        });
        return this.findOne(id, user);
    }

    async removeTeacher(id: number, teacher_id: number, user: AuthUser) {
        await this.getByStatus(this.prisma, id, user, 'active');
        const { count } = await this.prisma.teachersGroup.updateMany({
            where: { group_id: id, teacher_id, ...ACTIVE },
            data: { status: 'inactive' },
        });
        if (!count) {
            throw new NotFoundException('Teacher is not in this group');
        }
        return { success: true, message: 'Teacher removed from the group' };
    }

    async removeStudent(id: number, student_id: number, user: AuthUser) {
        await this.getByStatus(this.prisma, id, user, 'active');
        const { count } = await this.prisma.groupStudents.updateMany({
            where: { group_id: id, student_id, ...ACTIVE },
            data: { status: 'inactive' },
        });
        if (!count) {
            throw new NotFoundException('Student is not in this group');
        }
        return { success: true, message: 'Student removed from the group' };
    }

    /**
     * Guruhga a'zo qo'shadi. Teachers va Students modullari ham shuni chaqiradi.
     * Chaqiruvchi avval filialni `lockAndAssert` bilan band qilgan bo'lishi kerak.
     */
    async join(tx: Tx, groupId: number, branchId: number, { teacherIds = [], studentIds = [] }: Members) {
        const plan = await this.loadPlan(tx, groupId, 'active', branchId);

        const existing = [
            ...teacherIds.filter((id) => plan.teacherIds.includes(id)).map((id) => `teacher ${id}`),
            ...studentIds.filter((id) => plan.studentIds.includes(id)).map((id) => `student ${id}`),
        ];
        if (existing.length) {
            throw new ConflictException(`Already in this group: ${existing.join(', ')}`);
        }

        await this.assertPlan(tx, {
            ...plan,
            teacherIds: [...plan.teacherIds, ...teacherIds],
            studentIds: [...plan.studentIds, ...studentIds],
        });

        // Avval guruhdan chiqqan a'zoning eski yozuvi qayta faollashadi
        for (const teacher_id of teacherIds) {
            await tx.teachersGroup.upsert({
                where: { teacher_id_group_id: { teacher_id, group_id: groupId } },
                create: { teacher_id, group_id: groupId },
                update: ACTIVE,
            });
        }
        for (const student_id of studentIds) {
            await tx.groupStudents.upsert({
                where: { student_id_group_id: { student_id, group_id: groupId } },
                create: { student_id, group_id: groupId },
                update: ACTIVE,
            });
        }
    }

    private async getByStatus(tx: Tx, id: number, user: AuthUser, status?: VisibleStatus) {
        const group = await tx.groups.findFirst({
            where: { id, ...(status ? { status } : NOT_DELETED), branch: this.branchAccess.branchWhere(user) },
            select: { branch_id: true, status: true },
        });
        if (!group) {
            throw new NotFoundException(notFoundMessage('Group', status));
        }
        return group;
    }

    private async loadPlan(tx: Tx, id: number, status: VisibleStatus, branch_id?: number): Promise<GroupPlan> {
        const group = await tx.groups.findFirst({ where: { id, status, branch_id }, include: withMembers });
        if (!group) {
            throw new NotFoundException(`Group ${id} not found in this branch`);
        }
        const { teachersGroups, groupStudents, ...plan } = group;
        return {
            ...plan,
            teacherIds: teachersGroups.map((member) => member.teacher_id),
            studentIds: groupStudents.map((member) => member.student_id),
        };
    }

    private assertNotPast(date: Date) {
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        if (date < today) {
            throw new BadRequestException('start_date cannot be in the past');
        }
    }

    /** Guruhning barcha qoidalari: filialga tegishlilik, xona sig'imi va jadval to'qnashuvi. */
    private async assertPlan(tx: Tx, plan: GroupPlan) {
        const inBranch = { branch_id: plan.branch_id, ...ACTIVE };

        const course = await tx.courses.findFirst({ where: { id: plan.course_id, ...inBranch } });
        if (!course) {
            throw new NotFoundException('Course not found in this branch');
        }
        const room = await tx.rooms.findFirst({ where: { id: plan.room_id, ...inBranch } });
        if (!room) {
            throw new NotFoundException('Room not found in this branch');
        }

        const teachers = await tx.teachers.findMany({
            where: { id: { in: plan.teacherIds }, ...inBranch }, select: { id: true },
        });
        this.assertAllFound('Teachers', plan.teacherIds, teachers);
        const students = await tx.students.findMany({
            where: { id: { in: plan.studentIds }, ...inBranch }, select: { id: true },
        });
        this.assertAllFound('Students', plan.studentIds, students);

        if (plan.studentIds.length > room.capacity) {
            throw new ConflictException(`Room capacity is ${room.capacity}, but the group has ${plan.studentIds.length} students`);
        }
        if (endsAfterMidnight({ ...plan, duration_minutes: course.duration_minutes })) {
            throw new BadRequestException('Lesson must end before midnight');
        }

        await this.assertNoConflicts(tx, plan, course);
    }

    private assertAllFound(label: string, ids: number[], found: { id: number }[]) {
        const missing = ids.filter((id) => !found.some((item) => item.id === id));
        if (missing.length) {
            throw new NotFoundException(`${label} not found in this branch: ${missing.join(', ')}`);
        }
    }

    private async assertNoConflicts(tx: Tx, plan: GroupPlan, course: { duration_minutes: number; duration_month: number }) {
        const others = await tx.groups.findMany({
            where: {
                branch_id: plan.branch_id,
                ...ACTIVE,
                NOT: { id: plan.id },
                week_days: { hasSome: plan.week_days },
                OR: [
                    { room_id: plan.room_id },
                    { teachersGroups: { some: { teacher_id: { in: plan.teacherIds }, ...ACTIVE } } },
                    { groupStudents: { some: { student_id: { in: plan.studentIds }, ...ACTIVE } } },
                ],
            },
            include: { courses: true, ...withMembers },
        });

        const schedule = { ...plan, ...pickDuration(course) };
        for (const other of others) {
            if (!overlaps(schedule, { ...other, ...pickDuration(other.courses) })) {
                continue;
            }
            const at = `at this time (group "${other.name}", ${other.start_time})`;
            if (other.room_id === plan.room_id) {
                throw new ConflictException(`Room is already booked ${at}`);
            }
            const teacher = other.teachersGroups.find((member) => plan.teacherIds.includes(member.teacher_id));
            if (teacher) {
                throw new ConflictException(`Teacher ${teacher.teacher_id} is busy ${at}`);
            }
            const student = other.groupStudents.find((member) => plan.studentIds.includes(member.student_id));
            throw new ConflictException(`Student ${student?.student_id} is busy ${at}`);
        }
    }
}

function pickDuration({ duration_minutes, duration_month }: { duration_minutes: number; duration_month: number }) {
    return { duration_minutes, duration_month };
}
