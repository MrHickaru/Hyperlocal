import { Controller, Get, UseGuards, Req, Query } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

/**
 * WalletController - Secure wallet endpoints
 * 
 * All endpoints use JWT authentication and extract userId from token.
 * Users can ONLY access their own wallet data.
 */
@Controller('wallet')
@UseGuards(JwtAuthGuard)
export class WalletController {
    constructor(private readonly paymentsService: PaymentsService) { }

    /**
     * GET /wallet/balance
     * Returns the authenticated user's wallet balance
     */
    @Get('balance')
    async getBalance(@Req() req: any) {
        const userId = req.user.id;
        return this.paymentsService.getWalletBalance(userId);
    }

    /**
     * GET /wallet/transactions
     * Returns the authenticated user's transaction history
     */
    @Get('transactions')
    async getTransactions(
        @Req() req: any,
        @Query('limit') limit?: string,
        @Query('offset') offset?: string,
    ) {
        const userId = req.user.id;
        return this.paymentsService.getWalletTransactions(
            userId,
            limit ? parseInt(limit, 10) : 20,
            offset ? parseInt(offset, 10) : 0,
        );
    }
}
