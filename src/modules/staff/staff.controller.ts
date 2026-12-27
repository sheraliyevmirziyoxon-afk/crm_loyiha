import { Controller, Get, Post, Body, Patch, Param, Delete, UseGuards, Req, ParseIntPipe, UseInterceptors, UploadedFile, UnsupportedMediaTypeException } from '@nestjs/common';
import { StaffService } from './staff.service.js';
import { CreateStaffDto } from './dto/create-staff.dto.js';
import { UpdateStaffDto } from './dto/update-staff.dto.js';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import { RolesGuard } from '../../common/decorators/roles.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { Roles } from '../../generated/prisma/enums.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';

type AuthRequest = Request & { data: any };


@ApiBearerAuth()
@Controller('staff')
export class StaffController {
    constructor(private readonly staffService: StaffService) { }

    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @ApiOperation({
        summary:`${Roles.admin} ${Roles.creator}`
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                fullname: { type: 'string' },
                role: { type: 'string', enum: Object.values(Roles) },
                phone: { type: 'string' },
                birthdate: { type: 'string', format: 'date' },
                email: { type: 'string', format: 'email' },
                password: { type: 'string' },
                branch_id: { type: 'number' },
                photo: { type: 'string', format: 'binary' }
            }

        }
    })

    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Post()
    @UseInterceptors(FileInterceptor("photo",{
        storage:diskStorage({
            destination:join(process.cwd(),"src","uploads"),
            filename:(req,file,cb) => {
                const fileName = Date.now() + extname(file.originalname)
                cb(null,fileName)
            }
        }),
        fileFilter:(req, file, cb) => {
            const allowFileTypes = ["jpeg", "jpg", "pnj", "svg", "wepb"]
            if(!allowFileTypes.includes(extname(file.originalname))){
                cb(new UnsupportedMediaTypeException(), false)
            }

            cb(null, true)
        }
    }))

    @ApiOperation({
        summary:`${Roles.admin} ${Roles.creator}`
    })
    async create(
        @UploadedFile() file: Express.Multer.File,
        @Req() req: AuthRequest,
        @Body() payload: CreateStaffDto
    ) {
        return this.staffService.create(payload, file.filename , req.data);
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

  
}
