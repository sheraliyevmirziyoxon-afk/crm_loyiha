import { Controller, Get, Post, Body, Param, Delete, Req, UseGuards, Put, ParseIntPipe } from '@nestjs/common';
import { BranchesService } from './branches.service.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { Roles } from '../../generated/prisma/enums.js';
import { RolesGuard } from '../../common/decorators/roles.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import type { Request } from 'express';

type AuthRequest = Request & { data: any };

@ApiBearerAuth()
@Controller('branches')
export class BranchesController {
    constructor(private readonly branchesService: BranchesService) { }

    @ApiOperation({
        summary: `${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.creator)
    @Post()
    async create(
        @Req() req: AuthRequest,
        @Body() payload: CreateBranchDto
    ) {
        return this.branchesService.create(payload, req.data);
    }

    @ApiOperation({
        summary: `${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.creator)
    @Get()
    async getAllBranches(@Req() req: AuthRequest) {
        return this.branchesService.getAllBranches(req.data);
    }



    @ApiOperation({
        summary: `${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.creator)
    @Put(':centerId')
    async update(
        @Req() req: AuthRequest,
        @Param('centerId', ParseIntPipe) centerId: number,
        @Body() payload: UpdateBranchDto
    ) {
        return this.branchesService.update(centerId, payload, req.data);
    }


    @ApiOperation({
        summary: `${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.creator)
    @Delete(':centerId')
    async delete(
        @Req() req: AuthRequest,
        @Param('centerId', ParseIntPipe) centerId: number
    ) {
        return this.branchesService.delete(centerId, req.data);
    }


    //   @Get(':id')
    //   findOne(@Param('id') id: string) {
    //     return this.branchesService.findOne(+id);
    //   }


}