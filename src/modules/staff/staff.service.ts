import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { removePhoto } from '../../common/upload/photo-upload.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';

const staffSelect = {
    id: true,
    fullname: true,
    role: true,
    phone: true,
    email: true,
    photo: true,
    birthdate: true,
    status: true,
    branch: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class StaffService {
    constructor(
        private prisma: PrismaService,
        private branchAccess: BranchAccessService,
    ) { }

    async findAll(branchId: number, query: ListQueryDto, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const where = {
            branch_id: branchId,
            status: query.status,
            ...searchWhere(query.search, 'fullname', 'phone', 'email'),
        };
        const [data, total] = await Promise.all([
            this.prisma.staff.findMany({ where, select: staffSelect, ...pageArgs(query) }),
            this.prisma.staff.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.staff.findFirst({
            where: { id, branch_id: branchId, ...NOT_DELETED },
            select: staffSelect,
        });
        if (!data) {
            throw new NotFoundException('Staff not found');
        }
        return { success: true, data };
    }

    async create(payload: CreateStaffDto, user: AuthUser, photo?: string) {
        await this.branchAccess.assertBranch(user, payload.branch_id);
        const data = await this.prisma.staff.create({
            data: {
                fullname: payload.fullname,
                role: payload.role,
                phone: payload.phone,
                email: payload.email,
                branch_id: payload.branch_id,
                birthdate: new Date(payload.birthdate),
                password: await argon.hash(payload.password),
                photo,
            },
            select: staffSelect,
        });
        return { success: true, message: 'Staff created', data };
    }

    async update(branchId: number, id: number, payload: UpdateStaffDto, user: AuthUser, photo?: string) {
        if (user.type === 'staff' && user.id !== id) {
            throw new ForbiddenException('You can only update your own data');
        }
        await this.branchAccess.assertBranch(user, branchId);
        const staff = await this.getByStatus(branchId, id, 'active');
        if (payload.branch_id !== undefined) {
            await this.branchAccess.assertBranch(user, payload.branch_id);
        }

        const data = await this.prisma.staff.update({
            where: { id },
            data: {
                fullname: payload.fullname,
                role: payload.role,
                phone: payload.phone,
                email: payload.email,
                branch_id: payload.branch_id,
                birthdate: payload.birthdate && new Date(payload.birthdate),
                password: payload.password && await argon.hash(payload.password),
                photo,
            },
            select: staffSelect,
        });
        if (photo) {
            await removePhoto(staff.photo);
        }
        return { success: true, message: 'Staff updated', data };
    }

    async remove(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const status = removedStatus((await this.getByStatus(branchId, id)).status);
        await this.prisma.staff.update({ where: { id }, data: { status } });
        return { success: true, message: removedMessage('Staff', status) };
    }

    async restore(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        await this.getByStatus(branchId, id, 'inactive');
        await this.prisma.staff.update({ where: { id }, data: { status: 'active' } });
        return { success: true, message: 'Staff restored' };
    }

    private async getByStatus(branchId: number, id: number, status?: VisibleStatus) {
        const staff = await this.prisma.staff.findFirst({
            where: { id, branch_id: branchId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!staff) {
            throw new NotFoundException(notFoundMessage('Staff', status));
        }
        return staff;
    }
}
