import { Injectable } from '@nestjs/common';
import { CreateTeacherDto } from './dto/create-teacher.dto.js';
import { UpdateTeacherDto } from './dto/update-teacher.dto.js';
import { PrismaService } from '../../core/database/prisma.service.js';
import   argon  from "argon2";

@Injectable()
export class TeachersService {

    constructor(private prisma: PrismaService) { }

    async create(payload: CreateTeacherDto, user: any, filename?:string,) {

        const hashPasword = await argon.hash(payload.password)

        await this.prisma.teachers.create({
            data:{
                fullname:payload.fullname,
                phone:payload.phone,
                password:hashPasword,
                email:payload.email,
                birthdata:payload.birthdate,
                gender:payload.gender,
                photo:filename,
                teachersGroup:{
                    create:payload.groupIds?.map((groupId)=>({        
                            group_id:groupId
                        }))
                    },
                    branch_id:payload.branch_id,
                    created_by:user.id

            }
        })
        return ;
    }

    findAll() {
        return `This action returns all teachers`;
    }

    findOne(id: number) {
        return `This action returns a #${id} teacher`;
    }

    update(id: number, updateTeacherDto: UpdateTeacherDto) {
        return `This action updates a #${id} teacher`;
    }

    remove(id: number) {
        return `This action removes a #${id} teacher`;
    }
}
