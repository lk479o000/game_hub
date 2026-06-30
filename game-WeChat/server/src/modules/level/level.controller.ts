import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { LevelService } from './level.service';
import { LevelResultDto } from './dto/level-result.dto';

@ApiTags('Level')
@ApiBearerAuth('JWT')
@Controller('levels')
export class LevelController {
  constructor(private readonly levelService: LevelService) {}

  @Get()
  @ApiOperation({ summary: '获取关卡列表' })
  async getLevels(@CurrentUserId() userId: string, @CurrentGameCode() gameCode: string) {
    return this.levelService.getLevelList(userId, gameCode);
  }

  @Get(':level_id')
  @ApiOperation({ summary: '获取关卡配置' })
  async getLevel(
    @Param('level_id') levelId: string,
    @CurrentGameCode() gameCode: string,
  ) {
    return this.levelService.getLevelConfig(levelId, gameCode);
  }

  @Post(':level_id/result')
  @ApiOperation({ summary: '提交关卡结果' })
  async submitResult(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Param('level_id') levelId: string,
    @Body() dto: LevelResultDto,
  ) {
    return this.levelService.submitLevelResult(userId, gameCode, levelId, dto);
  }
}
