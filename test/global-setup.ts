import { execFileSync } from 'child_process';

/** Testlar bazani tozalaydi, shuning uchun ular faqat alohida TEST_DATABASE_URL bilan ishlaydi. */
export default function setup() {
    const url = process.env.TEST_DATABASE_URL;
    if (!url || !new URL(url).pathname.includes('test')) {
        throw new Error('Set TEST_DATABASE_URL to a separate database whose name contains "test"');
    }
    process.env.DATABASE_URL = url;
    process.env.SECRETKEY = 'test-secret';
    process.env.REDIS_URL = process.env.TEST_REDIS_URL || 'redis://localhost:6379/15';
    process.env.AUTH_RATE_LIMIT = '1000';
    process.env.SUPERADMIN_PHONE = '+998900000000';
    process.env.SUPERADMIN_PASSWORD = 'super-password';
    process.env.SUPERADMIN_EMAIL = 'super@example.com';
    execFileSync('npx', ['prisma', 'migrate', 'deploy', '--config', 'prisma7.config.ts'], { stdio: 'pipe' });
}
