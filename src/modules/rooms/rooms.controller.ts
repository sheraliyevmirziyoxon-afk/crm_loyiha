import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { RoomsService } from './rooms.service.js';

@Controller('rooms')
export class RoomsController {
    constructor(private readonly roomsService: RoomsService) { }

    @Auth(Roles.admin, Roles.creator)
    @Post(':branchId')
    create(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Body() payload: CreateRoomDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.create(branchId, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId')
    findAll(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Query() query: ListQueryDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.findAll(branchId, query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId/:id')
    findOne(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.findOne(branchId, id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Put(':branchId/:id')
    update(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateRoomDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.update(branchId, id, payload, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Delete(':branchId/:id')
    remove(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.remove(branchId, id, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Patch(':branchId/:id/restore')
    restore(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.roomsService.restore(branchId, id, user);
    }
}
