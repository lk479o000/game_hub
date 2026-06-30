import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { ShareService } from './share.service';
import { ShareRecordDto } from './dto/share-record.dto';

@ApiTags('Share')
@ApiBearerAuth('JWT')
@Controller('share')
export class ShareController {
  constructor(private readonly shareService: ShareService) {}

  @Get('config')
  @ApiOperation({ summary: '获取分享配置' })
  getConfig(
    @CurrentGameCode() gameCode: string,
    @Query('share_type') shareType: string,
  ) {
    return this.shareService.getConfig(gameCode, shareType);
  }

  @Post('record')
  @ApiOperation({ summary: '记录分享行为并发放奖励' })
  record(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: ShareRecordDto,
  ) {
    return this.shareService.record(gameCode, userId, dto);
  }
}
