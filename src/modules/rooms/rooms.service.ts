import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService, lockBranch } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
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
            where: { id, branch_id: branchId },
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
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.rooms.create({
            data: { ...payload, branch_id: branchId },
            select: roomSelect,
        });
        return { success: true, message: 'Room created', data };
    }

    async update(branchId: number, id: number, payload: UpdateRoomDto, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.$transaction(async (tx) => {
            await lockBranch(tx, branchId);
            await this.assertStatus(tx, branchId, id, 'active');
            if (payload.capacity !== undefined) {
                await this.assertCapacityFits(tx, id, payload.capacity);
            }
            return tx.rooms.update({ where: { id }, data: payload, select: roomSelect });
        });
        return { success: true, message: 'Room updated', data };
    }

    async remove(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        await this.prisma.$transaction(async (tx) => {
            await lockBranch(tx, branchId);
            await this.assertStatus(tx, branchId, id, 'active');
            if (await tx.groups.count({ where: { room_id: id, status: 'active' } })) {
                throw new ConflictException('Room is used by active groups: move or delete them first');
            }
            await tx.rooms.update({ where: { id }, data: { status: 'inactive' } });
        });
        return { success: true, message: 'Room deleted' };
    }

    async restore(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        await this.assertStatus(this.prisma, branchId, id, 'inactive');
        await this.prisma.rooms.update({ where: { id }, data: { status: 'active' } });
        return { success: true, message: 'Room restored' };
    }

    private async assertStatus(tx: Prisma.TransactionClient, branchId: number, id: number, status: 'active' | 'inactive') {
        if (!await tx.rooms.findFirst({ where: { id, status, branch_id: branchId } })) {
            throw new NotFoundException(status === 'active' ? 'Room not found' : 'Deleted room not found');
        }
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
