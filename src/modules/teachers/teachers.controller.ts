import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UploadedFile } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { BranchListQueryDto } from '../../common/dto/list-query.dto.js';
import { PhotoUpload } from '../../common/upload/photo-upload.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateTeacherDto } from './dto/create-teacher.dto.js';
import { UpdateTeacherDto } from './dto/update-teacher.dto.js';
import { TeachersService } from './teachers.service.js';

@Controller('teachers')
export class TeachersController {
    constructor(private readonly teachersService: TeachersService) { }

    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Post()
    create(
        @Body() payload: CreateTeacherDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.teachersService.create(payload, user, file?.filename);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get()
    findAll(@Query() query: BranchListQueryDto, @CurrentUser() user: AuthUser) {
        return this.teachersService.findAll(query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':id')
    findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.teachersService.findOne(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Put(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateTeacherDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.teachersService.update(id, payload, user, file?.filename);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':id')
    remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.teachersService.remove(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Patch(':id/restore')
    restore(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.teachersService.restore(id, user);
    }
}
