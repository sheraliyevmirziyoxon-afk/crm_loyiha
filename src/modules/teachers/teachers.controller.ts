import { Controller, Get, Post, Body, Patch, Param, Delete, Req, UseGuards, UseInterceptors, UnsupportedMediaTypeException, UploadedFile } from '@nestjs/common';
import { TeachersService } from './teachers.service.js';
import { CreateTeacherDto } from './dto/create-teacher.dto.js';
import { UpdateTeacherDto } from './dto/update-teacher.dto.js';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import { Roles } from '../../generated/prisma/enums.js';
import { RolesGuard } from '../../common/decorators/roles.js';
import { AuthGuard } from '../../common/guards/auth-guards.js';
import { RoleGuard } from '../../common/guards/role-guards.js';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import { extname, join } from 'path';

type AuthRequest = Request & { data: any };


@ApiBearerAuth()
@Controller('teachers')
export class TeachersController {
    constructor(private readonly teachersService: TeachersService) { }

    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Post()
    @UseInterceptors(FileInterceptor("photo", {
        storage: diskStorage({
            destination: join(process.cwd(), "src", "uploads"),
            filename: (req, file, cb) => {
                const fileName = Date.now() + extname(file.originalname)
                cb(null, fileName)
            }
        }),
        fileFilter: (req, file, cb) => {
            const allowFileTypes = ["jpeg", "jpg", "pnj", "svg", "wepb"]
            if (!allowFileTypes.includes(extname(file.originalname))) {
                cb(new UnsupportedMediaTypeException(), false)
            }

            cb(null, true)
        }
    }))
    @ApiOperation({
        summary: `${Roles.admin} ${Roles.creator}`
    })
    @ApiConsumes('multipart/form-data')
    @ApiBody({
        schema: {
            type: 'object',
            properties: {
                fullname: { type: 'string' },
                phone: { type: 'string' },
                birthdate: { type: 'string', format: 'date' },
                email: { type: 'string', format: 'email' },
                password: { type: 'string' },
                groupIds: {type:'array'},
                branch_id: { type: 'number' },
                photo: { type: 'string', format: 'binary' }
            }

        }
    })
    create(
        @Body() payload: CreateTeacherDto,
        @Req() req: AuthRequest,
        @UploadedFile() file?: Express.Multer.File
    ) {

        return this.teachersService.create(payload, req.data, file?.filename);
    }

    @UseGuards(AuthGuard, RoleGuard)
    @RolesGuard(Roles.admin, Roles.creator)
    @Get()
    findAll() {
        return this.teachersService.findAll();
    }

    @Get(':id')
    findOne(@Param('id') id: string) {
        return this.teachersService.findOne(+id);
    }

  
}
