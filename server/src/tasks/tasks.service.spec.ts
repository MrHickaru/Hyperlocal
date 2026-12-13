import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { TaskStatus } from '@prisma/client';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
    let service: TasksService;
    let prisma: any;
    let logger: any;

    beforeEach(() => {
        prisma = {
            task: {
                create: jest.fn(),
                findUnique: jest.fn(),
                findMany: jest.fn(),
                update: jest.fn(),
                updateMany: jest.fn(),
            },
            user: {
                findUnique: jest.fn(),
            },
            $transaction: jest.fn((cb) => cb(prisma)),
        };
        logger = {
            info: jest.fn(),
            warn: jest.fn(),
            error: jest.fn(),
        };

        service = new TasksService(prisma, logger);
    });

    describe('createTask', () => {
        it('creates an OPEN task with start and end OTPs', async () => {
            const createdTask = { id: 't1', price: 250, otpStart: '1111', otpEnd: '2222' };
            prisma.task.create.mockResolvedValue(createdTask);

            const result = await service.createTask({
                creatorId: 'c1',
                title: 'Deliver parcel',
                description: 'Quick drop',
                price: 250,
                pickupLat: 12.97,
                pickupLng: 77.59,
            });

            expect(result.task).toEqual(createdTask);
        });
    });

    describe('claimTask', () => {
        it('claims an OPEN task atomically', async () => {
            prisma.task.findUnique
                .mockResolvedValueOnce({ id: 't1', status: TaskStatus.OPEN, creatorId: 'c1', price: 300 })
                .mockResolvedValueOnce({ id: 't1', status: TaskStatus.ASSIGNED, workerId: 'w1' });
            prisma.user.findUnique.mockResolvedValue({ id: 'w1' });
            prisma.task.updateMany.mockResolvedValue({ count: 1 });

            const res = await service.claimTask('t1', 'w1');
            expect(res?.status).toBe(TaskStatus.ASSIGNED);
            expect(prisma.task.updateMany).toHaveBeenCalledWith(
                expect.objectContaining({
                    where: { id: 't1', status: TaskStatus.OPEN, lockToken: null },
                }),
            );
        });

        it('rejects self-claim', async () => {
            prisma.task.findUnique.mockResolvedValue({ id: 't1', status: TaskStatus.OPEN, creatorId: 'u1', price: 200 });
            await expect(service.claimTask('t1', 'u1')).rejects.toThrow(BadRequestException);
        });

        it('throws ConflictException on race condition (updateMany count === 0)', async () => {
            prisma.task.findUnique.mockResolvedValue({ id: 't1', status: TaskStatus.OPEN, creatorId: 'c1', price: 200 });
            prisma.user.findUnique.mockResolvedValue({ id: 'w1' });
            prisma.task.updateMany.mockResolvedValue({ count: 0 });
            await expect(service.claimTask('t1', 'w1')).rejects.toThrow(ConflictException);
        });
    });

    describe('OTP handshake (startTask & completeTask)', () => {
        it('starts task with valid start OTP', async () => {
            prisma.task.findUnique.mockResolvedValue({
                id: 't1',
                workerId: 'w1',
                status: TaskStatus.ASSIGNED,
                otpStart: '4321',
            });
            prisma.task.update.mockResolvedValue({ id: 't1', status: TaskStatus.IN_PROGRESS });

            const res = await service.startTask('t1', 'w1', '4321');
            expect(res.status).toBe(TaskStatus.IN_PROGRESS);
        });

        it('rejects invalid start OTP', async () => {
            prisma.task.findUnique.mockResolvedValue({
                id: 't1',
                workerId: 'w1',
                status: TaskStatus.ASSIGNED,
                otpStart: '4321',
            });
            await expect(service.startTask('t1', 'w1', '9999')).rejects.toThrow(BadRequestException);
        });

        it('completes task with valid end OTP', async () => {
            prisma.task.findUnique.mockResolvedValue({
                id: 't1',
                workerId: 'w1',
                status: TaskStatus.IN_PROGRESS,
                otpEnd: '8765',
            });
            prisma.task.update.mockResolvedValue({ id: 't1', status: TaskStatus.COMPLETED });

            const res = await service.completeTask('t1', 'w1', '8765');
            expect(res.status).toBe(TaskStatus.COMPLETED);
        });
    });

    describe('getTask OTP sanitization', () => {
        it('returns OTPs only to creator and strips them for others', async () => {
            const task = { id: 't1', creatorId: 'c1', otpStart: '1111', otpEnd: '2222' };
            prisma.task.findUnique.mockResolvedValue(task);

            const forCreator = await service.getTask('t1', 'c1');
            expect(forCreator.otpStart).toBe('1111');

            const forWorker = await service.getTask('t1', 'w1');
            expect(forWorker.otpStart).toBeUndefined();
            expect(forWorker.otpEnd).toBeUndefined();
        });
    });

    describe('cancelTask', () => {
        it('cancels OPEN task', async () => {
            prisma.task.findUnique.mockResolvedValue({ id: 't1', creatorId: 'c1', status: TaskStatus.OPEN });
            prisma.task.update.mockResolvedValue({ id: 't1', status: TaskStatus.CANCELLED });

            const res = await service.cancelTask('t1', 'c1');
            expect(res.status).toBe(TaskStatus.CANCELLED);
        });

        it('throws NotFoundException when task does not exist', async () => {
            prisma.task.findUnique.mockResolvedValue(null);
            await expect(service.cancelTask('missing', 'c1')).rejects.toThrow(NotFoundException);
        });
    });
});
