import { Injectable } from '@nestjs/common';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import argon from "argon2"

@Injectable()
export class CreatorsService {
    constructor(private prisma: PrismaService) { }

    async createCreator(payload: CreateCreatorDto, centerId: number) {
        const hashedPassword = await argon.hash(payload.password)
        await this.prisma.creators.create({
            data: {
                ...payload,
                fullname: payload.fullname,
                password: hashedPassword,
                phone: payload.phone,
                center_id: centerId
            }
        })
        return {
            success: true,
            message: 'This action adds a new creator'
        };
    }

    async findAll() {
        const creators = await this.prisma.creators.findMany({
            select: {
                id: true,
                fullname: true,
                phone: true,
                center:{
                    select:{
                        id:true,
                        name:true
                    }
                },
                created_at: true,
                update_at: true
            },
            orderBy: {
                created_at: "desc"
            }
        })
        return {
            success: true,
            data: creators
        }
    }


    async findOne(id: number) {
        return `This action returns a #${id} creator`;
    }

    async update(id: number, updateCreatorDto: UpdateCreatorDto) {
        return `This action updates a #${id} creator`;
    }

    async remove(id: number) {
        return `This action removes a #${id} creator`;
    }
}
