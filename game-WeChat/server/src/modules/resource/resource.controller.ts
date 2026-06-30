import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';
import { ConfigService } from '@nestjs/config';
import { Public } from '@common/decorators/public.decorator';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { ResourceService } from './resource.service';
import { ReportResourceDto } from './dto/report-resource.dto';

class GetVersionQuery {
  @ApiPropertyOptional({ description: '资源类型' })
  @IsString()
  resource_type: string;

  @ApiPropertyOptional({ description: '资源名称' })
  @IsOptional()
  @IsString()
  resource_name?: string;

  @ApiPropertyOptional({ description: '游戏代码' })
  @IsOptional()
  @IsString()
  game_code?: string;
}

@ApiTags('Resource')
@ApiBearerAuth('JWT')
@Controller('resource')
export class ResourceController {
  constructor(
    private readonly resourceService: ResourceService,
    private readonly configService: ConfigService,
  ) {}

  @Public()
  @Get('version')
  @ApiOperation({ summary: '获取最新资源版本' })
  getVersion(@Query() query: GetVersionQuery) {
    const gameCode =
      query.game_code || this.configService.get<string>('business.defaultGameCode') || 'arrow-game';
    return this.resourceService.getVersion(gameCode, query.resource_type, query.resource_name);
  }

  @Post('report')
  @ApiOperation({ summary: '上报资源下载/更新结果' })
  report(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: ReportResourceDto,
  ) {
    return this.resourceService.report(userId, gameCode, dto);
  }
}
