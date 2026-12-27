import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { BranchesService } from './branches.service.js';
import { CreateBranchDto } from './dto/create-branch.dto.js';
import { UpdateBranchDto } from './dto/update-branch.dto.js';

@Controller('branches')
export class BranchesController {
    constructor(private readonly branchesService: BranchesService) { }

    @Auth(Roles.creator)
    @Get()
    findAll(@Query() query: ListQueryDto, @CurrentUser() user: AuthUser) {
        return this.branchesService.findAll(query, user);
    }

    @Auth(Roles.creator)
    @Get(':branchId')
    findOne(@Param('branchId', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.branchesService.findOne(id, user);
    }

    @Auth(Roles.creator)
    @Post()
    create(@Body() payload: CreateBranchDto, @CurrentUser() user: AuthUser) {
        return this.branchesService.create(payload, user);
    }

    @Auth(Roles.creator)
    @Put(':branchId')
    update(
        @Param('branchId', ParseIntPipe) id: number,
        @Body() payload: UpdateBranchDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.branchesService.update(id, payload, user);
    }

    @Auth(Roles.creator)
    @Delete(':branchId')
    remove(@Param('branchId', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.branchesService.remove(id, user);
    }

    @Auth(Roles.creator)
    @Patch(':branchId/restore')
    restore(@Param('branchId', ParseIntPipe) id: number, @CurrentUser() user: AuthUser) {
        return this.branchesService.restore(id, user);
    }
}
