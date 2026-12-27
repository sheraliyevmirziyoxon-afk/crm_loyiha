import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Roles } from '../../generated/prisma/enums.js';

@Injectable()
export class RoleGuard implements CanActivate {
    constructor(private reflector: Reflector) { }

    canActivate(context: ExecutionContext): boolean {
        const roles = this.reflector.get<Roles[]>('roles', context.getHandler());
        if (!roles?.length) {
            return true;
        }

        const { user } = context.switchToHttp().getRequest();
        if (!roles.includes(user.role)) {
            throw new ForbiddenException('You do not have permission for this action');
        }
        return true;
    }
}
