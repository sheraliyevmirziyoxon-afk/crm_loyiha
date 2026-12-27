import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { AuthUser } from '../auth/auth-user.js';

/**
 * Filialni o'zgartiradigan tranzaksiyalarni navbatga qo'yadi. Busiz ikki parallel so'rov bitta xonani
 * bir vaqtda band qilishi mumkin. Tartib bir xil (id bo'yicha), aks holda ikki tranzaksiya bir-birini kutib qoladi.
 */
export async function lockBranches(tx: Prisma.TransactionClient, branchIds: number[]) {
    await tx.$queryRaw`SELECT id FROM "Branches" WHERE id = ANY(${branchIds}::int[]) ORDER BY id FOR UPDATE`;
}

/** Markaz filiallardan oldin band qilinadi. */
export async function lockCenter(tx: Prisma.TransactionClient, centerId: number) {
    await tx.$queryRaw`SELECT id FROM "centers" WHERE id = ${centerId} FOR UPDATE`;
}

/** Filialga ruxsat qoidasi faqat shu yerda: creator o'z markazi, admin o'z filiali bilan ishlaydi. */
@Injectable()
export class BranchAccessService {
    constructor(private prisma: PrismaService) { }

    async assertBranch(user: AuthUser, branchId: number) {
        await this.assertBranches(user, [branchId]);
    }

    /** Filiallarni band qiladi va ruxsatni shundan keyin tekshiradi: kutish paytida filial o'chirilgan bo'lishi mumkin. */
    async lockAndAssert(tx: Prisma.TransactionClient, user: AuthUser, ...branchIds: number[]) {
        await lockBranches(tx, branchIds);
        await this.assertBranches(user, branchIds, tx);
    }

    /**
     * O'qituvchi yoki talabaning filialini (kerak bo'lsa, yangi filialni ham) band qiladi va yozuvni qayta o'qiydi.
     * `load` ruxsat va holatni ham tekshirishi kerak.
     */
    async lockMember<T extends { branch_id: number }>(
        tx: Prisma.TransactionClient, user: AuthUser, load: () => Promise<T>, newBranchId?: number,
    ): Promise<T> {
        const { branch_id } = await load();
        await this.lockAndAssert(tx, user, branch_id, newBranchId ?? branch_id);
        const member = await load();
        if (member.branch_id !== branch_id) {
            throw new ConflictException('The branch has just been changed, try again');
        }
        return member;
    }

    private async assertBranches(user: AuthUser, branchIds: number[], tx: Prisma.TransactionClient = this.prisma) {
        const branches = await tx.branches.findMany({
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
