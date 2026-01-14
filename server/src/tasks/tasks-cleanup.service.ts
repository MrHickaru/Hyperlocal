import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';
import { PaymentsService } from '../payments/payments.service';
import { TaskStatus } from '@prisma/client';

/**
 * TasksCleanupService - The "Garbage Collector" for stale tasks.
 * 
 * Runs every 5 minutes.
 * 
 * Responsibilities:
 * 1. Find OPEN tasks that have passed their expiresAt timestamp.
 * 2. Transition them to EXPIRED.
 * 3. Call PaymentsService.voidPayment() to release held funds.
 */
@Injectable()
export class TasksCleanupService {
    private readonly logger = new Logger(TasksCleanupService.name);

    constructor(
        private readonly prisma: PrismaService,
        private readonly paymentsService: PaymentsService,
    ) { }

    @Cron(CronExpression.EVERY_5_MINUTES)
    async handleExpiredTasks() {
        this.logger.log('🧹 Running expired task cleanup...');

        const now = new Date();

        // Find OPEN tasks that have expired
        const expiredTasks = await this.prisma.task.findMany({
            where: {
                status: TaskStatus.OPEN,
                expiresAt: {
                    lte: now,
                },
            },
            select: { id: true, title: true },
        });

        if (expiredTasks.length === 0) {
            this.logger.log('No expired tasks found.');
            return;
        }

        this.logger.log(`Found ${expiredTasks.length} expired task(s). Processing...`);

        for (const task of expiredTasks) {
            try {
                // Use a transaction to ensure atomicity
                await this.prisma.$transaction(async (tx) => {
                    // Re-check status inside transaction to prevent race conditions
                    const freshTask = await tx.task.findUnique({
                        where: { id: task.id },
                        select: { status: true },
                    });

                    if (freshTask?.status !== TaskStatus.OPEN) {
                        this.logger.warn(`Task ${task.id} already processed by another worker.`);
                        return;
                    }

                    // Update task status
                    await tx.task.update({
                        where: { id: task.id },
                        data: { status: TaskStatus.EXPIRED },
                    });
                });

                // Void the payment (release held funds back to customer)
                try {
                    await this.paymentsService.voidPayment(task.id);
                    this.logger.log(`✅ Task "${task.title}" (${task.id}) expired and payment voided.`);
                } catch (paymentError) {
                    this.logger.error(`❌ Failed to void payment for task ${task.id}: ${paymentError.message}`);
                    // Note: The task is already marked EXPIRED. A manual reconciliation 
                    // might be needed for the payment. Consider adding to an "attention" queue.
                }
            } catch (error) {
                this.logger.error(`❌ Failed to expire task ${task.id}: ${error.message}`);
            }
        }

        this.logger.log('🧹 Expired task cleanup complete.');
    }
}
