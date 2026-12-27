import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards, ParseIntPipe, Put } from '@nestjs/common';
import { CoursesService } from './courses.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { Roles } from '../../generated/prisma/enums.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
type AuthRequest = Request & { data: any };

@ApiBearerAuth()
@Controller('courses')
export class CoursesController {
    constructor(private readonly coursesService: CoursesService) { }


    @ApiOperation({
        summary: `${Roles.admin}, ${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Post()
    async create(
        @Req() req: AuthRequest,
        @Body() payload: CreateCourseDto
    ) {
        return this.coursesService.create(payload, req.data);
    }



    @ApiOperation({
        summary: `${Roles.admin}, ${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Get(":branchId")
    async findAll(
        @Req() req: AuthRequest,
        @Param('branchId', ParseIntPipe) branchId: number
    ) {
        return this.coursesService.findAll(req.data, branchId);
    }


    // @Put(':id')
    // update(
    //     @Req() req: AuthRequest,
    //     @Param('id', ParseIntPipe) id: number,
    //     @Body() payload: UpdateCourseDto
    // ) {
    //     return this.coursesService.update(id, payload, req.data);
    // }



    // @Delete(':id')
    // remove(
    //     @Req() req: AuthRequest,
    //     @Param('id', ParseIntPipe) id: number,
    //     @Body('branchIds') branchIds: number[]
    // ) {
    //     return this.coursesService.remove(id, branchIds, req.data);
    // }


}
