import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { lockBranches, lockCenter } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';

const branchSelect = {
    id: true,
    name: true,
    phone: true,
    address: true,
    status: true,
    created_at: true,
    updated_at: true,
} as const;

/** Faqat creator ishlatadi, shu sabab center_id doim bor. */
@Injectable()
export class BranchesService {
    constructor(private prisma: PrismaService) { }

    async findAll(query: ListQueryDto, user: AuthUser) {
        const where = {
            center_id: user.center_id!,
            status: query.status,
            ...searchWhere(query.search, 'name', 'phone', 'address'),
        };
        const [data, total] = await Promise.all([
            this.prisma.branches.findMany({ where, select: branchSelect, ...pageArgs(query) }),
            this.prisma.branches.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(id: number, user: AuthUser) {
        const active = { where: { status: 'active' as const } };
        const data = await this.prisma.branches.findFirst({
            where: { id, center_id: user.center_id!, ...NOT_DELETED },
            select: {
                ...branchSelect,
                _count: {
                    select: { room: active, courses: active, staffs: active, teachers: active, students: active, groups: active },
                },
            },
        });
        if (!data) {
            throw new NotFoundException('Branch not found');
        }
        return { success: true, data };
    }

    async create(payload: CreateBranchDto, user: AuthUser) {
        const center_id = user.center_id!;
        const data = await this.prisma.$transaction(async (tx) => {
            await lockCenter(tx, center_id);
            if (!await tx.centers.findFirst({ where: { id: center_id, status: 'active' } })) {
                throw new NotFoundException('Center not found');
            }
            await this.assertPhoneFree(tx, payload.phone);
            return tx.branches.create({ data: { ...payload, center_id }, select: branchSelect });
        });
        return { success: true, message: 'Branch created', data };
    }

    async update(id: number, payload: UpdateBranchDto, user: AuthUser) {
        const data = await this.prisma.$transaction(async (tx) => {
            await this.lockByStatus(tx, id, user, 'active');
            if (payload.phone) {
                await this.assertPhoneFree(tx, payload.phone, id);
            }
            return tx.branches.update({ where: { id }, data: payload, select: branchSelect });
        });
        return { success: true, message: 'Branch updated', data };
    }

    async remove(id: number, user: AuthUser) {
        const status = await this.prisma.$transaction(async (tx) => {
            const status = removedStatus((await this.lockByStatus(tx, id, user)).status);
            if (await tx.groups.count({ where: { branch_id: id, status: 'active' } })) {
                throw new ConflictException('Branch has active groups: delete them first');
            }
            await tx.branches.update({ where: { id }, data: { status } });
            if (status === 'delete') {
                // Filial endi tiklanmaydi, shuning uchun odamlarining telefon va emaili bo'shatiladi
                const inBranch = { where: { branch_id: id }, data: { status } };
                await tx.staff.updateMany(inBranch);
                await tx.teachers.updateMany(inBranch);
                await tx.students.updateMany(inBranch);
            }
            return status;
        });
        return { success: true, message: removedMessage('Branch', status) };
    }

    async restore(id: number, user: AuthUser) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockByStatus(tx, id, user, 'inactive');
            await tx.branches.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Branch restored' };
    }

    private async lockByStatus(tx: Prisma.TransactionClient, id: number, user: AuthUser, status?: VisibleStatus) {
        await lockBranches(tx, [id]);
        const branch = await tx.branches.findFirst({
            where: { id, center_id: user.center_id!, ...(status ? { status } : NOT_DELETED) },
        });
        if (!branch) {
            throw new NotFoundException(notFoundMessage('Branch', status));
        }
        return branch;
    }

    private async assertPhoneFree(tx: Prisma.TransactionClient, phone: string, exceptId?: number) {
        if (await tx.branches.findFirst({ where: { phone, ...NOT_DELETED, NOT: { id: exceptId } } })) {
            throw new ConflictException('Branch already exists with this phone');
        }
    }
}
