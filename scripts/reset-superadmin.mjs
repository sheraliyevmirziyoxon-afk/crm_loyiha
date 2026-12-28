// Superadmin parolini .env dagi SUPERADMIN_PASSWORD ga almashtiradi: pnpm superadmin:reset
import 'dotenv/config';
import argon from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';

const password = process.env.SUPERADMIN_PASSWORD ?? '';
if (password.length < 8 || password.length > 64) {
    throw new Error('.env: SUPERADMIN_PASSWORD 8 dan 64 tagacha belgi bolsin');
}
const db = await new PrismaPg({ connectionString: process.env.DATABASE_URL }).connect();
const { rows } = await db.queryRaw({
    sql: `UPDATE "Staff" SET password = $1, status = 'active', updated_at = now()
          WHERE id = (SELECT id FROM "Staff" WHERE role = 'superadmin' AND status <> 'delete' ORDER BY id LIMIT 1)
          RETURNING phone`,
    args: [await argon.hash(password)],
    argTypes: [{ scalarType: 'string', arity: 'scalar' }],
});
await db.dispose();
if (rows[0]) {
    console.log(`Tayyor. Login telefoni: ${rows[0][0]}`);
} else {
    console.error('Superadmin topilmadi');
    process.exitCode = 1;
}
