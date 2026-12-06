import { Controller, Get, Post, Body, Patch, Param, Delete, ParseIntPipe } from '@nestjs/common';
import { CreatorsService } from './creators.service.js';
import { CreateCreatorDto } from './dto/create-creator.dto.js';
import { UpdateCreatorDto } from './dto/update-creator.dto.js';

@Controller('creators')
export class CreatorsController {
    constructor(private readonly creatorsService: CreatorsService) { }

    @Post(":centerId")
    create(
        @Body() createCreatorDto: CreateCreatorDto,
        @Param("centerId", ParseIntPipe) centerId: number
    ) {
        return this.creatorsService.createCreator(createCreatorDto, centerId);
    }

    @Get()
    findAll() {
        return this.creatorsService.findAll();
    }

    // @Get(':id')
    // findOne(@Param('id') id: string) {
    //     return this.creatorsService.findOne(+id);
    // }

    // @Patch(':id')
    // update(@Param('id') id: string, @Body() updateCreatorDto: UpdateCreatorDto) {
    //     return this.creatorsService.update(+id, updateCreatorDto);
    // }

    // @Delete(':id')
    // put(@Param('id') id: string) {
    //     return this.creatorsService.remove(+id);
    // }
}
