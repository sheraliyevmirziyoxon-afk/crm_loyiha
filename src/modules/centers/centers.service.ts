import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service.js';
import argon from "argon2";
import { CreateCenterDto } from './dto/create.dto.js';
import { updateCenterDto } from './dto/update.dto.js';


@Injectable()
export class CentersService {
    constructor(private prisma: PrismaService) {}

    async getAllCenters() {
        const centers = await this.prisma.centers.findMany({
            where: {
                status: "active"
            },
            select: {
                id: true,
                name: true,
                created_at: true
            }
        })

        return {
            success: true,
            data: centers
        }
    }

    async createCenter(payload: CreateCenterDto) {
        await this.prisma.centers.create({
            data: {
                ...payload,
            }
        })

        return {
            success: true,
            message: "center created!"
        }

    }

    async updateCenter(payload: updateCenterDto, id: number) {
        const existCenter = await this.prisma.centers.findUnique({
            where: { id }
        })

        if (!existCenter) {
            throw new NotFoundException("Center not found")
        }

        await this.prisma.centers.update({
            data: payload,
            where: {
                id
            }
        })

        return {
            succcess: true,
            message: "Center Updated!"
        }
    }

    async deleteCenter(id: number) {

        const existCenter = await this.prisma.centers.findUnique({
            where: { id }
        })

        if (!existCenter) {
            throw new NotFoundException("Center not found")
        }
        await this.prisma.centers.update({
            data: {
                status: "inactive"
            },
            where: {
                id: id
            }
        })

        return {
            success: true,
            message: "Center deleted!"
        }
    }
}
