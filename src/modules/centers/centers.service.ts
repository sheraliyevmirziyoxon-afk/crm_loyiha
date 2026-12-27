import { Injectable, NotFoundException } from '@nestjs/common';
import { lockBranches, lockCenter } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CreateCenterDto } from './dto/create.dto.js';
import { UpdateCenterDto } from './dto/update.dto.js';

const centerSelect = {
    id: true,
    name: true,
    status: true,
    created_at: true,
    updated_at: true,
    creators: { where: NOT_DELETED, select: { id: true, fullname: true, phone: true, status: true } },
} as const;

@Injectable()
export class CentersService {
    constructor(private prisma: PrismaService) { }

    async findAll(query: ListQueryDto) {
        const where = { status: query.status, ...searchWhere(query.search, 'name') };
        const [data, total] = await Promise.all([
            this.prisma.centers.findMany({ where, select: centerSelect, ...pageArgs(query) }),
            this.prisma.centers.count({ where }),
        ]);
        return pageResult(data.map(withCreator), total, query);
    }

    async findOne(id: number) {
        const data = await this.prisma.centers.findFirst({
            where: { id, ...NOT_DELETED },
            select: { ...centerSelect, _count: { select: { branches: { where: { status: 'active' } } } } },
        });
        if (!data) {
            throw new NotFoundException('Center not found');
        }
        return { success: true, data: withCreator(data) };
    }

    async create(payload: CreateCenterDto) {
        const data = await this.prisma.centers.create({ data: payload, select: centerSelect });
        return { success: true, message: 'Center created', data: withCreator(data) };
    }

    async update(id: number, payload: UpdateCenterDto) {
        const data = await this.prisma.$transaction(async (tx) => {
            await this.lockByStatus(tx, id, 'active');
            return tx.centers.update({ where: { id }, data: payload, select: centerSelect });
        });
        return { success: true, message: 'Center updated', data: withCreator(data) };
    }

    /**
     * Arxivdagi markazning creator va xodimlari tizimga kira olmaydi (AuthGuard).
     * Butunlay o'chirilsa, ularning telefon va emaili ham bo'shaydi.
     */
    async remove(id: number) {
        const status = await this.prisma.$transaction(async (tx) => {
            const status = removedStatus((await this.lockByStatus(tx, id)).status);
            await tx.centers.update({ where: { id }, data: { status } });
            if (status === 'delete') {
                const branches = await tx.branches.findMany({ where: { center_id: id }, select: { id: true } });
                await lockBranches(tx, branches.map((branch) => branch.id));
                const inCenter = { where: { branch: { center_id: id } }, data: { status } };
                await tx.creators.updateMany({ where: { center_id: id }, data: { status } });
                await tx.staff.updateMany(inCenter);
                await tx.teachers.updateMany(inCenter);
                await tx.students.updateMany(inCenter);
                await tx.branches.updateMany({ where: { center_id: id }, data: { status } });
            }
            return status;
        });
        return { success: true, message: removedMessage('Center', status) };
    }

    async restore(id: number) {
        await this.prisma.$transaction(async (tx) => {
            await this.lockByStatus(tx, id, 'inactive');
            await tx.centers.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Center restored' };
    }

    private async lockByStatus(tx: Prisma.TransactionClient, id: number, status?: VisibleStatus) {
        await lockCenter(tx, id);
        const center = await tx.centers.findFirst({ where: { id, ...(status ? { status } : NOT_DELETED) } });
        if (!center) {
            throw new NotFoundException(notFoundMessage('Center', status));
        }
        return center;
    }
}

/** Markazda bitta creator bo'ladi, shuning uchun ro'yxat emas, bitta obyekt qaytariladi. */
function withCreator<C, T extends { creators: C[] }>({ creators, ...center }: T) {
    return { ...center, creators: (creators[0] as C | undefined) ?? null };
}
