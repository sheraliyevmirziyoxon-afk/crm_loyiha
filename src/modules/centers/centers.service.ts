import { Injectable, NotFoundException } from '@nestjs/common';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import { CreateCenterDto } from './dto/create.dto.js';
import { UpdateCenterDto } from './dto/update.dto.js';

const centerSelect = {
    id: true,
    name: true,
    status: true,
    created_at: true,
    updated_at: true,
    creators: { select: { id: true, fullname: true, phone: true, status: true } },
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
        return pageResult(data, total, query);
    }

    async findOne(id: number) {
        const data = await this.prisma.centers.findUnique({
            where: { id },
            select: { ...centerSelect, _count: { select: { branches: { where: { status: 'active' } } } } },
        });
        if (!data) {
            throw new NotFoundException('Center not found');
        }
        return { success: true, data };
    }

    async create(payload: CreateCenterDto) {
        const data = await this.prisma.centers.create({ data: payload, select: centerSelect });
        return { success: true, message: 'Center created', data };
    }

    async update(id: number, payload: UpdateCenterDto) {
        await this.assertStatus(id, 'active');
        const data = await this.prisma.centers.update({ where: { id }, data: payload, select: centerSelect });
        return { success: true, message: 'Center updated', data };
    }

    /** Markaz o'chirilsa, uning creator va xodimlari tizimga kira olmaydi (AuthGuard). */
    async setStatus(id: number, status: 'active' | 'inactive') {
        await this.assertStatus(id, status === 'active' ? 'inactive' : 'active');
        await this.prisma.centers.update({ where: { id }, data: { status } });
        return { success: true, message: status === 'active' ? 'Center restored' : 'Center deleted' };
    }

    private async assertStatus(id: number, status: 'active' | 'inactive') {
        if (!await this.prisma.centers.findFirst({ where: { id, status } })) {
            throw new NotFoundException(status === 'active' ? 'Center not found' : 'Deleted center not found');
        }
    }
}
