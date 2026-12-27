import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import argon from 'argon2';
import { createdBy, type AuthUser } from '../../common/auth/auth-user.js';
import { BranchAccessService } from '../../common/branch-access/branch-access.service.js';
import { BranchListQueryDto, pageArgs, pageResult, searchWhere } from '../../common/dto/list-query.dto.js';
import { NOT_DELETED, notFoundMessage, removedMessage, removedStatus, type VisibleStatus } from '../../common/dto/status.js';
import { removePhoto } from '../../common/upload/photo-upload.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { GroupsService } from '../groups/groups.service.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { UpdateStudentDto } from './dto/update-student.dto.js';

const studentSelect = {
    id: true,
    fullname: true,
    phone: true,
    email: true,
    photo: true,
    gender: true,
    birthdate: true,
    status: true,
    branch: { select: { id: true, name: true } },
    created_at: true,
    updated_at: true,
} as const;

@Injectable()
export class StudentsService {
    constructor(
        private prisma: PrismaService,
        private branchAccess: BranchAccessService,
        private groupsService: GroupsService,
    ) { }

    async findAll(query: BranchListQueryDto, user: AuthUser) {
        if (query.branch_id) {
            await this.branchAccess.assertBranch(user, query.branch_id);
        }
        const where = {
            branch_id: query.branch_id,
            branch: this.branchAccess.branchWhere(user),
            status: query.status,
            ...searchWhere(query.search, 'fullname', 'phone', 'email'),
        };
        const [data, total] = await Promise.all([
            this.prisma.students.findMany({ where, select: studentSelect, ...pageArgs(query) }),
            this.prisma.students.count({ where }),
        ]);
        return pageResult(data, total, query);
    }

    async findOne(id: number, user: AuthUser) {
        const student = await this.prisma.students.findFirst({
            where: { id, ...NOT_DELETED, branch: this.branchAccess.branchWhere(user) },
            select: {
                ...studentSelect,
                groupStudents: {
                    where: { status: 'active', group: { status: 'active' } },
                    select: {
                        group: {
                            select: { id: true, name: true, week_days: true, start_time: true, start_date: true },
                        },
                    },
                },
            },
        });
        if (!student) {
            throw new NotFoundException('Student not found');
        }
        const { groupStudents, ...data } = student;
        return { success: true, data: { ...data, groups: groupStudents.map((member) => member.group) } };
    }

    async create(payload: CreateStudentDto, user: AuthUser, photo?: string) {
        const password = await argon.hash(payload.password);

        const data = await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockAndAssert(tx, user, payload.branch_id);
            const student = await tx.students.create({
                data: {
                    fullname: payload.fullname,
                    phone: payload.phone,
                    email: payload.email,
                    gender: payload.gender,
                    branch_id: payload.branch_id,
                    birthdate: new Date(payload.birthdate),
                    password,
                    photo,
                    ...createdBy(user),
                },
                select: studentSelect,
            });
            for (const groupId of payload.groupIds ?? []) {
                await this.groupsService.join(tx, groupId, payload.branch_id, { studentIds: [student.id] });
            }
            return student;
        });
        return { success: true, message: 'Student created', data };
    }

    async update(id: number, payload: UpdateStudentDto, user: AuthUser, photo?: string) {
        const password = payload.password && await argon.hash(payload.password);

        const { data, oldPhoto } = await this.prisma.$transaction(async (tx) => {
            const current = await this.branchAccess.lockMember(
                tx, user, () => this.getByStatus(tx, id, user, 'active'), payload.branch_id,
            );
            const newBranchId = payload.branch_id ?? current.branch_id;
            if (newBranchId !== current.branch_id && await this.hasActiveGroups(tx, id)) {
                throw new ConflictException('Student is in active groups: remove from them before changing the branch');
            }
            if (newBranchId !== current.branch_id) {
                // Arxivdagi guruhlardan ham chiqadi: aks holda eski filialga ko'rinib turadi va guruhni tiklab bo'lmaydi
                await tx.groupStudents.updateMany({ where: { student_id: id }, data: { status: 'inactive' } });
            }
            const data = await tx.students.update({
                where: { id },
                data: {
                    fullname: payload.fullname,
                    phone: payload.phone,
                    email: payload.email,
                    gender: payload.gender,
                    branch_id: newBranchId,
                    birthdate: payload.birthdate && new Date(payload.birthdate),
                    password,
                    photo,
                },
                select: studentSelect,
            });
            return { data, oldPhoto: current.photo };
        });
        if (photo) {
            await removePhoto(oldPhoto);
        }
        return { success: true, message: 'Student updated', data };
    }

    /** Talaba guruhlaridan ham chiqariladi va joyi bo'shaydi. */
    async remove(id: number, user: AuthUser) {
        const status = await this.prisma.$transaction(async (tx) => {
            const current = await this.branchAccess.lockMember(tx, user, () => this.getByStatus(tx, id, user));
            const status = removedStatus(current.status);
            await tx.groupStudents.updateMany({ where: { student_id: id }, data: { status: 'inactive' } });
            await tx.students.update({ where: { id }, data: { status } });
            return status;
        });
        return { success: true, message: removedMessage('Student', status) };
    }

    async restore(id: number, user: AuthUser) {
        await this.prisma.$transaction(async (tx) => {
            await this.branchAccess.lockMember(tx, user, () => this.getByStatus(tx, id, user, 'inactive'));
            await tx.students.update({ where: { id }, data: { status: 'active' } });
        });
        return { success: true, message: 'Student restored' };
    }

    private async getByStatus(tx: Prisma.TransactionClient, id: number, user: AuthUser, status?: VisibleStatus) {
        const student = await tx.students.findFirst({
            where: { id, ...(status ? { status } : NOT_DELETED), branch: this.branchAccess.branchWhere(user) },
        });
        if (!student) {
            throw new NotFoundException(notFoundMessage('Student', status));
        }
        return student;
    }

    private async hasActiveGroups(tx: Prisma.TransactionClient, id: number) {
        const count = await tx.groupStudents.count({
            where: { student_id: id, status: 'active', group: { status: 'active' } },
        });
        return count > 0;
    }
}
