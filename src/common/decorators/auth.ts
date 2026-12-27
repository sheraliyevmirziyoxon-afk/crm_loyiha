import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import type { Roles } from '../../generated/prisma/enums.js';
import { AuthGuard } from '../guards/auth-guards.js';
import { RoleGuard } from '../guards/role-guards.js';
import { RolesGuard } from './roles.js';

/** Token va rolni tekshiradi. Rol berilmasa, tizimga kirgan har kim o'ta oladi. */
export const Auth = (...roles: Roles[]) =>
    applyDecorators(
        ApiBearerAuth(),
        ApiOperation({ summary: roles.join(', ') || 'authenticated' }),
        RolesGuard(...roles),
        UseGuards(AuthGuard, RoleGuard),
    );
