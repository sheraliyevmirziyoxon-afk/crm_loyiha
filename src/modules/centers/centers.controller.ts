import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Auth } from '../../common/decorators/auth.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CentersService } from './centers.service.js';
import { CreateCenterDto } from './dto/create.dto.js';
import { UpdateCenterDto } from './dto/update.dto.js';

@Controller('centers')
export class CentersController {
    constructor(private readonly centersService: CentersService) { }

    @Auth(Roles.superadmin)
    @Get()
    findAll(@Query() query: ListQueryDto) {
        return this.centersService.findAll(query);
    }

    @Auth(Roles.superadmin)
    @Get(':centerId')
    findOne(@Param('centerId', ParseIntPipe) id: number) {
        return this.centersService.findOne(id);
    }

    @Auth(Roles.superadmin)
    @Post()
    create(@Body() payload: CreateCenterDto) {
        return this.centersService.create(payload);
    }

    @Auth(Roles.superadmin)
    @Put(':centerId')
    update(@Param('centerId', ParseIntPipe) id: number, @Body() payload: UpdateCenterDto) {
        return this.centersService.update(id, payload);
    }

    @Auth(Roles.superadmin)
    @Delete(':centerId')
    remove(@Param('centerId', ParseIntPipe) id: number) {
        return this.centersService.setStatus(id, 'inactive');
    }

    @Auth(Roles.superadmin)
    @Patch(':centerId/restore')
    restore(@Param('centerId', ParseIntPipe) id: number) {
        return this.centersService.setStatus(id, 'active');
    }
}
