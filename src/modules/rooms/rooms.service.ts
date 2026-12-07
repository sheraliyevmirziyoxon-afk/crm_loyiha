import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';

@Injectable()
export class RoomsService {
    constructor(private prisma: PrismaService) { }
    async create(payload: CreateRoomDto, branchId: number, user: { branch_id: number, center_id: number }) {

        if (user.branch_id && user.branch_id !== branchId) {
            throw new ForbiddenException("You are not authorized to create a room in this branch")
        } else {
            const branch = await this.prisma.branches.findFirst({
                where: {
                    id: branchId,
                    center_id: user.center_id
                }
            })
            if (!branch) {
                throw new ForbiddenException("You are not authorized to create a room in this branch")
            }
        }

        const existRoom = await this.prisma.rooms.findFirst({
            where: {
                branch_id: branchId,
                name: payload.name
            }
        })

        if (existRoom) {
            throw new ConflictException("Room already exist with this name")
        }

        await this.prisma.rooms.create({
            data: {
                ...payload,
                branch_id: branchId

            }
        })

        return {
            success: true,
            message: 'This action adds a new room'

        }
    }

    async findAll(branch_id: number, user: { branch_id: number, center_id: number }) {
        if (user.branch_id && user.branch_id !== branch_id) {
            throw new ForbiddenException("You are not authorized to view rooms in this branch")
        } else {
            const branch = await this.prisma.branches.findFirst({
                where: {
                    center_id: user.center_id,
                    id: branch_id
                }
            })

            if (!branch) {
                throw new ForbiddenException("You are not authorized to view rooms in this branch")
            }
        }

        const existBranch = await this.prisma.branches.findFirst({
            where: {
                id: branch_id
            }
        })
        if (!existBranch) {
            throw new NotFoundException("Branch not found")
        }

        const rooms = await this.prisma.rooms.findMany({
            where: {
                branch_id: user.branch_id
            },
            select: {
                id: true,
                name: true,
                capacity: true,
                branch: {
                    select: {
                        id: true,
                        name: true
                    }
                },
                created_at: true
            }
        })
        return {
            success: true,
            message: "This action returns all rooms",
            data: rooms
        }
    }

    findOne(id: number) {
        return `This action returns a #${id} room`;
    }

    update(id: number, updateRoomDto: UpdateRoomDto) {
        return `This action updates a #${id} room`;
    }

    remove(id: number) {
        return `This action removes a #${id} room`;
    }
}
