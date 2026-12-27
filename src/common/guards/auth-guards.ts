import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../../core/database/prisma.service.js';
import type { AuthUser, TokenPayload } from '../auth/auth-user.js';

@Injectable()
export class AuthGuard implements CanActivate {
    constructor(
        private jwtService: JwtService,
        private prisma: PrismaService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest();
        const [scheme, token] = (req.headers.authorization ?? '').split(' ');

        if (scheme.toLowerCase() !== 'bearer' || !token) {
            throw new UnauthorizedException('Token is required');
        }

        let payload: TokenPayload;
        try {
            payload = await this.jwtService.verifyAsync<TokenPayload>(token);
        } catch (error: any) {
            throw new UnauthorizedException(
                error.name === 'TokenExpiredError' ? 'Token expired' : 'Invalid token',
            );
        }

        const user = await this.loadUser(payload);
        if (!user) {
            throw new UnauthorizedException('Account is not active');
        }

        req.user = user;
        return true;
    }

    /** Har so'rovda holat bazadan tekshiriladi: o'chirilgan hisob, filial yoki markaz darhol yopiladi. */
    private async loadUser({ id, type }: TokenPayload): Promise<AuthUser | null> {
        if (typeof id !== 'number') {
            return null;
        }

        if (type === 'creator') {
            const creator = await this.prisma.creators.findFirst({
                where: { id, status: 'active', center: { status: 'active' } },
                select: { role: true, center_id: true },
            });
            return creator && { id, type, role: creator.role, center_id: creator.center_id, branch_id: null };
        }

        if (type === 'staff') {
            const staff = await this.prisma.staff.findFirst({
                where: {
                    id,
                    status: 'active',
                    OR: [
                        { role: 'superadmin' },
                        { branch: { status: 'active', center: { status: 'active' } } },
                    ],
                },
                select: { role: true, branch_id: true, branch: { select: { center_id: true } } },
            });
            return staff && {
                id,
                type,
                role: staff.role,
                center_id: staff.branch?.center_id ?? null,
                branch_id: staff.branch_id,
            };
        }

        return null;
    }
}
