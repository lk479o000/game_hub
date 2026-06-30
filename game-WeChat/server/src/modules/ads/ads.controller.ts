import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { AdsService } from './ads.service';
import { AdsStartDto } from './dto/ads-start.dto';
import { AdsRewardDto } from './dto/ads-reward.dto';

@ApiTags('Ads')
@ApiBearerAuth('JWT')
@Controller('ads')
export class AdsController {
  constructor(private readonly adsService: AdsService) {}

  @Get('config')
  @ApiOperation({ summary: '获取当前游戏的广告位配置' })
  getConfig(@CurrentGameCode() gameCode: string) {
    return this.adsService.getConfig(gameCode);
  }

  @Post('start')
  @ApiOperation({ summary: '开始广告会话' })
  start(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: AdsStartDto,
  ) {
    return this.adsService.startSession(gameCode, userId, dto);
  }

  @Post('reward')
  @ApiOperation({ summary: '领取广告奖励' })
  reward(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: AdsRewardDto,
  ) {
    return this.adsService.reward(gameCode, userId, dto);
  }
}
