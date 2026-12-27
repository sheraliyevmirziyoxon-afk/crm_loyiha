import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';

const roomSelect = {
    id: true,
    name: true,
    capacity: true,
    status: true,
    branch: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class RoomsService {
    constructor(
        private prisma: PrismaService,
        private branchAccess: BranchAccessService,
    ) { }

    async findAll(branchId: number, query: ListQueryDto, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const where = { branch_id: branchId, status: query.status, ...searchWhere(query.search, 'name') };
        const [data, total] = await Promise.all([
            this.prisma.rooms.findMany({ where, select: roomSelect, ...pageArgs(query) }),
            this.prisma.rooms.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.rooms.findFirst({
            where: { id, branch_id: branchId, ...NOT_DELETED },
            select: {
                ...roomSelect,
                groups: {
                    where: { status: 'active' },
                    select: { id: true, name: true, week_days: true, start_time: true, start_date: true },
                },
            },
        });
        if (!data) {
            throw new NotFoundException('Room not found');
        }
        return { success: true, data };
    }

    async create(branchId: number, payload: CreateRoomDto, user: AuthUser) {
        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            return tx.rooms.create({ data: { ...payload, branch_id: branchId }, select: roomSelect });
        });
        return { success: true, message: 'Room created', data };
    }

    async update(branchId: number, id: number, payload: UpdateRoomDto, user: AuthUser) {
        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            await this.getByStatus(tx, branchId, id, 'active');
            if (payload.capacity !== undefined) {
                await this.assertCapacityFits(tx, id, payload.capacity);
            }
            return tx.rooms.update({ where: { id }, data: payload, select: roomSelect });
        });
        return { success: true, message: 'Room updated', data };
    }

    async remove(branchId: number, id: number, user: AuthUser) {
        const status = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            const status = removedStatus((await this.getByStatus(tx, branchId, id)).status);
            if (await tx.groups.count({ where: { room_id: id, status: 'active' } })) {
                throw new ConflictException('Room is used by active groups: move or delete them first');
            }
            await tx.rooms.update({ where: { id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Room', status) };
    }

    async restore(branchId: number, id: number, user: AuthUser) {
        await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, branchId);
            await this.getByStatus(tx, branchId, id, 'inactive');
            await tx.rooms.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Room restored' };
    }

    private async getByStatus(tx: Prisma.TransactionClient, branchId: number, id: number, status?: VisibleStatus) {
        const room = await tx.rooms.findFirst({
            where: { id, branch_id: branchId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!room) {
            throw new NotFoundException(notFoundMessage('Room', status));
        }
        return room;
    }

    /** Sig'imni xonadagi eng katta guruhdan kichik qilib bo'lmaydi. */
    private async assertCapacityFits(tx: Prisma.TransactionClient, id: number, capacity: number) {
        const groups = await tx.groups.findMany({
            where: { room_id: id, status: 'active' },
            select: { name: true, _count: { select: { groupStudents: { where: { status: 'active' } } } } },
        });
        const tooBig = groups.find((group) => group._count.groupStudents > capacity);
        if (tooBig) {
            throw new ConflictException(`Group "${tooBig.name}" has ${tooBig._count.groupStudents} students`);
        }
    }
}
