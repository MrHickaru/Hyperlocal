import { Module } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { WalletController } from './wallet.controller';
import { SettlementsService } from './settlements.service';
import { SettlementsController } from './settlements.controller';

@Module({
    controllers: [PaymentsController, WalletController, SettlementsController],
    providers: [PaymentsService, SettlementsService],
    exports: [PaymentsService, SettlementsService],
})
export class PaymentsModule { }


