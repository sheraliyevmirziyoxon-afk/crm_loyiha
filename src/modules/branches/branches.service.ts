import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { lockBranch } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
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
            where: { id, center_id: user.center_id! },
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
        await this.assertPhoneFree(payload.phone);
        const data = await this.prisma.branches.create({
            data: { ...payload, center_id: user.center_id! },
            select: branchSelect,
        });
        return { success: true, message: 'Branch created', data };
    }

    async update(id: number, payload: UpdateBranchDto, user: AuthUser) {
        await this.assertStatus(id, user, 'active');
        if (payload.phone) {
            await this.assertPhoneFree(payload.phone, id);
        }
        const data = await this.prisma.branches.update({ where: { id }, data: payload, select: branchSelect });
        return { success: true, message: 'Branch updated', data };
    }

    async remove(id: number, user: AuthUser) {
        await this.assertStatus(id, user, 'active');
        await this.prisma.$transaction(async (tx) => {
            await lockBranch(tx, id);
            if (await tx.groups.count({ where: { branch_id: id, status: 'active' } })) {
                throw new ConflictException('Branch has active groups: delete them first');
            }
            await tx.branches.update({ where: { id }, data: { status: 'inactive' } });
        });
        return { success: true, message: 'Branch deleted' };
    }

    async restore(id: number, user: AuthUser) {
        await this.assertStatus(id, user, 'inactive');
        await this.prisma.branches.update({ where: { id }, data: { status: 'active' } });
        return { success: true, message: 'Branch restored' };
    }

    private async assertStatus(id: number, user: AuthUser, status: 'active' | 'inactive') {
        const branch = await this.prisma.branches.findFirst({ where: { id, status, center_id: user.center_id! } });
        if (!branch) {
            throw new NotFoundException(status === 'active' ? 'Branch not found' : 'Deleted branch not found');
        }
    }

    private async assertPhoneFree(phone: string, exceptId?: number) {
        if (await this.prisma.branches.findFirst({ where: { phone, NOT: { id: exceptId } } })) {
            throw new ConflictException('Branch already exists with this phone');
        }
    }
}
