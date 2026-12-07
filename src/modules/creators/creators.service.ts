import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import argon from "argon2"

@Injectable()
export class CreatorsService {
    constructor(private prisma: PrismaService) { }

    async createCreator(payload: CreateCreatorDto, centerId: number) {
        const exists = await this.prisma.creators.findUnique({
            where: { center_id: centerId },
        });
        if (exists) {
            throw new ConflictException('Creator already exists for this center');
        }
        const center = await this.prisma.centers.findUnique({
            where: { id: centerId },
        });
        if (!center) {
            throw new NotFoundException('Center not found');
        }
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
                center: {
                    select: {
                        id: true,
                        name: true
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



    async update(centerId: number, payload: UpdateCreatorDto) {

        const creator = await this.prisma.creators.findUnique({
            where:{
                center_id: centerId
            }
        });

        if (!creator) {
            throw new NotFoundException('Creator not found');
        }

        const center = await this.prisma.centers.findUnique({
            where: { id: centerId },
        }); 

        if (!center) {
            throw new NotFoundException('Center not found');
        }

        const hashPassword = payload.password ? await argon.hash(payload.password) : creator.password;

        await this.prisma.creators.update({
            where: {
                center_id: centerId
            },
            data: {
                ...payload,
                password: hashPassword,
            },
        });

        return {
            success: true,
            message: `This action updates a ${centerId} creator`
        }
    }


    async delete(centerId: number) {

        const existCreator = await this.prisma.creators.findUnique({
                    where: {
                        id: centerId
                    }
                })
        
                if (!existCreator) {
                    throw new NotFoundException("Creator not found")
                }
                await this.prisma.creators.update({
                    data: {
                        status: "inactive"
                    },
                    where: {
                        id: centerId
                    }
                })

        return {
            success:true,
            message:`Creator deleted`
        } 
    }

    async findOne(id: number) {
        return `This action returns a #${id} creator`;
    }
}
