import { Module } from '@nestjs/common';
import { ContentAuditController } from './content-audit.controller';
import { ContentAuditService } from './content-audit.service';
import { WxContentService } from './wx-content.service';

@Module({
  controllers: [ContentAuditController],
  providers: [ContentAuditService, WxContentService],
  exports: [ContentAuditService, WxContentService],
})
export class ContentAuditModule {}
