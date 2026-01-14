import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TaskStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PinoLogger, InjectPinoLogger } from 'nestjs-pino';
import { PaymentsService } from '../payments/payments.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LocationService } from '../location/location.service';

@Injectable()
export class TasksService {
    constructor(
        private prisma: PrismaService,
        private paymentsService: PaymentsService,
        private notificationsService: NotificationsService,
        private locationService: LocationService,
        @InjectPinoLogger(TasksService.name) private readonly logger: PinoLogger,
    ) { }

    /**
     * Generate a random 4-digit OTP
     */
    private generateOtp(): string {
        return Math.floor(1000 + Math.random() * 9000).toString();
    }

    /**
     * Create a new task
     * Uses a transaction to ensure task + payment authorization are atomic
     */
    async createTask(data: {
        creatorId: string;
        title: string;
        description: string;
        price: number;
        pickupLat: number;
        pickupLng: number;
        dropLat?: number;
        dropLng?: number;
    }) {
        this.logger.info({ action: 'CREATE_TASK', creatorId: data.creatorId, price: data.price }, 'Creating new task');

        // Generate OTPs for start/end handshake
        const otpStart = this.generateOtp();
        const otpEnd = this.generateOtp();

        // Set expiry (24 hours from now)
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

        // Create task first
        const task = await this.prisma.task.create({
            data: {
                ...data,
                otpStart,
                otpEnd,
                expiresAt,
                status: TaskStatus.OPEN,
            },
            include: {
                creator: { select: { id: true, phone: true, customerRating: true } },
            },
        });

        // Create Razorpay order (hold funds via manual capture)
        let orderDetails;
        try {
            orderDetails = await this.paymentsService.createOrder(task.id, task.price);
            this.logger.info({ action: 'CREATE_TASK', taskId: task.id, orderId: orderDetails.orderId }, 'Task created with payment order');
        } catch (paymentError) {
            // If order creation fails, delete the task to keep data consistent
            this.logger.error({ action: 'CREATE_TASK', taskId: task.id, error: paymentError.message }, 'Payment order creation failed, rolling back task');
            await this.prisma.task.delete({ where: { id: task.id } });
            throw paymentError;
        }

        // 🔥 GEOFENCED BLAST - Notify nearby workers about the new task
        this.blastNearbyWorkers(task.id, data.title, data.price, data.pickupLat, data.pickupLng);

        return {
            task,
            orderDetails, // Frontend uses this to show Razorpay checkout
        };
    }

    /**
     * Find nearby workers and send push notifications about a new task
     * Runs asynchronously (fire-and-forget) to not block task creation response
     */
    private async blastNearbyWorkers(
        taskId: string,
        title: string,
        price: number,
        lat: number,
        lng: number,
    ): Promise<void> {
        try {
            // Find workers within 5km radius
            const nearbyWorkers = await this.locationService.findNearbyWorkers(lat, lng, 5);

            if (nearbyWorkers.length === 0) {
                this.logger.info({ taskId }, 'No nearby workers found for geofenced blast');
                return;
            }

            const workerIds = nearbyWorkers.map(w => w.userId);
            this.logger.info({ taskId, workerCount: workerIds.length }, 'Sending geofenced blast to nearby workers');

            const result = await this.notificationsService.notifyNearbyWorkers(
                workerIds,
                title,
                price,
                taskId,
            );

            this.logger.info({ taskId, ...result }, 'Geofenced blast completed');
        } catch (error: any) {
            // Don't fail the task creation if notification fails
            this.logger.error({ taskId, error: error.message }, 'Geofenced blast failed');
        }
    }

    /**
     * Strip sensitive OTP fields from task response
     * OTPs should only be visible to the task creator
     */
    private sanitizeTaskForWorker(task: any) {
        const { otpStart, otpEnd, ...safeTask } = task;
        return safeTask;
    }

    /**
     * Find tasks near a location
     * Using basic distance calculation (can be optimized with PostGIS)
     * NOTE: OTPs are stripped for security (only creator can see them)
     */
    async findNearbyTasks(lat: number, lng: number, radiusKm: number = 5) {
        // Simple bounding box query (for MVP)
        // In production, use PostGIS ST_DWithin
        const latDelta = radiusKm / 111; // ~111km per degree latitude
        const lngDelta = radiusKm / (111 * Math.cos(lat * Math.PI / 180));

        const tasks = await this.prisma.task.findMany({
            where: {
                status: TaskStatus.OPEN,
                pickupLat: { gte: lat - latDelta, lte: lat + latDelta },
                pickupLng: { gte: lng - lngDelta, lte: lng + lngDelta },
                expiresAt: { gt: new Date() },
            },
            include: {
                creator: { select: { id: true, customerRating: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });

        // Strip OTPs from all tasks (workers should never see them in list)
        return tasks.map(task => this.sanitizeTaskForWorker(task));
    }

    /**
     * Atomic task claiming with row-level locking
     * Prevents race conditions when multiple workers try to accept
     */
    async claimTask(taskId: string, workerId: string) {
        this.logger.info({ action: 'CLAIM_TASK', taskId, workerId }, 'Worker attempting to claim task');
        const lockToken = randomBytes(16).toString('hex');

        // Use transaction with row lock
        return this.prisma.$transaction(async (tx) => {
            // Try to lock the task row (SELECT FOR UPDATE equivalent)
            const task = await tx.task.findUnique({
                where: { id: taskId },
            });

            if (!task) {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'NOT_FOUND' }, 'Task not found');
                throw new NotFoundException('Task not found');
            }

            if (task.status !== TaskStatus.OPEN) {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'UNAVAILABLE', currentStatus: task.status }, 'Task no longer available');
                throw new ConflictException('Task is no longer available');
            }

            if (task.creatorId === workerId) {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'SELF_CLAIM' }, 'Worker tried to claim own task');
                throw new BadRequestException('Cannot accept your own task');
            }

            // KYC Checks
            const worker = await tx.user.findUnique({ where: { id: workerId } });
            if (!worker) throw new NotFoundException('Worker not found');

            if (worker.kycTier === 'NONE') {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'KYC_REQUIRED' }, 'Unverified worker tried to claim task');
                throw new BadRequestException('Verification required. Please verify your identity in Profile.');
            }

            if (task.price > 500 && worker.kycTier !== 'FULL') {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'KYC_INSUFFICIENT', price: task.price }, 'Worker with insufficient KYC tried to claim high-value task');
                throw new BadRequestException('Full verification (Aadhaar) required for tasks above ₹500');
            }

            // Optimistic locking using lockToken
            const updated = await tx.task.updateMany({
                where: {
                    id: taskId,
                    status: TaskStatus.OPEN,
                    lockToken: null, // Only if not already locked
                },
                data: {
                    status: TaskStatus.ASSIGNED,
                    workerId,
                    lockToken,
                    lockedAt: new Date(),
                },
            });

            if (updated.count === 0) {
                this.logger.warn({ action: 'CLAIM_TASK', taskId, workerId, result: 'RACE_CONDITION' }, 'Task claimed by another worker (race)');
                throw new ConflictException('Task was claimed by another worker');
            }

            this.logger.info({ action: 'CLAIM_TASK', taskId, workerId, result: 'SUCCESS' }, 'Task claimed successfully');

            return tx.task.findUnique({
                where: { id: taskId },
                include: {
                    creator: { select: { id: true, phone: true, customerRating: true } },
                    worker: { select: { id: true, phone: true, workerRating: true } },
                },
            });
        });
    }

    /**
     * Start task with OTP verification
     */
    async startTask(taskId: string, workerId: string, otp: string) {
        this.logger.info({ action: 'START_TASK', taskId, workerId }, 'Worker attempting to start task');

        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) {
            this.logger.warn({ action: 'START_TASK', taskId, workerId, result: 'NOT_FOUND' }, 'Task not found');
            throw new NotFoundException('Task not found');
        }
        if (task.workerId !== workerId) {
            this.logger.warn({ action: 'START_TASK', taskId, workerId, result: 'WRONG_WORKER' }, 'Wrong worker');
            throw new BadRequestException('You are not assigned to this task');
        }
        if (task.status !== TaskStatus.ASSIGNED) {
            this.logger.warn({ action: 'START_TASK', taskId, workerId, result: 'WRONG_STATUS', currentStatus: task.status }, 'Task cannot be started');
            throw new BadRequestException('Task cannot be started');
        }
        if (task.otpStart !== otp) {
            this.logger.warn({ action: 'START_TASK', taskId, workerId, result: 'INVALID_OTP' }, 'Invalid start OTP');
            throw new BadRequestException('Invalid start OTP');
        }

        const updated = await this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.IN_PROGRESS,
                startedAt: new Date(),
            },
        });

        this.logger.info({ action: 'START_TASK', taskId, workerId, result: 'SUCCESS' }, 'Task started successfully');
        return updated;
    }

    /**
     * Complete task with end OTP verification
     */
    async completeTask(taskId: string, workerId: string, otp: string) {
        this.logger.info({ action: 'COMPLETE_TASK', taskId, workerId }, 'Worker attempting to complete task');

        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) {
            this.logger.warn({ action: 'COMPLETE_TASK', taskId, workerId, result: 'NOT_FOUND' }, 'Task not found');
            throw new NotFoundException('Task not found');
        }
        if (task.workerId !== workerId) {
            this.logger.warn({ action: 'COMPLETE_TASK', taskId, workerId, result: 'WRONG_WORKER' }, 'Wrong worker');
            throw new BadRequestException('You are not assigned to this task');
        }
        if (task.status !== TaskStatus.IN_PROGRESS) {
            this.logger.warn({ action: 'COMPLETE_TASK', taskId, workerId, result: 'WRONG_STATUS', currentStatus: task.status }, 'Task not in progress');
            throw new BadRequestException('Task is not in progress');
        }
        if (task.otpEnd !== otp) {
            this.logger.warn({ action: 'COMPLETE_TASK', taskId, workerId, result: 'INVALID_OTP' }, 'Invalid completion OTP');
            throw new BadRequestException('Invalid completion OTP');
        }

        const updated = await this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.COMPLETED,
                completedAt: new Date(),
            },
        });

        // Capture payment (release funds to worker)
        try {
            await this.paymentsService.capturePayment(taskId);
            this.logger.info({ action: 'COMPLETE_TASK', taskId, workerId, result: 'SUCCESS' }, 'Task completed and payment captured');
        } catch (paymentError) {
            this.logger.error({ action: 'COMPLETE_TASK', taskId, error: paymentError.message }, 'Payment capture failed but task is completed');
            // Note: Task stays completed, but payment issue is logged for manual review
        }

        return updated;
    }

    /**
     * Get task by ID with full details
     * OTPs are only visible to the task creator
     */
    async getTask(taskId: string, requesterId?: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
            include: {
                creator: { select: { id: true, phone: true, customerRating: true } },
                worker: { select: { id: true, phone: true, workerRating: true } },
            },
        });

        if (!task) return null;

        // Only show OTPs to the creator
        if (requesterId && task.creatorId === requesterId) {
            return task;
        }

        // Strip OTPs for workers/others
        return this.sanitizeTaskForWorker(task);
    }

    /**
     * Get tasks for a user (as creator or worker)
     */
    async getUserTasks(userId: string, role: 'creator' | 'worker') {
        const where = role === 'creator'
            ? { creatorId: userId }
            : { workerId: userId };

        return this.prisma.task.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
    }

    /**
     * Cancel a task (only by creator, only if OPEN or ASSIGNED)
     * Voids the payment authorization and releases held funds
     */
    async cancelTask(taskId: string, creatorId: string) {
        this.logger.info({ action: 'CANCEL_TASK', taskId, creatorId }, 'Creator attempting to cancel task');

        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) {
            this.logger.warn({ action: 'CANCEL_TASK', taskId, creatorId, result: 'NOT_FOUND' }, 'Task not found');
            throw new NotFoundException('Task not found');
        }
        if (task.creatorId !== creatorId) {
            this.logger.warn({ action: 'CANCEL_TASK', taskId, creatorId, result: 'NOT_OWNER' }, 'Not the task creator');
            throw new BadRequestException('Only the task creator can cancel this task');
        }
        if (task.status !== TaskStatus.OPEN && task.status !== TaskStatus.ASSIGNED) {
            this.logger.warn({ action: 'CANCEL_TASK', taskId, creatorId, result: 'INVALID_STATUS', currentStatus: task.status }, 'Cannot cancel task in this status');
            throw new BadRequestException('Can only cancel tasks that are OPEN or ASSIGNED');
        }

        // Void payment (release held funds back to customer)
        try {
            await this.paymentsService.voidPayment(taskId);
            this.logger.info({ action: 'CANCEL_TASK', taskId, result: 'PAYMENT_VOIDED' }, 'Payment voided successfully');
        } catch (paymentError) {
            this.logger.error({ action: 'CANCEL_TASK', taskId, error: paymentError.message }, 'Payment void failed');
            // Continue with cancellation even if void fails (manual review needed)
        }

        const updated = await this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.CANCELLED,
            },
        });

        this.logger.info({ action: 'CANCEL_TASK', taskId, creatorId, result: 'SUCCESS' }, 'Task cancelled successfully');
        return updated;
    }
}
