import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import { lockCenter } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';

const creatorSelect = {
    id: true,
    fullname: true,
    phone: true,
    email: true,
    gender: true,
    photo: true,
    status: true,
    center: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class CreatorsService {
    constructor(private prisma: PrismaService) { }

    async findAll(query: ListQueryDto) {
        const where = { status: query.status, ...searchWhere(query.search, 'fullname', 'phone', 'email') };
        const [data, total] = await Promise.all([
            this.prisma.creators.findMany({ where, select: creatorSelect, ...pageArgs(query) }),
            this.prisma.creators.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(centerId: number) {
        const data = await this.prisma.creators.findFirst({
            where: { center_id: centerId, ...NOT_DELETED },
            select: creatorSelect,
        });
        if (!data) {
            throw new NotFoundException('Creator not found');
        }
        return { success: true, data };
    }

    async create(centerId: number, payload: CreateCreatorDto) {
        const password = await argon.hash(payload.password);
        const data = await this.prisma.$transaction(async (tx) => {
            await lockCenter(tx, centerId);
            const center = await tx.centers.findFirst({
                where: { id: centerId, status: 'active' },
                select: { creators: { where: NOT_DELETED, select: { status: true } } },
            });
            if (!center) {
                throw new NotFoundException('Center not found');
            }
            const [existing] = center.creators;
            if (existing) {
                throw new ConflictException(
                    existing.status === 'active'
                        ? 'Creator already exists for this center'
                        : 'This center has an archived creator: restore it or delete it from the archive',
                );
            }
            return tx.creators.create({
                data: { ...payload, password, center_id: centerId },
                select: creatorSelect,
            });
        });
        return { success: true, message: 'Creator created', data };
    }

    async update(centerId: number, { password, ...payload }: UpdateCreatorDto) {
        const hash = password && await argon.hash(password);
        const data = await this.prisma.$transaction(async (tx) => {
            const { id } = await this.lockByStatus(tx, centerId, 'active');
            return tx.creators.update({
                where: { id },
                data: { ...payload, password: hash },
                select: creatorSelect,
            });
        });
        return { success: true, message: 'Creator updated', data };
    }

    async remove(centerId: number) {
        const status = await this.prisma.$transaction(async (tx) => {
            const creator = await this.lockByStatus(tx, centerId);
            const status = removedStatus(creator.status);
            await tx.creators.update({ where: { id: creator.id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Creator', status) };
    }

    async restore(centerId: number) {
        await this.prisma.$transaction(async (tx) => {
            const { id } = await this.lockByStatus(tx, centerId, 'inactive');
            await tx.creators.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Creator restored' };
    }

    private async lockByStatus(tx: Prisma.TransactionClient, centerId: number, status?: VisibleStatus) {
        await lockCenter(tx, centerId);
        const creator = await tx.creators.findFirst({
            where: { center_id: centerId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!creator) {
            throw new NotFoundException(notFoundMessage('Creator', status));
        }
        return creator;
    }
}
