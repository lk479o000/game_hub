import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { DailyChallengeService } from './daily-challenge.service';
import { DailyResultDto } from './dto/daily-result.dto';

@ApiTags('DailyChallenge')
@ApiBearerAuth('JWT')
@Controller('daily-challenge')
export class DailyChallengeController {
  constructor(private readonly dailyChallengeService: DailyChallengeService) {}

  @Get()
  @ApiOperation({ summary: '获取今日每日挑战' })
  getToday(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.dailyChallengeService.getToday(gameCode, userId);
  }

  @Post('result')
  @ApiOperation({ summary: '提交每日挑战结果' })
  submitResult(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: DailyResultDto,
  ) {
    return this.dailyChallengeService.submitResult(gameCode, userId, dto);
  }

  @Post('claim')
  @ApiOperation({ summary: '领取每日挑战奖励' })
  claim(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.dailyChallengeService.claim(gameCode, userId);
  }
}
