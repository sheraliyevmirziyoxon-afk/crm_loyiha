import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { CoursesService } from './courses.service.js';

@Controller('courses')
export class CoursesController {
    constructor(private readonly coursesService: CoursesService) { }

    @Auth(Roles.admin, Roles.creator)
    @Post()
    create(
        @Body() payload: CreateCourseDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.create(payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId')
    findAll(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Query() query: ListQueryDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.findAll(branchId, query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId/:id')
    findOne(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.findOne(branchId, id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Put(':branchId/:id')
    update(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateCourseDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.update(branchId, id, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':branchId/:id')
    remove(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.remove(branchId, id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Patch(':branchId/:id/restore')
    restore(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.coursesService.restore(branchId, id, user);
    }
}
