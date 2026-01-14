import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { TasksModule } from './tasks/tasks.module';
import { LocationModule } from './location/location.module';
import { PaymentsModule } from './payments/payments.module';
import { LoggerModule } from './logger/logger.module';
import { KycModule } from './kyc/kyc.module';
import { NotificationsModule } from './notifications/notifications.module';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: '.env',
        }),
        ScheduleModule.forRoot(),
        LoggerModule,
        PrismaModule,
        AuthModule,
        TasksModule,
        LocationModule,
        PaymentsModule,
        KycModule,
        NotificationsModule,
    ],
    controllers: [],
    providers: [],
})
export class AppModule { }

