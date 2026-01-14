import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { PinoLogger, InjectPinoLogger } from 'nestjs-pino';
import * as jwt from 'jsonwebtoken';

@Injectable()
export class AuthService {
    private jwtSecret: string;

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
        @InjectPinoLogger(AuthService.name) private readonly logger: PinoLogger,
    ) {
        this.jwtSecret = this.config.get<string>('JWT_SECRET') ?? 'hyperlocal-dev-secret';
    }

    async requestOtp(phone: string) {
        console.log('🚨 OTP REQUEST RECEIVED FOR:', phone);
        this.logger.info({ action: 'REQUEST_OTP', phone: phone.slice(-4) }, 'OTP requested');
        // In local dev, we don't send real SMS. Use 1234.
        return { success: true, message: 'OTP sent' };
    }

    async verifyOtp(phone: string, otp: string) {
        this.logger.info({ action: 'VERIFY_OTP', phone: phone.slice(-4) }, 'OTP verification attempt');

        // Dev hack: only allow 1234
        if (otp !== '1234') {
            this.logger.warn({ action: 'VERIFY_OTP', phone: phone.slice(-4), result: 'INVALID_OTP' }, 'Invalid OTP');
            return { success: false, message: 'Invalid OTP' };
        }

        // Find or Create User
        let user = await this.prisma.user.findUnique({
            where: { phone }
        });

        let isNewUser = false;
        if (!user) {
            this.logger.info({ action: 'CREATE_USER', phone: phone.slice(-4) }, 'Creating new user');
            isNewUser = true;
            user = await this.prisma.user.create({
                data: {
                    phone,
                    role: 'BOTH',
                    kycTier: 'NONE',
                }
            });
        }

        // Generate JWT
        const payload = { id: user.id, phone: user.phone };
        const token = jwt.sign(payload, this.jwtSecret, { expiresIn: '7d' });

        this.logger.info({ action: 'VERIFY_OTP', userId: user.id, isNewUser, result: 'SUCCESS' }, 'User authenticated');

        return {
            success: true,
            token,
            user
        };
    }
}
