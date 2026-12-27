import { ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';

/**
 * Filial jadvalini o'zgartiradigan tranzaksiyalarni navbatga qo'yadi.
 * Busiz ikki parallel so'rov bitta xonani bir vaqtda band qilib qo'yishi mumkin.
 */
export async function lockBranch(tx: Prisma.TransactionClient, branchId: number) {
    await tx.$queryRaw`SELECT id FROM "Branches" WHERE id = ${branchId} FOR UPDATE`;
}

/** Filialga ruxsat qoidasi faqat shu yerda: creator o'z markazi, admin o'z filiali bilan ishlaydi. */
@Injectable()
export class BranchAccessService {
    constructor(private prisma: PrismaService) { }

    async assertBranch(user: AuthUser, branchId: number) {
        await this.assertBranches(user, [branchId]);
    }

    async assertBranches(user: AuthUser, branchIds: number[]) {
        const branches = await this.prisma.branches.findMany({
            where: { AND: [{ id: { in: branchIds } }, this.branchWhere(user)] },
            select: { id: true },
        });
        const allowed = new Set(branches.map((branch) => branch.id));
        const denied = branchIds.filter((id) => !allowed.has(id));

        if (denied.length) {
            throw new ForbiddenException(`You do not have access to branch: ${denied.join(', ')}`);
        }
    }

    /** Foydalanuvchi ko'ra oladigan filiallar. `{ branch: branchWhere(user) }` ko'rinishida ham ishlatiladi. */
    branchWhere(user: AuthUser) {
        return {
            status: 'active' as const,
            // null hech qachon filtrsiz qolmasin: -1 bilan natija bo'sh bo'ladi
            center_id: user.center_id ?? -1,
            ...(user.type === 'staff' && { id: user.branch_id ?? -1 }),
        };
    }
}
