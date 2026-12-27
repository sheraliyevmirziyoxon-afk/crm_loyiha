import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';

const creatorSelect = {
    id: true,
    fullname: true,
    phone: true,
    status: true,
    center: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class CreatorsService {
    constructor(private prisma: PrismaService) { }

    async findAll(query: ListQueryDto) {
        const where = { status: query.status, ...searchWhere(query.search, 'fullname', 'phone') };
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
        const center = await this.prisma.centers.findFirst({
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

        const data = await this.prisma.creators.create({
            data: { ...payload, password: await argon.hash(payload.password), center_id: centerId },
            select: creatorSelect,
        });
        return { success: true, message: 'Creator created', data };
    }

    async update(centerId: number, { password, ...payload }: UpdateCreatorDto) {
        const { id } = await this.getByStatus(centerId, 'active');
        const data = await this.prisma.creators.update({
            where: { id },
            data: { ...payload, ...(password && { password: await argon.hash(password) }) },
            select: creatorSelect,
        });
        return { success: true, message: 'Creator updated', data };
    }

    async remove(centerId: number) {
        const creator = await this.getByStatus(centerId);
        const status = removedStatus(creator.status);
        await this.prisma.creators.update({ where: { id: creator.id }, data: { status } });
        return { success: true, message: removedMessage('Creator', status) };
    }

    async restore(centerId: number) {
        const { id } = await this.getByStatus(centerId, 'inactive');
        await this.prisma.creators.update({ where: { id }, data: { status: 'active' } });
        return { success: true, message: 'Creator restored' };
    }

    private async getByStatus(centerId: number, status?: VisibleStatus) {
        const creator = await this.prisma.creators.findFirst({
            where: { center_id: centerId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!creator) {
            throw new NotFoundException(notFoundMessage('Creator', status));
        }
        return creator;
    }
}
