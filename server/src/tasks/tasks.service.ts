import { Injectable, ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { TaskStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PinoLogger, InjectPinoLogger } from 'nestjs-pino';

@Injectable()
export class TasksService {
    constructor(
        private prisma: PrismaService,
        @InjectPinoLogger(TasksService.name) private readonly logger: PinoLogger,
    ) { }

    private generateOtp(): string {
        return Math.floor(1000 + Math.random() * 9000).toString();
    }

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

        const otpStart = this.generateOtp();
        const otpEnd = this.generateOtp();
        const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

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

        return { task };
    }

    private sanitizeTaskForWorker(task: any) {
        const { otpStart, otpEnd, ...safeTask } = task;
        return safeTask;
    }

    async findNearbyTasks(lat: number, lng: number, radiusKm: number = 5) {
        const latDelta = radiusKm / 111;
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

        return tasks.map(task => this.sanitizeTaskForWorker(task));
    }

    async claimTask(taskId: string, workerId: string) {
        this.logger.info({ action: 'CLAIM_TASK', taskId, workerId }, 'Worker attempting to claim task');
        const lockToken = randomBytes(16).toString('hex');

        return this.prisma.$transaction(async (tx) => {
            const task = await tx.task.findUnique({
                where: { id: taskId },
            });

            if (!task) {
                throw new NotFoundException('Task not found');
            }

            if (task.status !== TaskStatus.OPEN) {
                throw new ConflictException('Task is no longer available');
            }

            if (task.creatorId === workerId) {
                throw new BadRequestException('Cannot accept your own task');
            }

            const worker = await tx.user.findUnique({ where: { id: workerId } });
            if (!worker) throw new NotFoundException('Worker not found');

            const updated = await tx.task.updateMany({
                where: {
                    id: taskId,
                    status: TaskStatus.OPEN,
                    lockToken: null,
                },
                data: {
                    status: TaskStatus.ASSIGNED,
                    workerId,
                    lockToken,
                    lockedAt: new Date(),
                },
            });

            if (updated.count === 0) {
                throw new ConflictException('Task was claimed by another worker');
            }

            return tx.task.findUnique({
                where: { id: taskId },
                include: {
                    creator: { select: { id: true, phone: true, customerRating: true } },
                    worker: { select: { id: true, phone: true, workerRating: true } },
                },
            });
        });
    }

    async startTask(taskId: string, workerId: string, otp: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) throw new NotFoundException('Task not found');
        if (task.workerId !== workerId) throw new BadRequestException('You are not assigned to this task');
        if (task.status !== TaskStatus.ASSIGNED) throw new BadRequestException('Task cannot be started');
        if (task.otpStart !== otp) throw new BadRequestException('Invalid start OTP');

        return this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.IN_PROGRESS,
                startedAt: new Date(),
            },
        });
    }

    async completeTask(taskId: string, workerId: string, otp: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) throw new NotFoundException('Task not found');
        if (task.workerId !== workerId) throw new BadRequestException('You are not assigned to this task');
        if (task.status !== TaskStatus.IN_PROGRESS) throw new BadRequestException('Task is not in progress');
        if (task.otpEnd !== otp) throw new BadRequestException('Invalid completion OTP');

        return this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.COMPLETED,
                completedAt: new Date(),
            },
        });
    }

    async getTask(taskId: string, requesterId?: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
            include: {
                creator: { select: { id: true, phone: true, customerRating: true } },
                worker: { select: { id: true, phone: true, workerRating: true } },
            },
        });

        if (!task) return null;

        if (requesterId && task.creatorId === requesterId) {
            return task;
        }

        return this.sanitizeTaskForWorker(task);
    }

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

    async cancelTask(taskId: string, creatorId: string) {
        const task = await this.prisma.task.findUnique({
            where: { id: taskId },
        });

        if (!task) throw new NotFoundException('Task not found');
        if (task.creatorId !== creatorId) throw new BadRequestException('Only the task creator can cancel this task');
        if (task.status !== TaskStatus.OPEN && task.status !== TaskStatus.ASSIGNED) {
            throw new BadRequestException('Can only cancel tasks that are OPEN or ASSIGNED');
        }

        return this.prisma.task.update({
            where: { id: taskId },
            data: {
                status: TaskStatus.CANCELLED,
            },
        });
    }
}
