import {
    Controller,
    Post,
    Body,
    Get,
    Param,
    UseGuards,
    Req,
    BadRequestException,
} from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

/**
 * PaymentsController - Razorpay Payment Endpoints
 * 
 * Handles:
 * 1. Order creation for task payment
 * 2. Payment verification (CRITICAL: Signature check)
 * 3. Payment status queries
 */
@Controller('payments')
export class PaymentsController {
    constructor(private readonly paymentsService: PaymentsService) { }

    /**
     * Create a Razorpay order for a task
     * Called before showing the checkout UI on mobile
     */
    @Post('create-order')
    @UseGuards(JwtAuthGuard)
    async createOrder(
        @Body() body: { taskId: string; amount: number },
        @Req() req: any,
    ) {
        if (!body.taskId || !body.amount) {
            throw new BadRequestException('taskId and amount are required');
        }

        if (body.amount <= 0) {
            throw new BadRequestException('Amount must be positive');
        }

        const order = await this.paymentsService.createOrder(body.taskId, body.amount);

        return {
            success: true,
            ...order,
        };
    }

    /**
     * Verify payment after Razorpay checkout completes
     * CRITICAL: This validates the signature to prevent fraud
     */
    @Post('verify')
    @UseGuards(JwtAuthGuard)
    async verifyPayment(
        @Body() body: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
        },
        @Req() req: any,
    ) {
        if (!body.razorpay_order_id || !body.razorpay_payment_id || !body.razorpay_signature) {
            throw new BadRequestException('Missing payment verification data');
        }

        const result = await this.paymentsService.verifyAndAuthorize(
            body.razorpay_order_id,
            body.razorpay_payment_id,
            body.razorpay_signature,
        );

        return {
            success: true,
            taskId: result.taskId,
            message: 'Payment verified and authorized successfully',
        };
    }

    /**
     * Get payment status for a task
     */
    @Get('status/:taskId')
    @UseGuards(JwtAuthGuard)
    async getPaymentStatus(@Param('taskId') taskId: string) {
        const status = await this.paymentsService.getPaymentStatus(taskId);

        if (!status) {
            return { exists: false };
        }

        return {
            exists: true,
            status: status.status,
            amount: status.amount,
            createdAt: status.createdAt,
        };
    }
}
