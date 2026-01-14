import { Injectable, CanActivate, ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as jwt from 'jsonwebtoken';

/**
 * JwtAuthGuard - Protects routes and extracts user from JWT.
 * 
 * Usage: Apply to routes that require authentication.
 * The authenticated user will be available at: request.user
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
    private jwtSecret: string;

    constructor(private config: ConfigService) {
        this.jwtSecret = this.config.get<string>('JWT_SECRET') ?? 'hyperlocal-dev-secret';
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const request = context.switchToHttp().getRequest();
        const authHeader = request.headers['authorization'];

        if (!authHeader) {
            throw new UnauthorizedException('No authorization header');
        }

        const [type, token] = authHeader.split(' ');

        if (type !== 'Bearer' || !token) {
            throw new UnauthorizedException('Invalid authorization format');
        }

        try {
            const decoded = jwt.verify(token, this.jwtSecret) as { id: string; phone: string };
            request.user = decoded;
            return true;
        } catch (error) {
            throw new UnauthorizedException('Invalid or expired token');
        }
    }
}
