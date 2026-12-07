import { Controller, Get, Req, Post, Body, Patch, Param, Delete, UseGuards, ParseIntPipe } from '@nestjs/common';
import { RoomsService } from './rooms.service.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { Roles } from '../../generated/prisma/enums.js';
import type { Request } from 'express';

type AuthRequest = Request & { data: any };

@ApiBearerAuth()
@Controller('rooms')
export class RoomsController {
    constructor(private readonly roomsService: RoomsService) { }

    @ApiOperation({
        summary: `${Roles.admin}, ${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Post(":branchId")
    create(
        @Req() req: AuthRequest,
        @Param("branchId", ParseIntPipe) branchId: number,
        @Body() payload: CreateRoomDto
    ) {
        return this.roomsService.create(payload, branchId, req.data);
    }

    @ApiOperation({
        summary: `${Roles.admin}, ${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Get(":branchId")
    findAll(@Req() req: AuthRequest,
        @Param("branchId", ParseIntPipe) branchId: number,
    ) {
        return this.roomsService.findAll(branchId, req.data);
    }

    //   @Get(':id')
    //   findOne(@Param('id') id: string) {
    //     return this.roomsService.findOne(+id);
    //   }

    //   @Patch(':id')
    //   update(@Param('id') id: string, @Body() updateRoomDto: UpdateRoomDto) {
    //     return this.roomsService.update(+id, updateRoomDto);
    //   }

    //   @Delete(':id')
    //   remove(@Param('id') id: string) {
    //     return this.roomsService.remove(+id);
    //   }
}
