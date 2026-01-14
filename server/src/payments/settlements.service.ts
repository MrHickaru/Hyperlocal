import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';

const Razorpay = require('razorpay');

/**
 * SettlementsService - Razorpay Route Worker Payouts
 * 
 * Handles:
 * 1. Creating Linked Accounts for workers
 * 2. Validating bank accounts (Penny Drop)
 * 3. Executing transfers with commission deduction
 */
@Injectable()
export class SettlementsService {
    private readonly logger = new Logger(SettlementsService.name);
    private readonly razorpay: any;
    private readonly isMockMode: boolean;

    // Platform commission rate (10%)
    private readonly PLATFORM_FEE_PERCENT = 10;

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
    ) {
        // Razorpay Route requires a fully activated business account.
        // Enable mock mode for all non-production environments.
        this.isMockMode = this.config.get('NODE_ENV') !== 'production';

        if (!this.isMockMode) {
            this.razorpay = new Razorpay({
                key_id: this.config.get('RAZORPAY_KEY_ID'),
                key_secret: this.config.get('RAZORPAY_KEY_SECRET'),
            });
            this.logger.log('💰 SettlementsService connected to Razorpay');
        } else {
            this.logger.warn('💰 SettlementsService running in MOCK mode (dev environment)');
        }
    }

    /**
     * Create a Razorpay Linked Account for a worker using Bank Details
     */
    async createLinkedAccount(
        userId: string,
        bankDetails: {
            accountHolderName: string;
            ifscCode: string;
            accountNumber: string;
        },
    ): Promise<{ success: boolean; accountId: string }> {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
            throw new BadRequestException('User not found');
        }

        if (user.razorpayAccountId) {
            return { success: true, accountId: user.razorpayAccountId };
        }

        if (this.isMockMode) {
            return this.createMockAccount(userId);
        }

        // Production: Create Razorpay Linked Account (Bank)
        try {
            this.logger.log(`Creating linked account for user ${userId}`);
            const account = await this.createRazorpayAccount(userId, bankDetails.accountHolderName, user.phone);

            this.logger.log(`Creating bank fund account for linked account ${account.id}`);
            const fundAccount = await this.razorpay.fundAccount.create({
                account_id: account.id, // Correct: Use account_id for Linked Accounts
                account_type: 'bank_account',
                bank_account: {
                    name: bankDetails.accountHolderName,
                    ifsc: bankDetails.ifscCode,
                    account_number: bankDetails.accountNumber,
                },
            });

            await this.validateAndSaveAccount(userId, account.id, fundAccount.id);

            return { success: true, accountId: account.id };
        } catch (error: any) {
            this.logger.error(`Failed to create linked bank account: ${JSON.stringify(error)}`);
            throw new BadRequestException(`Failed to link bank account: ${error.error?.description || error.message}`);
        }
    }

    /**
     * Create a Razorpay Linked Account for a worker using UPI (Paytm/Google Pay/etc.)
     */
    async createUpiAccount(
        userId: string,
        upiDetails: {
            accountHolderName: string;
            vpa: string;
        },
    ): Promise<{ success: boolean; accountId: string }> {
        const user = await this.prisma.user.findUnique({ where: { id: userId } });

        if (!user) {
            throw new BadRequestException('User not found');
        }

        if (user.razorpayAccountId) {
            return { success: true, accountId: user.razorpayAccountId };
        }

        if (this.isMockMode) {
            return this.createMockAccount(userId);
        }

        // Production: Create Razorpay Linked Account (UPI)
        try {
            this.logger.log(`Creating linked account (UPI) for user ${userId}`);
            const account = await this.createRazorpayAccount(userId, upiDetails.accountHolderName, user.phone);

            this.logger.log(`Creating UPI fund account for linked account ${account.id}`);
            const fundAccount = await this.razorpay.fundAccount.create({
                account_id: account.id, // Correct: Use account_id for Linked Accounts
                account_type: 'vpa',
                vpa: {
                    address: upiDetails.vpa,
                },
            });

            await this.validateAndSaveAccount(userId, account.id, fundAccount.id);

            return { success: true, accountId: account.id };
        } catch (error: any) {
            this.logger.error(`Failed to create linked UPI account: ${JSON.stringify(error)}`);
            throw new BadRequestException(`Failed to link UPI: ${error.error?.description || error.message}`);
        }
    }

    /**
     * Helper to create the base Razorpay Account (Contact)
     */
    private async createRazorpayAccount(userId: string, name: string, phone: string) {
        return await this.razorpay.accounts.create({
            email: `worker_${userId}@hyperlocalgigs.app`,
            phone,
            type: 'route',
            legal_business_name: name,
            business_type: 'individual',
            contact_name: name,
        });
    }

    /**
     * Helper to save account IDs and perform penny drop validation
     */
    private async validateAndSaveAccount(userId: string, accountId: string, fundAccountId: string) {
        // Optional: Penny drop validation
        try {
            await this.razorpay.fundAccount.requestValidation({
                account_number: fundAccountId,
                fund_account: { id: fundAccountId },
                amount: 100, // ₹1
                currency: 'INR',
                notes: { purpose: 'account_validation', userId },
            });
        } catch (e: any) {
            this.logger.warn(`Validation request failed for ${userId}: ${e.message}`);
        }

        await this.prisma.user.update({
            where: { id: userId },
            data: {
                razorpayAccountId: accountId,
                razorpayFundAccountId: fundAccountId,
                bankAccountVerified: true,
            },
        });

        this.logger.log(`Linked account ${accountId} created for user ${userId}`);
    }

    /**
     * Helper for mock account creation
     */
    private async createMockAccount(userId: string) {
        const mockAccountId = `acc_mock_${Date.now()}`;
        const mockFundAccountId = `fa_mock_${Date.now()}`;

        await this.prisma.user.update({
            where: { id: userId },
            data: {
                razorpayAccountId: mockAccountId,
                razorpayFundAccountId: mockFundAccountId,
                bankAccountVerified: true,
            },
        });

        this.logger.log(`Created mock linked account ${mockAccountId} for user ${userId}`);
        return { success: true, accountId: mockAccountId };
    }


    /**
     * Transfer funds to a worker after task completion
     * CRITICAL: This deducts platform commission before transfer
     * 
     * @param paymentId - The captured Razorpay Payment ID
     * @param workerId - The worker's user ID
     * @param taskId - For audit/notes
     * @param amountPaise - Total task amount in paise
     */
    async transferToWorker(
        paymentId: string,
        workerId: string,
        taskId: string,
        amountPaise: number,
    ): Promise<{ success: boolean; transferId: string; workerAmount: number; platformFee: number }> {
        const worker = await this.prisma.user.findUnique({ where: { id: workerId } });

        if (!worker) {
            throw new BadRequestException('Worker not found');
        }

        if (!worker.razorpayAccountId) {
            throw new BadRequestException('Worker has not linked a bank account. Cannot transfer funds.');
        }

        // Calculate commission
        const platformFee = Math.floor(amountPaise * this.PLATFORM_FEE_PERCENT / 100);
        const workerAmount = amountPaise - platformFee;

        this.logger.log({
            action: 'TRANSFER_CALCULATE',
            taskId,
            workerId,
            totalPaise: amountPaise,
            platformFeePaise: platformFee,
            workerAmountPaise: workerAmount,
        });

        if (this.isMockMode) {
            // Mock: Just log and return success
            const mockTransferId = `trf_mock_${Date.now()}`;

            this.logger.log(`Mock transfer ${mockTransferId}: ₹${workerAmount / 100} to worker ${workerId}`);

            return {
                success: true,
                transferId: mockTransferId,
                workerAmount,
                platformFee,
            };
        }

        // Production: Execute Razorpay Route Transfer
        try {
            const transfer = await this.razorpay.transfers.create({
                account: worker.razorpayAccountId,
                amount: workerAmount,
                currency: 'INR',
                notes: {
                    taskId,
                    workerId,
                    platformFee,
                    originalAmount: amountPaise,
                },
                // Link to the original payment for audit trail
                source: paymentId,
            });

            this.logger.log({
                action: 'TRANSFER_SUCCESS',
                transferId: transfer.id,
                taskId,
                workerId,
                workerAmount,
                platformFee,
            });

            return {
                success: true,
                transferId: transfer.id,
                workerAmount,
                platformFee,
            };
        } catch (error: any) {
            this.logger.error(`Transfer failed for task ${taskId}: ${error.message}`);
            throw new BadRequestException(`Transfer failed: ${error.message}`);
        }
    }

    /**
     * Check if a worker has a linked bank account
     */
    async hasLinkedAccount(userId: string): Promise<boolean> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { razorpayAccountId: true, bankAccountVerified: true },
        });

        return !!(user?.razorpayAccountId && user?.bankAccountVerified);
    }

    /**
     * Get worker's linked account status
     */
    async getAccountStatus(userId: string): Promise<{
        hasAccount: boolean;
        isVerified: boolean;
        accountId: string | null;
    }> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: {
                razorpayAccountId: true,
                razorpayFundAccountId: true,
                bankAccountVerified: true,
            },
        });

        return {
            hasAccount: !!user?.razorpayAccountId,
            isVerified: !!user?.bankAccountVerified,
            accountId: user?.razorpayAccountId || null,
        };
    }
}
