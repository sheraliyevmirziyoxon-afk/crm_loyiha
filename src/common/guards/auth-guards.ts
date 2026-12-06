import { BadRequestException, CanActivate, ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
@Injectable()
export class AuthGuard implements CanActivate {
    constructor(private jwtService: JwtService) { }
    async canActivate(context: ExecutionContext): Promise<boolean> {

        const req = context.switchToHttp().getRequest();

        let token = req.headers.authorization
        if (!token) {
            throw new UnauthorizedException()
        }

        token = req.headers.authorization.split(" ")[1];
        try {

            let data = this.jwtService.verify(token, { secret: process.env.SECRETKEY })

            req.data = data

            return true;
        } catch (error: any) {

            if (error.name == "TokenExpiredError") {
                throw new BadRequestException("Token expired")
            }
            throw new UnauthorizedException(error.message)
        }
    }
}