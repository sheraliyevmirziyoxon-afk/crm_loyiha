import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards } from '@nestjs/common';
import { CoursesService } from './courses.service.js';
import { CreateCourseDto } from './dto/create-course.dto.js';
import { UpdateCourseDto } from './dto/update-course.dto.js';
import { ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { Roles } from '../../generated/prisma/enums.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
type AuthRequest = Request & { data: any };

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
    @Get()
    async findAll() {
        return this.coursesService.findAll();
    }

    // @Get(':id')
    // async findOne(@Param('id') id: string) {
    //     return this.coursesService.findOne(+id);
    // }

    // @Patch(':id')
    // update(@Param('id') id: string, @Body() updateCourseDto: UpdateCourseDto) {
    //     return this.coursesService.update(+id, updateCourseDto);
    // }

    // @Delete(':id')
    // remove(@Param('id') id: string) {
    //     return this.coursesService.remove(+id);
    // }
}
