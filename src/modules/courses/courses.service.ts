import { ForbiddenException, Injectable } from '@nestjs/common';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';

@Injectable()
export class CoursesService {
    constructor(private prisma: PrismaService) { }

    private async checkBranch(user: { branch_id: number, center_id: number }, branchId: number[]) {
        if(user.branch_id){
            const existBranch = await this.prisma.branches.findFirst({
                where:{
                    id:user.branch_id
                },
                select:{
                    center_id:true
                }
            })

            const allBranches = await this.prisma.branches.findMany({
                where:{
                    center_id:existBranch?.center_id
                },
                select:{
                    id:true
                }
            })

            console.log(allBranches)
        }
    }

    async create(payload: CreateCourseDto, user: { center_id : number, branch_id: number}) {
        await this.checkBranch(user, payload.branchIds)

        // await this.prisma.courses.create({
        //     data: {
        //         ...payload,
        //         branch_id: user.branch_id
        //     }
        // })
        return 'This action adds a new course';
    }

    findAll() {
        return `This action returns all courses`;
    }

    findOne(id: number) {
        return `This action returns a #${id} course`;
    }

    update(id: number, updateCourseDto: UpdateCourseDto) {
        return `This action updates a #${id} course`;
    }

    remove(id: number) {
        return `This action removes a #${id} course`;
    }
}
