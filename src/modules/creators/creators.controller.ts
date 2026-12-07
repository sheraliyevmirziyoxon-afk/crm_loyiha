import { Controller, Get, Post, Body, Param, Delete, ParseIntPipe, UseGuards, Put } from '@nestjs/common';
import { CreatorsService } from './creators.service.js';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { Roles } from '../../generated/prisma/enums.js';

@ApiBearerAuth()
@Controller('creators')
export class CreatorsController {
    constructor(private readonly creatorsService: CreatorsService) { }

    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Post(":centerId")
    create(
        @Body() createCreatorDto: CreateCreatorDto,
        @Param("centerId", ParseIntPipe) centerId: number
    ) {
        return this.creatorsService.createCreator(createCreatorDto, centerId);
    }


    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Get()
    findAll() {
        return this.creatorsService.findAll();
    }

    
    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Put(':centerId')
    update(
        @Param('centerId', ParseIntPipe) centerId: number, 
        @Body() payload: UpdateCreatorDto
    ) {
        return this.creatorsService.update(centerId, payload);
    }


    @ApiOperation({
        summary: `${Roles.superadmin}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.superadmin)
    @Delete(':centerId')
    put(@Param('centerId', ParseIntPipe) centerId: number) {
        return this.creatorsService.delete(centerId);
    }
    


    // @Get(':id')
    // findOne(@Param('id') id: string) {
    //     return this.creatorsService.findOne(+id);
    // }
}
