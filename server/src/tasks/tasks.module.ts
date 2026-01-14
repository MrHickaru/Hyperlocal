import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';
import { TasksCleanupService } from './tasks-cleanup.service';
import { PaymentsModule } from '../payments/payments.module';
import { LocationModule } from '../location/location.module';

@Module({
    imports: [PaymentsModule, LocationModule],
    controllers: [TasksController],
    providers: [TasksService, TasksCleanupService],
    exports: [TasksService],
})
export class TasksModule { }

