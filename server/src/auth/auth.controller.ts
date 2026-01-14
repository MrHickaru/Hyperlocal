import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { AuthService } from './auth.service';
import { IsString, IsNotEmpty, Length } from 'class-validator';

class RequestOtpDto {
    @IsString()
    @IsNotEmpty()
    phone: string;
}

class VerifyOtpDto {
    @IsString()
    @IsNotEmpty()
    phone: string;

    @IsString()
    @Length(4, 6)
    otp: string;
}

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

    @Post('request-otp')
    @HttpCode(HttpStatus.OK)
    async requestOtp(@Body() dto: RequestOtpDto) {
        return this.authService.requestOtp(dto.phone);
    }

    @Post('verify-otp')
    @HttpCode(HttpStatus.OK)
    async verifyOtp(@Body() dto: VerifyOtpDto) {
        const result = await this.authService.verifyOtp(dto.phone, dto.otp);
        if (!result.success) {
            return { success: false, message: 'Invalid OTP' };
        }
        return result;
    }
}
