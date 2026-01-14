import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentIntentStatus } from '@prisma/client';
import * as crypto from 'crypto';

// Razorpay SDK types (we use require for CommonJS compatibility)
const Razorpay = require('razorpay');

/**
 * PaymentsService - Razorpay Route Marketplace Flow
 * 
 * Flow:
 * 1. Customer creates task -> createOrder() creates Razorpay order
 * 2. Frontend completes payment -> verifyAndAuthorize() validates signature
 * 3. Worker completes task (End OTP) -> capturePayment() releases to account
 * 4. Customer cancels before start -> refundPayment() releases back
 * 
 * CRITICAL: Uses payment_capture: 0 (manual capture) to hold funds
 */
@Injectable()
export class PaymentsService {
    private readonly logger = new Logger(PaymentsService.name);
    private readonly razorpay: any;
    private readonly isMockMode: boolean;

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
    ) {
        this.isMockMode = this.config.get('NODE_ENV') !== 'production' &&
            this.config.get('RAZORPAY_KEY_ID')?.startsWith('rzp_test_xxxx');

        if (!this.isMockMode) {
            this.razorpay = new Razorpay({
                key_id: this.config.get('RAZORPAY_KEY_ID'),
                key_secret: this.config.get('RAZORPAY_KEY_SECRET'),
            });
            this.logger.log('💳 PaymentsService connected to Razorpay');
        } else {
            this.logger.warn('💳 PaymentsService running in MOCK mode (no real payments)');
        }
    }

    /**
     * Step 1: Create a Razorpay Order for the task
     * Called when customer initiates task creation
     * Returns order details for frontend checkout
     */
    async createOrder(taskId: string, amount: number): Promise<{
        orderId: string;
        amount: number;
        currency: string;
        keyId: string;
    }> {
        // Check if order already exists
        const existing = await this.prisma.paymentIntent.findUnique({
            where: { taskId },
        });

        if (existing) {
            // Return existing order if not yet paid
            if (existing.status === PaymentIntentStatus.PENDING) {
                return {
                    orderId: existing.razorpayOrderId!,
                    amount: existing.amount,
                    currency: 'INR',
                    keyId: this.config.get('RAZORPAY_KEY_ID')!,
                };
            }
            throw new BadRequestException('Payment already processed for this task');
        }

        if (this.isMockMode) {
            // Mock: Create payment intent without actual Razorpay call
            const mockOrderId = `order_mock_${Date.now()}`;
            await this.prisma.paymentIntent.create({
                data: {
                    taskId,
                    amount,
                    status: PaymentIntentStatus.PENDING,
                    razorpayOrderId: mockOrderId,
                },
            });

            return {
                orderId: mockOrderId,
                amount,
                currency: 'INR',
                keyId: 'rzp_test_mock',
            };
        }

        // Production: Create Razorpay Order with manual capture
        const order = await this.razorpay.orders.create({
            amount: amount * 100, // Razorpay uses paise
            currency: 'INR',
            receipt: taskId,
            payment_capture: 0, // CRITICAL: Manual capture (authorize only)
            notes: {
                taskId,
                type: 'hyperlocal_gig_payment',
            },
        });

        await this.prisma.paymentIntent.create({
            data: {
                taskId,
                amount,
                status: PaymentIntentStatus.PENDING,
                razorpayOrderId: order.id,
            },
        });

        this.logger.log(`Created Razorpay order ${order.id} for task ${taskId}`);

        return {
            orderId: order.id,
            amount,
            currency: 'INR',
            keyId: this.config.get('RAZORPAY_KEY_ID')!,
        };
    }

    /**
     * Step 2: Verify payment signature and authorize
     * CRITICAL SECURITY: This is the firewall against fraud
     * Frontend sends razorpay_order_id, razorpay_payment_id, razorpay_signature
     */
    async verifyAndAuthorize(
        orderId: string,
        paymentId: string,
        signature: string,
    ): Promise<{ success: boolean; taskId: string }> {
        const paymentIntent = await this.prisma.paymentIntent.findFirst({
            where: { razorpayOrderId: orderId },
        });

        if (!paymentIntent) {
            throw new BadRequestException('Order not found');
        }

        if (paymentIntent.status !== PaymentIntentStatus.PENDING) {
            throw new BadRequestException(`Payment already in ${paymentIntent.status} status`);
        }

        if (this.isMockMode) {
            // Mock: Accept any signature in mock mode
            await this.prisma.paymentIntent.update({
                where: { id: paymentIntent.id },
                data: {
                    status: PaymentIntentStatus.AUTHORIZED,
                    razorpayPaymentId: paymentId,
                },
            });

            return { success: true, taskId: paymentIntent.taskId };
        }

        // CRITICAL: Verify signature using HMAC-SHA256
        const secret = this.config.get('RAZORPAY_KEY_SECRET')!;
        const generatedSignature = crypto
            .createHmac('sha256', secret)
            .update(`${orderId}|${paymentId}`)
            .digest('hex');

        if (generatedSignature !== signature) {
            this.logger.error(`Signature mismatch for order ${orderId}. Possible fraud attempt!`);
            throw new BadRequestException('Payment verification failed - invalid signature');
        }

        // Signature valid - update payment intent
        await this.prisma.paymentIntent.update({
            where: { id: paymentIntent.id },
            data: {
                status: PaymentIntentStatus.AUTHORIZED,
                razorpayPaymentId: paymentId,
            },
        });

        this.logger.log(`Payment ${paymentId} verified and authorized for task ${paymentIntent.taskId}`);

        return { success: true, taskId: paymentIntent.taskId };
    }

    /**
     * Step 3: Capture authorized payment (release funds)
     * Called when both parties confirm task completion (End OTP)
     */
    async capturePayment(taskId: string): Promise<{ success: boolean }> {
        const paymentIntent = await this.prisma.paymentIntent.findUnique({
            where: { taskId },
        });

        if (!paymentIntent) {
            throw new BadRequestException('No payment found for this task');
        }

        if (paymentIntent.status !== PaymentIntentStatus.AUTHORIZED) {
            throw new BadRequestException(`Cannot capture payment in ${paymentIntent.status} status`);
        }

        if (this.isMockMode) {
            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.CAPTURED },
            });

            // Update wallet ledger (mock credit to worker)
            await this.creditWorkerWallet(taskId, paymentIntent.amount);

            return { success: true };
        }

        // Production: Capture the payment
        try {
            await this.razorpay.payments.capture(
                paymentIntent.razorpayPaymentId,
                paymentIntent.amount * 100, // paise
                'INR',
            );

            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.CAPTURED },
            });

            // Credit worker wallet
            await this.creditWorkerWallet(taskId, paymentIntent.amount);

            this.logger.log(`Payment captured for task ${taskId}`);

            return { success: true };
        } catch (error: any) {
            this.logger.error(`Failed to capture payment for task ${taskId}: ${error.message}`);
            throw new BadRequestException('Payment capture failed');
        }
    }

    /**
     * Void/Refund authorized payment (release back to customer)
     * Called when task is cancelled before starting
     */
    async voidPayment(taskId: string): Promise<{ success: boolean }> {
        const paymentIntent = await this.prisma.paymentIntent.findUnique({
            where: { taskId },
        });

        if (!paymentIntent) {
            throw new BadRequestException('No payment found for this task');
        }

        if (paymentIntent.status !== PaymentIntentStatus.AUTHORIZED) {
            throw new BadRequestException(`Cannot void payment in ${paymentIntent.status} status`);
        }

        if (this.isMockMode) {
            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.VOIDED },
            });
            return { success: true };
        }

        // Production: Refund the authorized payment (auto-releases hold)
        try {
            await this.razorpay.payments.refund(paymentIntent.razorpayPaymentId, {
                amount: paymentIntent.amount * 100, // paise
                speed: 'normal',
                notes: {
                    reason: 'task_cancelled',
                    taskId,
                },
            });

            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.VOIDED },
            });

            this.logger.log(`Payment voided/refunded for task ${taskId}`);

            return { success: true };
        } catch (error: any) {
            this.logger.error(`Failed to void payment for task ${taskId}: ${error.message}`);
            throw new BadRequestException('Payment void failed');
        }
    }

    /**
     * Refund captured payment (for disputes)
     */
    async refundPayment(taskId: string, reason: string): Promise<{ success: boolean }> {
        const paymentIntent = await this.prisma.paymentIntent.findUnique({
            where: { taskId },
        });

        if (!paymentIntent) {
            throw new BadRequestException('No payment found for this task');
        }

        if (paymentIntent.status !== PaymentIntentStatus.CAPTURED) {
            throw new BadRequestException('Can only refund captured payments');
        }

        if (this.isMockMode) {
            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.REFUNDED },
            });
            return { success: true };
        }

        // Production: Refund the captured payment
        try {
            await this.razorpay.payments.refund(paymentIntent.razorpayPaymentId, {
                amount: paymentIntent.amount * 100,
                speed: 'normal',
                notes: {
                    reason,
                    taskId,
                },
            });

            await this.prisma.paymentIntent.update({
                where: { taskId },
                data: { status: PaymentIntentStatus.REFUNDED },
            });

            this.logger.log(`Payment refunded for task ${taskId}: ${reason}`);

            return { success: true };
        } catch (error: any) {
            this.logger.error(`Failed to refund payment for task ${taskId}: ${error.message}`);
            throw new BadRequestException('Payment refund failed');
        }
    }

    /**
     * Helper: Credit worker's wallet after task completion
     */
    private async creditWorkerWallet(taskId: string, amount: number): Promise<void> {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
            include: { worker: { include: { wallet: true } } },
        });

        if (task?.worker?.wallet) {
            await this.prisma.wallet.update({
                where: { id: task.worker.wallet.id },
                data: { balance: { increment: amount } },
            });

            await this.prisma.walletTransaction.create({
                data: {
                    walletId: task.worker.wallet.id,
                    type: 'CREDIT',
                    amount,
                    description: `Payment for task: ${task.title}`,
                    taskId,
                },
            });
        }
    }

    /**
     * Get payment status for a task
     */
    async getPaymentStatus(taskId: string) {
        return this.prisma.paymentIntent.findUnique({
            where: { taskId },
        });
    }

    /**
     * Get wallet balance for a user
     */
    async getWalletBalance(userId: string) {
        let wallet = await this.prisma.wallet.findUnique({
            where: { userId },
        });

        if (!wallet) {
            wallet = await this.prisma.wallet.create({
                data: { userId, balance: 0, blockedBalance: 0 },
            });
        }

        return {
            balance: wallet.balance,
            blockedBalance: wallet.blockedBalance,
            availableBalance: wallet.balance - wallet.blockedBalance,
        };
    }

    /**
     * Get wallet transactions for a user
     */
    async getWalletTransactions(userId: string, limit: number = 20, offset: number = 0) {
        const wallet = await this.prisma.wallet.findUnique({
            where: { userId },
        });

        if (!wallet) {
            return { transactions: [], total: 0 };
        }

        const [transactions, total] = await Promise.all([
            this.prisma.walletTransaction.findMany({
                where: { walletId: wallet.id },
                include: {
                    task: {
                        select: { id: true, title: true, status: true },
                    },
                },
                orderBy: { createdAt: 'desc' },
                take: limit,
                skip: offset,
            }),
            this.prisma.walletTransaction.count({
                where: { walletId: wallet.id },
            }),
        ]);

        return { transactions, total };
    }
}
