import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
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
        const data = await this.prisma.creators.findUnique({
            where: { center_id: centerId },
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
            select: { creators: { select: { status: true } } },
        });
        if (!center) {
            throw new NotFoundException('Center not found');
        }
        if (center.creators) {
            throw new ConflictException(
                center.creators.status === 'active'
                    ? 'Creator already exists for this center'
                    : 'This center has a deleted creator: restore it and update its data',
            );
        }

        const data = await this.prisma.creators.create({
            data: { ...payload, password: await argon.hash(payload.password), center_id: centerId },
            select: creatorSelect,
        });
        return { success: true, message: 'Creator created', data };
    }

    async update(centerId: number, { password, ...payload }: UpdateCreatorDto) {
        await this.assertStatus(centerId, 'active');
        const data = await this.prisma.creators.update({
            where: { center_id: centerId },
            data: { ...payload, ...(password && { password: await argon.hash(password) }) },
            select: creatorSelect,
        });
        return { success: true, message: 'Creator updated', data };
    }

    async setStatus(centerId: number, status: 'active' | 'inactive') {
        await this.assertStatus(centerId, status === 'active' ? 'inactive' : 'active');
        await this.prisma.creators.update({ where: { center_id: centerId }, data: { status } });
        return { success: true, message: status === 'active' ? 'Creator restored' : 'Creator deleted' };
    }

    private async assertStatus(centerId: number, status: 'active' | 'inactive') {
        if (!await this.prisma.creators.findFirst({ where: { center_id: centerId, status } })) {
            throw new NotFoundException(status === 'active' ? 'Creator not found' : 'Deleted creator not found');
        }
    }
}
