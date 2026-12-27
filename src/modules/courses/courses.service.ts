import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createdBy, type AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService, lockBranch } from '../../common/branch-access/branch-access.service.js';
import { ListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';

const courseSelect = {
    id: true,
    name: true,
    duration_minutes: true,
    duration_month: true,
    price: true,
    description: true,
    status: true,
    branch: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class CoursesService {
    constructor(
        private prisma: PrismaService,
        private branchAccess: BranchAccessService,
    ) { }

    async findAll(branchId: number, query: ListQueryDto, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const where = {
            branch_id: branchId,
            status: query.status,
            ...searchWhere(query.search, 'name', 'description'),
        };
        const [data, total] = await Promise.all([
            this.prisma.courses.findMany({ where, select: courseSelect, ...pageArgs(query) }),
            this.prisma.courses.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.courses.findFirst({
            where: { id, branch_id: branchId, ...NOT_DELETED },
            select: {
                ...courseSelect,
                groups: { where: { status: 'active' }, select: { id: true, name: true } },
            },
        });
        if (!data) {
            throw new NotFoundException('Course not found');
        }
        return { success: true, data };
    }

    /** Kurs har bir filialda alohida yozuv bo'ladi: yo hammasida yaratiladi, yo hech birida. */
    async create({ branchIds, ...payload }: CreateCourseDto, user: AuthUser) {
        await this.branchAccess.assertBranches(user, branchIds);

        const existing = await this.prisma.courses.findFirst({
            where: { name: payload.name, branch_id: { in: branchIds }, ...NOT_DELETED },
        });
        if (existing) {
            throw new ConflictException(`Course already exists with this name in branch ${existing.branch_id}`);
        }

        const data = await this.prisma.$transaction(
            branchIds.map((branch_id) =>
                this.prisma.courses.create({
                    data: { ...payload, branch_id, ...createdBy(user) },
                    select: courseSelect,
                }),
            ),
        );
        return { success: true, message: 'Course created', data };
    }

    async update(branchId: number, id: number, payload: UpdateCourseDto, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const data = await this.prisma.$transaction(async (tx) => {
            await lockBranch(tx, branchId);
            const course = await this.getByStatus(tx, branchId, id, 'active');
            const durationChanged =
                (payload.duration_minutes ?? course.duration_minutes) !== course.duration_minutes ||
                (payload.duration_month ?? course.duration_month) !== course.duration_month;
            // Davomiylik guruhlar jadvaliga ta'sir qiladi va to'qnashuv keltirib chiqarishi mumkin
            if (durationChanged && await this.hasActiveGroups(tx, id)) {
                throw new ConflictException('Duration cannot be changed while the course has active groups');
            }
            return tx.courses.update({ where: { id }, data: payload, select: courseSelect });
        });
        return { success: true, message: 'Course updated', data };
    }

    async remove(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        const status = await this.prisma.$transaction(async (tx) => {
            await lockBranch(tx, branchId);
            const status = removedStatus((await this.getByStatus(tx, branchId, id)).status);
            if (await this.hasActiveGroups(tx, id)) {
                throw new ConflictException('Course has active groups: delete them first');
            }
            await tx.courses.update({ where: { id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Course', status) };
    }

    async restore(branchId: number, id: number, user: AuthUser) {
        await this.branchAccess.assertBranch(user, branchId);
        await this.getByStatus(this.prisma, branchId, id, 'inactive');
        await this.prisma.courses.update({ where: { id }, data: { status: 'active' } });
        return { success: true, message: 'Course restored' };
    }

    private async getByStatus(tx: Prisma.TransactionClient, branchId: number, id: number, status?: VisibleStatus) {
        const course = await tx.courses.findFirst({
            where: { id, branch_id: branchId, ...(status ? { status } : NOT_DELETED) },
        });
        if (!course) {
            throw new NotFoundException(notFoundMessage('Course', status));
        }
        return course;
    }

    private async hasActiveGroups(tx: Prisma.TransactionClient, id: number) {
        return await tx.groups.count({ where: { course_id: id, status: 'active' } }) > 0;
    }
}
