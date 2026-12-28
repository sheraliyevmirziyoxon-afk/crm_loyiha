# CRM

O'quv markazlari uchun CRM API: NestJS, Prisma, PostgreSQL, Redis.

## Ishga tushirish

PostgreSQL va Redis kerak.

```bash
pnpm install
cp .env.example .env      # qiymatlarni to'ldiring
pnpm prisma:generate
pnpm prisma:deploy
pnpm start:dev
```

Swagger: <http://localhost:3000/swagger>. API manzillari `/api/v1` bilan boshlanadi.

## Rollar

| Rol | Nima qila oladi |
|---|---|
| `superadmin` | Markazlar va ularning creator'lari |
| `creator` | O'z markazining filiallari va ulardagi hamma narsa |
| `admin` | O'z filialidagi xona, kurs, o'qituvchi, talaba va guruhlar |

Creator `/auth/login/creator`, qolganlar `/auth/login` orqali kiradi.

## Profil va parol

- Odam yaratilganda email va jins majburiy.
- `PATCH /auth/me`: hamma rol o'z ismi, telefoni, emaili, jinsi va rasmini shu yerdan o'zgartiradi. Faqat yuborilgan maydon o'zgaradi. Telefon yoki email almashsa, `currentPassword` kerak.
- Parol unutilsa: `POST /auth/send/otp` kodni emailga yuboradi, `PATCH /auth/forget/password` yangi parolni o'rnatadi. Creator ikkalasida ham `"type": "creator"` yuboradi.

## Umumiy qoidalar

- Birinchi `DELETE` yozuvni arxivga oladi (`inactive`), `PATCH .../restore` uni qaytaradi. Arxiv: `?status=inactive`.
- Arxivdagi yozuvga yana `DELETE` yuborilsa, u butunlay o'chiriladi (`delete`): API'da ko'rinmaydi va tiklanmaydi, lekin bazada qoladi. Telefoni, emaili va nomi yangi yozuv uchun bo'shaydi.
- Markaz yoki filial butunlay o'chirilsa, undagi odamlar ham `delete` bo'ladi.
- Ro'yxatlar: `?page=1&limit=20&search=...&status=active|inactive`. Teachers, students va groups'da `branch_id` ham bor.
- Hisob, filial yoki markaz o'chirilsa, eski token ham darhol ishlamay qoladi.
- Guruh saqlanganda xona sig'imi hamda xona, o'qituvchi va talabaning bandligi tekshiriladi.
- Faol guruh ishlatayotgan xona, kurs, o'qituvchi yoki filialni o'chirib bo'lmaydi.

## Testlar

```bash
pnpm test
TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/crm_test pnpm test:e2e
```

E2e testlar bazani **tozalaydi**, shuning uchun nomida `test` bor alohida baza talab qilinadi. Redis ham ishlab turishi kerak.

## Superadmin parolini tiklash

Superadmin faqat birinchi ishga tushishda `.env` dan yaratiladi, keyin `.env` dagi parol o'z-o'zidan qo'llanmaydi.
Parol unutilgan bo'lsa, `.env` dagi `SUPERADMIN_PASSWORD` ga yangisini yozing va `pnpm superadmin:reset` ni ishga tushiring. Buyruq login telefonini ham ko'rsatadi.
