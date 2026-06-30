import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { Public } from '@common/decorators/public.decorator';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { SystemService } from './system.service';
import { TrackDto } from './dto/track.dto';

class ConfigQuery {
  @ApiPropertyOptional({ description: '游戏代码' })
  @IsOptional()
  @IsString()
  game_code?: string;
}

@ApiTags('System')
@ApiBearerAuth('JWT')
@Controller('system')
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get('config')
  @ApiOperation({ summary: '获取客户端配置（版本/公告/维护状态）' })
  getConfig(@Query() query: ConfigQuery) {
    const gameCode =
      query.game_code || this.configService.get<string>('business.defaultGameCode') || 'arrow-game';
    return this.systemService.getConfig(gameCode);
  }

  @Post('track')
  @ApiOperation({ summary: '埋点上报' })
  track(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: TrackDto,
  ) {
    return this.systemService.track(userId, gameCode, dto);
  }

  @Get('gray-config')
  @ApiOperation({ summary: '获取灰度配置' })
  getGrayConfig(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
  ) {
    return this.systemService.getGrayConfig(userId, gameCode);
  }
}
