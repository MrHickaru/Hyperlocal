import { Controller, Post, Body, UseGuards, Req } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';

/**
 * NotificationsController - FCM Token Registration
 * 
 * Endpoints for mobile clients to register their push notification tokens.
 */
@Controller('notifications')
export class NotificationsController {
    constructor(private readonly notificationsService: NotificationsService) { }

    /**
     * Register the device's FCM token for push notifications
     */
    @Post('register-token')
    @UseGuards(JwtAuthGuard)
    async registerToken(
        @Body() body: { token: string },
        @Req() req: any,
    ) {
        const userId = req.user?.id;

        if (!userId || !body.token) {
            return { success: false, message: 'Missing user or token' };
        }

        await this.notificationsService.registerToken(userId, body.token);

        return {
            success: true,
            message: 'Push notification token registered',
        };
    }
}
