import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import argon from "argon2"


@Injectable()
export class StaffService {
    constructor(private prisma: PrismaService) { }

//    private async checkBranch(user: { branch_id: number; center_id: number }, branchIds: number[]) {
//     let existCenter: { center_id: number | null } | null = null;

//     if (user.branch_id) {
//         existCenter = await this.prisma.branches.findFirst({
//             where: {
//                 id: user.branch_id,
//             },
//             select: {
//                 center_id: true,
//             },
//         });

//         const allBranches = await this.prisma.branches.findMany({
//             where: {
//                 center_id: existCenter?.center_id ?? undefined,
//             },
//             select: {
//                 id: true,
//             },
//         });

//         for (let branchId of branchIds) {
//             if (!allBranches.some((b) => b.id === branchId)) {
//                 throw new BadRequestException(`You can't add course to this branchId=${branchId}`);
//             } else {
//                 const allBranches = await this.prisma.branches.findMany({
//                     where: {
//                         center_id: user.center_id,
//                     },
//                     select: {
//                         id: true,
//                     },
//                 });

//                 for (let branchId of branchIds) {
//                     if (!allBranches.some((b) => b.id === branchId)) {
//                         throw new BadRequestException(`You can't add course to this branchId=${branchId}`);
//                     }
//                 }
//             }
//         }
//     }
// }
  
    async create(payload: CreateStaffDto, user: { center_id: number, branch_id: number }) {

        // await this.checkBranch(user, payload.branch_id)

        const existStaff = await this.prisma.staff.findFirst({
            where: {
                phone: payload.phone,
                branch_id: payload.branch_id
            }
        })

        if (existStaff) {
            throw new ConflictException("Staff already exist in this branch")
        }

        const hashPassword = await argon.hash(payload.password)
        await this.prisma.staff.create({
            data: {
                ...payload,
                password: hashPassword,
            }
        })
        return {
            success: true,
            message: 'This action adds a new staff'
        }
    }

    async findAll(branchId: number, user: { branch_id: number, center_id: number }) {

        // await this.checkBranch(user, branchId)

        const staffs = await this.prisma.staff.findMany({
            where: {
                branch_id: branchId
            },
            select: {
                id: true,
                fullname: true,
                role: true,
                photo: true,
                phone: true,
                email: true,
                birthdate: true,
                branch_id: true,
                created_at: true
            }
        })
        return {
            success: true,
            message: `This action returns all staff`,
            data: staffs
        }
    }

    findOne(id: number) {
        return `This action returns a #${id} staff`;
    }

    update(id: number, updateStaffDto: UpdateStaffDto) {
        return `This action updates a #${id} staff`;
    }

    remove(id: number) {
        return `This action removes a #${id} staff`;
    }
}
