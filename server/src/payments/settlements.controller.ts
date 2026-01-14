import {
    Controller,
    Post,
    Get,
    Body,
    UseGuards,
    Req,
    BadRequestException,
} from '@nestjs/common';
import { SettlementsService } from './settlements.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

/**
 * SettlementsController - Worker Bank Account Management
 * 
 * Endpoints for workers to:
 * 1. Link their bank account for payouts
 * 2. Check their account status
 */
@Controller('settlements')
export class SettlementsController {
    constructor(private readonly settlementsService: SettlementsService) { }

    /**
     * Link a bank account for receiving payouts
     */
    @Post('link-account')
    @UseGuards(JwtAuthGuard)
    async linkBankAccount(
        @Body() body: {
            accountHolderName: string;
            ifscCode: string;
            accountNumber: string;
            confirmAccountNumber: string;
        },
        @Req() req: any,
    ) {
        const userId = req.user?.id;

        if (!userId) {
            throw new BadRequestException('User not authenticated');
        }

        // Validate input
        if (!body.accountHolderName || body.accountHolderName.trim().length < 3) {
            throw new BadRequestException('Account holder name must be at least 3 characters');
        }

        const ifsc = body.ifscCode?.toUpperCase().trim();
        if (!ifsc || !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
            throw new BadRequestException('Invalid IFSC code format (e.g., SBIN0001234)');
        }

        const accNum = body.accountNumber?.trim();
        if (!accNum || accNum.length < 9 || accNum.length > 18) {
            throw new BadRequestException('Account number must be 9-18 digits');
        }

        if (accNum !== body.confirmAccountNumber?.trim()) {
            throw new BadRequestException('Account numbers do not match');
        }

        try {
            const result = await this.settlementsService.createLinkedAccount(userId, {
                accountHolderName: body.accountHolderName.trim(),
                ifscCode: ifsc,
                accountNumber: accNum,
            });

            return {
                success: true,
                message: 'Bank account linked successfully',
                accountId: result.accountId,
            };
        } catch (error: any) {
            console.error('❌ LINK-ACCOUNT ERROR:', error);
            throw error;
        }
    }

    /**
     * Link a UPI ID (Paytm/GPay/etc.) for receiving payouts
     */
    @Post('link-upi')
    @UseGuards(JwtAuthGuard)
    async linkUpi(
        @Body() body: {
            accountHolderName: string;
            vpa: string;
        },
        @Req() req: any,
    ) {
        console.log('📥 LINK-UPI ENDPOINT HIT:', { body, user: req.user });
        const userId = req.user?.id;

        if (!userId) {
            throw new BadRequestException('User not authenticated');
        }

        if (!body.accountHolderName || body.accountHolderName.trim().length < 3) {
            throw new BadRequestException('Account holder name must be at least 3 characters');
        }

        const vpa = body.vpa?.toLowerCase().trim();
        if (!vpa || !/^[\w.-]+@[\w.-]+$/.test(vpa)) {
            throw new BadRequestException('Invalid UPI ID / VPA format (e.g., user@paytm)');
        }

        try {
            const result = await this.settlementsService.createUpiAccount(userId, {
                accountHolderName: body.accountHolderName.trim(),
                vpa: vpa,
            });

            return {
                success: true,
                message: 'UPI linked successfully',
                accountId: result.accountId,
            };
        } catch (error: any) {
            console.error('❌ LINK-UPI ERROR:', error);
            throw error;
        }
    }


    /**
     * Get current bank account linking status
     */
    @Get('status')
    @UseGuards(JwtAuthGuard)
    async getAccountStatus(@Req() req: any) {
        console.log('📥 GET STATUS HIT:', req.user?.id);
        const userId = req.user?.id;

        if (!userId) {
            throw new BadRequestException('User not authenticated');
        }

        const status = await this.settlementsService.getAccountStatus(userId);

        return {
            linked: status.hasAccount,
            verified: status.isVerified,
            canReceivePayouts: status.hasAccount && status.isVerified,
        };
    }
}
