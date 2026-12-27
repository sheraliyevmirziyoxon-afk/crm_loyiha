import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { Auth } from '../../common/decorators/auth.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreatorsService } from './creators.service.js';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';

/** Har bir markazda bitta creator bor, shu sabab hamma route markaz id'si bilan ishlaydi. */
@Controller('creators')
export class CreatorsController {
    constructor(private readonly creatorsService: CreatorsService) { }

    @Auth(Roles.superadmin)
    @Get()
    findAll(@Query() query: ListQueryDto) {
        return this.creatorsService.findAll(query);
    }

    @Auth(Roles.superadmin)
    @Get(':centerId')
    findOne(@Param('centerId', ParseIntPipe) centerId: number) {
        return this.creatorsService.findOne(centerId);
    }

    @Auth(Roles.superadmin)
    @Post(':centerId')
    create(@Param('centerId', ParseIntPipe) centerId: number, @Body() payload: CreateCreatorDto) {
        return this.creatorsService.create(centerId, payload);
    }

    @Auth(Roles.superadmin)
    @Put(':centerId')
    update(@Param('centerId', ParseIntPipe) centerId: number, @Body() payload: UpdateCreatorDto) {
        return this.creatorsService.update(centerId, payload);
    }

    @Auth(Roles.superadmin)
    @Delete(':centerId')
    remove(@Param('centerId', ParseIntPipe) centerId: number) {
        return this.creatorsService.setStatus(centerId, 'inactive');
    }

    @Auth(Roles.superadmin)
    @Patch(':centerId/restore')
    restore(@Param('centerId', ParseIntPipe) centerId: number) {
        return this.creatorsService.setStatus(centerId, 'active');
    }
}
