import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import appConfig from './config/app.config';
import { CommonModule } from './common/common.module';
import { PrismaModule } from './common/prisma/prisma.module';
import { RedisModule } from './common/redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { LevelModule } from './modules/level/level.module';
import { ItemsModule } from './modules/items/items.module';
import { AdsModule } from './modules/ads/ads.module';
import { PaymentModule } from './modules/payment/payment.module';
import { RankModule } from './modules/rank/rank.module';
import { EventsModule } from './modules/events/events.module';
import { ShareModule } from './modules/share/share.module';
import { DailyChallengeModule } from './modules/daily-challenge/daily-challenge.module';
import { SystemModule } from './modules/system/system.module';
import { ContentAuditModule } from './modules/content-audit/content-audit.module';
import { MessageModule } from './modules/message/message.module';
import { CustomerModule } from './modules/customer/customer.module';
import { ResourceModule } from './modules/resource/resource.module';
import { LiveModule } from './modules/live/live.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { FeedbackModule } from './modules/feedback/feedback.module';
import { CloudStorageModule } from './modules/cloud-storage/cloud-storage.module';
import { AdminModule } from './modules/admin/admin.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig],
      envFilePath: ['.env.local', '.env'],
    }),
    ScheduleModule.forRoot(),
    CommonModule,
    PrismaModule,
    RedisModule,
    AuthModule,
    UserModule,
    LevelModule,
    ItemsModule,
    AdsModule,
    PaymentModule,
    RankModule,
    EventsModule,
    ShareModule,
    DailyChallengeModule,
    SystemModule,
    ContentAuditModule,
    MessageModule,
    CustomerModule,
    ResourceModule,
    LiveModule,
    PrivacyModule,
    FeedbackModule,
    CloudStorageModule,
    AdminModule,
  ],
})
export class AppModule {}
