import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, UseGuards } from '@nestjs/common';
import { CentersService } from './centers.service.js';
import { CreateCenterDto } from './dto/create.dto.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { Roles } from '../../generated/prisma/enums.js';
import { RolesGuard } from '../../common/decorators/roles.js';
import { updateCenterDto } from './dto/update.dto.js';

@Controller('centers')
@ApiBearerAuth()
export class CentersController {
    constructor(private readonly centerServise: CentersService) { }

    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Get()
    async getAllCenters() {
        return this.centerServise.getAllCenters()
    }

    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Post()
    async createCenter(@Body() payload: CreateCenterDto) {
        return this.centerServise.createCenter(payload)
    }

    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Put(":centerId")
    async updateCenter(
        @Param("centerId", ParseIntPipe) id : number,
        @Body() payload : updateCenterDto
    ){
        return this.centerServise.updateCenter(payload, id)
    }

    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Delete(":centerId")
    async deleteCenter(@Param("centerId", ParseIntPipe) id : number){
        return this.centerServise.deleteCenter(id)
    }

}
