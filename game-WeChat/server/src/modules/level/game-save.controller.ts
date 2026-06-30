import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { LevelService } from './level.service';
import { GameSaveDto } from './dto/game-save.dto';

@ApiTags('Level')
@ApiBearerAuth('JWT')
@Controller('game')
export class GameSaveController {
  constructor(private readonly levelService: LevelService) {}

  @Get('save')
  @ApiOperation({ summary: '获取游戏存档' })
  async getSave(@CurrentUserId() userId: string, @CurrentGameCode() gameCode: string) {
    return this.levelService.getGameSave(userId, gameCode);
  }

  @Post('save')
  @ApiOperation({ summary: '保存游戏存档' })
  async saveGame(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: GameSaveDto,
  ) {
    return this.levelService.saveGame(userId, gameCode, dto);
  }
}
