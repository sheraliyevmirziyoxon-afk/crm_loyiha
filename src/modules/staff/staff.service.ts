import { Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { removePhoto } from '../../common/upload/photo-upload.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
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
    gender: true,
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
        const password = await argon.hash(payload.password);
        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, payload.branch_id);
            return tx.staff.create({
                data: {
                    fullname: payload.fullname,
                    role: payload.role,
                    phone: payload.phone,
                    email: payload.email,
                    gender: payload.gender,
                    branch_id: payload.branch_id,
                    birthdate: new Date(payload.birthdate),
                    password,
                    photo,
                },
                select: staffSelect,
            });
        });
        return { success: true, message: 'Staff created', data };
    }

    async update(branchId: number, id: number, payload: UpdateStaffDto, user: AuthUser, photo?: string) {
        const password = payload.password && await argon.hash(payload.password);

        const { data, oldPhoto } = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId, payload.branch_id ?? branchId);
            // Profil (PATCH /auth/me) filialni qulflamaydi, shuning uchun almashtirilayotgan rasm qator qulfi bilan o'qiladi
            await tx.$queryRaw`SELECT id FROM "Staff" WHERE id = ${id} FOR UPDATE`;
            const current = await this.getByStatus(tx, branchId, id, 'active');
            const data = await tx.staff.update({
                where: { id },
                data: {
                    fullname: payload.fullname,
                    role: payload.role,
                    phone: payload.phone,
                    email: payload.email,
                    gender: payload.gender,
                    branch_id: payload.branch_id,
                    birthdate: payload.birthdate && new Date(payload.birthdate),
                    password,
                    photo,
                },
                select: staffSelect,
            });
            return { data, oldPhoto: current.photo };
        });
        if (photo) {
            await removePhoto(oldPhoto);
        }
        return { success: true, message: 'Staff updated', data };
    }

    async remove(branchId: number, id: number, user: AuthUser) {
        const status = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            const status = removedStatus((await this.getByStatus(tx, branchId, id)).status);
            await tx.staff.update({ where: { id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Staff', status) };
    }

    async restore(branchId: number, id: number, user: AuthUser) {
        await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            await this.getByStatus(tx, branchId, id, 'inactive');
            await tx.staff.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Staff restored' };
    }

    private async getByStatus(tx: Prisma.TransactionClient, branchId: number, id: number, status?: VisibleStatus) {
        const staff = await tx.staff.findFirst({
            where: { id, branch_id: branchId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!staff) {
            throw new NotFoundException(notFoundMessage('Staff', status));
        }
        return staff;
    }
}
