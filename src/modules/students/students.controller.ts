import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UploadedFile } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { BranchListQueryDto } from '../../common/dto/list-query.dto.js';
import { PhotoUpload } from '../../common/upload/photo-upload.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateStudentDto } from './dto/create-student.dto.js';
import { UpdateStudentDto } from './dto/update-student.dto.js';
import { StudentsService } from './students.service.js';

@Controller('students')
export class StudentsController {
    constructor(private readonly studentsService: StudentsService) { }

    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Post()
    create(
        @Body() payload: CreateStudentDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.studentsService.create(payload, user, file?.filename);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get()
    findAll(@Query() query: BranchListQueryDto, @CurrentUser() user: AuthUser) {
        return this.studentsService.findAll(query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':id')
    findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.studentsService.findOne(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Put(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateStudentDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.studentsService.update(id, payload, user, file?.filename);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':id')
    remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.studentsService.remove(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Patch(':id/restore')
    restore(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.studentsService.restore(id, user);
    }
}
