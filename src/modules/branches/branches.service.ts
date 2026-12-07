import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';

@Injectable()
export class BranchesService {
    constructor(private prisma: PrismaService) { }

    async create(payload: CreateBranchDto, user: { center_id: number }) {

        let existBranch = await this.prisma.branches.findFirst({
            where: {
                phone: payload.phone
            }
        })
        if (existBranch) {
            throw new ConflictException("Branch already exist with this phone")
        }

        await this.prisma.branches.create({
            data: {
                ...payload,
                center_id: user.center_id

            }
        })
        return {
            success: true,
            message: 'This action adds a new branch'
        }
    }

    async getAllBranches(user: { center_id: number }) {

        const branches = await this.prisma.branches.findMany({
            where: {
                center_id: user.center_id
            },

            select: {
                id: true,
                name: true,
                phone: true,
                adress: true,
                created_at: true
            }
        })
        return {
            success: true,
            data: branches
        }
    }



    async update(branchId: number, payload: UpdateBranchDto, user: { center_id: number }) {
        const existBranch = await this.prisma.branches.findFirst({
            where: {
                id: branchId,
                center_id: user.center_id
            }
        });

        if (!existBranch) {
            throw new NotFoundException("Branch not found");
        }

        if (payload.phone) {
            const phoneExist = await this.prisma.branches.findFirst({
                where: {
                    phone: payload.phone,
                    NOT: {
                        id: branchId
                    }
                }
            });

            if (phoneExist) {
                throw new ConflictException("Branch already exist with this phone");
            }
        }

        await this.prisma.branches.update({
            where: {
                id: branchId
            },
            data: {
                ...payload
            }
        });

        return {
            success: true,
            message: 'Updated branch'
        };
    }




    async delete(centerId: number, user: { center_id: number }) {

        const existBranch = await this.prisma.branches.findFirst({
            where: {
                id: centerId,
                center_id: user.center_id
            }
        });

        if (!existBranch) {
            throw new NotFoundException("Branch not found");
        }

        if (existBranch.status === 'inactive') {
            throw new ConflictException("Branch already inactive");
        }
        
        await this.prisma.branches.update({
            where: {
                id: centerId
            },
            data: {
                status: 'inactive'
            }
        });
        return {
            success: true,
            message: "branches deleted"
        };
    }



    findOne(id: number) {
        return `This action returns a #${id} branch`;
    }


}
