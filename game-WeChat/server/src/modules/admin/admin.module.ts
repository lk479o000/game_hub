import { Module } from '@nestjs/common';
import { ItemsModule } from '../items/items.module';
import { AuditLogService } from './audit-log.service';
import { AdminAuthController } from './admin-auth.controller';
import { AdminAuthService } from './admin-auth.service';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AdminGameUsersController } from './admin-game-users.controller';
import { AdminGameUsersService } from './admin-game-users.service';
import { AdminLevelsController } from './admin-levels.controller';
import { AdminLevelsService } from './admin-levels.service';
import { AdminItemsController } from './admin-items.controller';
import { AdminItemsService } from './admin-items.service';
import { AdminOrdersController } from './admin-orders.controller';
import { AdminOrdersService } from './admin-orders.service';
import { AdminAdsController } from './admin-ads.controller';
import { AdminAdsService } from './admin-ads.service';
import { AdminTasksController } from './admin-tasks.controller';
import { AdminTasksService } from './admin-tasks.service';
import { AdminOperationsController } from './admin-operations.controller';
import { AdminOperationsService } from './admin-operations.service';
import { AdminLogsController } from './admin-logs.controller';
import { AdminLogsService } from './admin-logs.service';

@Module({
  imports: [ItemsModule],
  controllers: [
    AdminAuthController,
    AdminUsersController,
    AdminGameUsersController,
    AdminLevelsController,
    AdminItemsController,
    AdminOrdersController,
    AdminAdsController,
    AdminTasksController,
    AdminOperationsController,
    AdminLogsController,
  ],
  providers: [
    AuditLogService,
    AdminAuthService,
    AdminUsersService,
    AdminGameUsersService,
    AdminLevelsService,
    AdminItemsService,
    AdminOrdersService,
    AdminAdsService,
    AdminTasksService,
    AdminOperationsService,
    AdminLogsService,
  ],
})
export class AdminModule {}
