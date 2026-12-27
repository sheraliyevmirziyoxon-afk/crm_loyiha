import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { BranchListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateGroupDto } from './dto/create-group.dto.js';
import { AddStudentsDto, AddTeachersDto, UpdateGroupDto } from './dto/update-group.dto.js';
import { GroupsService } from './groups.service.js';

@Controller('groups')
export class GroupsController {
    constructor(private readonly groupsService: GroupsService) { }

    @Auth(Roles.admin, Roles.creator)
    @Post()
    create(@Body() payload: CreateGroupDto, @CurrentUser() user: AuthUser) {
        return this.groupsService.create(payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get()
    findAll(@Query() query: BranchListQueryDto, @CurrentUser() user: AuthUser) {
        return this.groupsService.findAll(query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':id')
    findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.groupsService.findOne(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Put(':id')
    update(
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateGroupDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.groupsService.update(id, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':id')
    remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.groupsService.remove(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Patch(':id/restore')
    restore(@Param('id', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.groupsService.restore(id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Post(':id/teachers')
    addTeachers(
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: AddTeachersDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.groupsService.addMembers(id, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':id/teachers/:teacherId')
    removeTeacher(
        @Param('id', ParseIntPipe) id: number,
        @Param('teacherId', ParseIntPipe) teacherId: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.groupsService.removeTeacher(id, teacherId, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Post(':id/students')
    addStudents(
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: AddStudentsDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.groupsService.addMembers(id, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':id/students/:studentId')
    removeStudent(
        @Param('id', ParseIntPipe) id: number,
        @Param('studentId', ParseIntPipe) studentId: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.groupsService.removeStudent(id, studentId, user);
    }
}
