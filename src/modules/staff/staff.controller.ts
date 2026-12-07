import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ParseIntPipe } from '@nestjs/common';
import { StaffService } from './staff.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { Roles } from '../../generated/prisma/enums.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
type AuthRequest = Request & { data: any };
@ApiBearerAuth()
@Controller('staff')
export class StaffController {
    constructor(private readonly staffService: StaffService) { }

    @ApiOperation({
        summary: `${Roles.admin}, ${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Post()
    async create(
        @Req() req: AuthRequest,
        @Body() payload: CreateStaffDto
    ) {
        return this.staffService.create(payload, req.data);
    }

    @ApiOperation({
        summary: `${Roles.creator}`
    })
    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.creator)
    @Get(":branchId")
    async findAll(
        @Param("branchId", ParseIntPipe) branchId: number,
        @Req() req: AuthRequest
    ) {
        return this.staffService.findAll(branchId, req.data);
    }

    //   @Get(':id')
    //   findOne(@Param('id') id: string) {
    //     return this.staffService.findOne(+id);
    //   }

    //   @Patch(':id')
    //   update(@Param('id') id: string, @Body() updateStaffDto: UpdateStaffDto) {
    //     return this.staffService.update(+id, updateStaffDto);
    //   }

    //   @Delete(':id')
    //   remove(@Param('id') id: string) {
    //     return this.staffService.remove(+id);
    //   }
}
