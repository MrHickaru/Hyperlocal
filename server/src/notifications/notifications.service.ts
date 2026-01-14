import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import * as admin from 'firebase-admin';

/**
 * NotificationsService - Handle FCM Push Notifications
 * 
 * Features:
 * - Register device tokens
 * - Send push notifications to individual users
 * - Send notifications to multiple users (broadcast)
 */
@Injectable()
export class NotificationsService implements OnModuleInit {
    private readonly logger = new Logger(NotificationsService.name);
    private isInitialized = false;

    constructor(
        private prisma: PrismaService,
        private config: ConfigService,
    ) { }

    async onModuleInit() {
        // Initialize Firebase Admin SDK
        const serviceAccountPath = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT_PATH');
        const serviceAccountJson = this.config.get<string>('FIREBASE_SERVICE_ACCOUNT');

        let serviceAccount: any;

        try {
            if (serviceAccountJson) {
                // Load from JSON string (Ideal for Railway/Env vars)
                serviceAccount = JSON.parse(serviceAccountJson);
            } else if (serviceAccountPath) {
                // Load from local file path
                serviceAccount = require(serviceAccountPath);
            }

            if (serviceAccount) {
                admin.initializeApp({
                    credential: admin.credential.cert(serviceAccount),
                });
                this.isInitialized = true;
                this.logger.log('🔔 Firebase Admin SDK initialized');
            } else {
                this.logger.warn('🔔 Firebase not configured - running in MOCK mode');
                this.logger.warn('   Add FIREBASE_SERVICE_ACCOUNT (JSON) or FIREBASE_SERVICE_ACCOUNT_PATH to enable');
            }
        } catch (error) {
            this.logger.error('🔔 Firebase initialization failed:', error);
            this.logger.warn('🔔 Running in MOCK mode');
        }
    }

    /**
     * Register or update a user's FCM token
     */
    async registerToken(userId: string, fcmToken: string): Promise<void> {
        await this.prisma.user.update({
            where: { id: userId },
            data: { fcmToken },
        });
        this.logger.log(`Registered FCM token for user ${userId}`);
    }

    /**
     * Send a push notification to a specific user
     */
    async sendToUser(
        userId: string,
        notification: { title: string; body: string },
        data?: Record<string, string>,
    ): Promise<boolean> {
        const user = await this.prisma.user.findUnique({
            where: { id: userId },
            select: { fcmToken: true },
        });

        if (!user?.fcmToken) {
            this.logger.warn(`No FCM token for user ${userId}`);
            return false;
        }

        return this.sendToToken(user.fcmToken, notification, data);
    }

    /**
     * Send a push notification to a specific FCM token
     */
    async sendToToken(
        token: string,
        notification: { title: string; body: string },
        data?: Record<string, string>,
    ): Promise<boolean> {
        if (!this.isInitialized) {
            this.logger.log(`[MOCK] Push notification: ${notification.title} - ${notification.body}`);
            return true;
        }

        try {
            const message: admin.messaging.Message = {
                token,
                notification: {
                    title: notification.title,
                    body: notification.body,
                },
                data: data || {},
                android: {
                    priority: 'high',
                    notification: {
                        sound: 'default',
                        channelId: 'default',
                    },
                },
                apns: {
                    payload: {
                        aps: {
                            sound: 'default',
                            badge: 1,
                        },
                    },
                },
            };

            const response = await admin.messaging().send(message);
            this.logger.log(`Push notification sent: ${response}`);
            return true;
        } catch (error: any) {
            this.logger.error(`Failed to send push notification: ${error.message}`);
            return false;
        }
    }

    /**
     * Send notifications to multiple users
     */
    async sendToUsers(
        userIds: string[],
        notification: { title: string; body: string },
        data?: Record<string, string>,
    ): Promise<number> {
        let successCount = 0;
        for (const userId of userIds) {
            const success = await this.sendToUser(userId, notification, data);
            if (success) successCount++;
        }
        return successCount;
    }

    /**
     * 🔥 GEOFENCED BLAST - Notify all nearby workers about a new task
     * 
     * This is the core value proposition for workers:
     * "New task for ₹250 nearby!" wakes them up even if app is killed.
     * 
     * @param nearbyWorkerIds - Array of user IDs from LocationService.findNearbyWorkers()
     * @param taskTitle - Title of the new task
     * @param amount - Payment amount in rupees
     * @param taskId - ID for deep linking
     */
    async notifyNearbyWorkers(
        nearbyWorkerIds: string[],
        taskTitle: string,
        amount: number,
        taskId: string,
    ): Promise<{ sent: number; failed: number }> {
        if (nearbyWorkerIds.length === 0) {
            this.logger.log('No nearby workers to notify');
            return { sent: 0, failed: 0 };
        }

        // Resolve FCM tokens for all nearby workers
        const users = await this.prisma.user.findMany({
            where: {
                id: { in: nearbyWorkerIds },
                fcmToken: { not: null },
            },
            select: { id: true, fcmToken: true },
        });

        const tokens = users
            .filter(u => u.fcmToken)
            .map(u => u.fcmToken as string);

        if (tokens.length === 0) {
            this.logger.warn('No FCM tokens found for nearby workers');
            return { sent: 0, failed: nearbyWorkerIds.length };
        }

        this.logger.log(`Sending geofenced blast to ${tokens.length} workers for task: ${taskTitle}`);

        if (!this.isInitialized) {
            // Mock mode - simulate success
            this.logger.log(`[MOCK] Geofenced blast: "💼 New task: ${taskTitle} - ₹${amount}" to ${tokens.length} workers`);
            return { sent: tokens.length, failed: 0 };
        }

        // Production: Use sendEachForMulticast for efficient batch sending
        try {
            const message: admin.messaging.MulticastMessage = {
                tokens,
                notification: {
                    title: '💼 New Task Nearby!',
                    body: `${taskTitle} - ₹${amount}`,
                },
                data: {
                    type: 'NEW_TASK_NEARBY',
                    taskId,
                    amount: amount.toString(),
                },
                android: {
                    priority: 'high',
                    notification: {
                        sound: 'default',
                        channelId: 'new_tasks',
                        clickAction: 'OPEN_TASK',
                    },
                },
                apns: {
                    payload: {
                        aps: {
                            sound: 'default',
                            badge: 1,
                            'content-available': 1,
                        },
                    },
                },
            };

            const response = await admin.messaging().sendEachForMulticast(message);

            this.logger.log(`Geofenced blast result: ${response.successCount} sent, ${response.failureCount} failed`);

            return {
                sent: response.successCount,
                failed: response.failureCount,
            };
        } catch (error: any) {
            this.logger.error(`Geofenced blast failed: ${error.message}`);
            return { sent: 0, failed: tokens.length };
        }
    }

    // ========== Task Notification Helpers ==========

    /**
     * Notify customer that a worker accepted their task
     */
    async notifyTaskAccepted(customerId: string, workerName: string, taskTitle: string): Promise<void> {
        await this.sendToUser(customerId, {
            title: '✅ Task Accepted!',
            body: `${workerName} has accepted your task: "${taskTitle}"`,
        }, { type: 'TASK_ACCEPTED' });
    }

    /**
     * Notify customer that worker is on the way
     */
    async notifyWorkerOnTheWay(customerId: string, workerName: string): Promise<void> {
        await this.sendToUser(customerId, {
            title: '🚗 Worker On The Way',
            body: `${workerName} is heading to your location`,
        }, { type: 'WORKER_EN_ROUTE' });
    }

    /**
     * Notify customer that worker has arrived
     */
    async notifyWorkerArrived(customerId: string, workerName: string): Promise<void> {
        await this.sendToUser(customerId, {
            title: '📍 Worker Arrived',
            body: `${workerName} has arrived at your location`,
        }, { type: 'WORKER_ARRIVED' });
    }

    /**
     * Notify both parties that the task is complete
     */
    async notifyTaskCompleted(customerId: string, workerId: string, taskTitle: string, amount: number): Promise<void> {
        await this.sendToUser(customerId, {
            title: '🎉 Task Completed!',
            body: `Your task "${taskTitle}" has been completed`,
        }, { type: 'TASK_COMPLETED' });

        await this.sendToUser(workerId, {
            title: '💰 Payment Received!',
            body: `You earned ₹${(amount * 0.9).toFixed(0)} for "${taskTitle}"`,
        }, { type: 'PAYMENT_RECEIVED' });
    }
}
