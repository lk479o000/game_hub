import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { ContentAuditService } from './content-audit.service';
import { AuditTextDto } from './dto/audit-text.dto';
import { AuditImageDto } from './dto/audit-image.dto';
import { AuditMediaDto } from './dto/audit-media.dto';

@ApiTags('ContentAudit')
@ApiBearerAuth('JWT')
@Controller('content/audit')
export class ContentAuditController {
  constructor(private readonly contentAuditService: ContentAuditService) {}

  @Post('text')
  @ApiOperation({ summary: '文本内容审核' })
  auditText(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: AuditTextDto,
  ) {
    return this.contentAuditService.auditText(userId, gameCode, dto);
  }

  @Post('image')
  @ApiOperation({ summary: '图片内容审核' })
  auditImage(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: AuditImageDto,
  ) {
    return this.contentAuditService.auditImage(userId, gameCode, dto);
  }

  @Post('media')
  @ApiOperation({ summary: '音视频异步审核' })
  auditMedia(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: AuditMediaDto,
  ) {
    return this.contentAuditService.auditMedia(userId, gameCode, dto);
  }

  @Get('result/:trace_id')
  @ApiOperation({ summary: '查询异步审核结果' })
  getResult(
    @CurrentGameCode() gameCode: string,
    @Param('trace_id') traceId: string,
  ) {
    return this.contentAuditService.getResult(gameCode, traceId);
  }
}
