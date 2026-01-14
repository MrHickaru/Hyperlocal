import { Controller, Post, Get, Body, Param, UseGuards } from '@nestjs/common';
import { KycService } from './kyc.service';
import { IsString, IsEnum, IsNotEmpty } from 'class-validator';

class SubmitKycDto {
    @IsString()
    @IsNotEmpty()
    userId: string; // In production, extract from JWT

    @IsEnum(['AADHAAR', 'PAN'])
    documentType: 'AADHAAR' | 'PAN';

    @IsString()
    @IsNotEmpty()
    documentNumber: string;
}

@Controller('kyc')
export class KycController {
    constructor(private readonly kycService: KycService) { }

    @Post('submit')
    async submitKyc(@Body() dto: SubmitKycDto) {
        return this.kycService.submitKyc(dto.userId, {
            documentType: dto.documentType,
            documentNumber: dto.documentNumber,
        });
    }

    @Get('status/:userId')
    async getStatus(@Param('userId') userId: string) {
        return this.kycService.getStatus(userId);
    }
}
