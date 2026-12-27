import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Put, Query, UploadedFile } from '@nestjs/common';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { Auth } from '../../common/decorators/auth.js';
import { CurrentUser } from '../../common/decorators/current-user.js';
import { ListQueryDto } from '../../common/dto/list-query.dto.js';
import { PhotoUpload } from '../../common/upload/photo-upload.js';
import { Roles } from '../../generated/prisma/enums.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { StaffService } from './staff.service.js';

@Controller('staff')
export class StaffController {
    constructor(private readonly staffService: StaffService) { }

    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Post()
    create(
        @Body() payload: CreateStaffDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.staffService.create(payload, user, file?.filename);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId')
    findAll(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Query() query: ListQueryDto,
        @CurrentUser() user: AuthUser,
    ) {
        return this.staffService.findAll(branchId, query, user);
    }

    @Auth(Roles.admin, Roles.creator)
    @Get(':branchId/:id')
    findOne(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.staffService.findOne(branchId, id, user);
    }

    /** Admin faqat o'z ma'lumotini o'zgartira oladi. */
    @Auth(Roles.admin, Roles.creator)
    @PhotoUpload()
    @Put(':branchId/:id')
    update(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @Body() payload: UpdateStaffDto,
        @CurrentUser() user: AuthUser,
        @UploadedFile() file?: Express.Multer.File,
    ) {
        return this.staffService.update(branchId, id, payload, user, file?.filename);
    }

    @Auth(Roles.creator)
    @Delete(':branchId/:id')
    remove(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.staffService.setStatus(branchId, id, user, 'inactive');
    }

    @Auth(Roles.creator)
    @Patch(':branchId/:id/restore')
    restore(
        @Param('branchId', ParseIntPipe) branchId: number,
        @Param('id', ParseIntPipe) id: number,
        @CurrentUser() user: AuthUser,
    ) {
        return this.staffService.setStatus(branchId, id, user, 'active');
    }
}
