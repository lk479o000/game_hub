import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { RankService } from './rank.service';
import { RankQueryDto } from './dto/rank-query.dto';

@ApiTags('Rank')
@ApiBearerAuth('JWT')
@Controller('rank')
export class RankController {
  constructor(private readonly rankService: RankService) {}

  @Get(':rank_type')
  @ApiOperation({ summary: '获取排行榜（world/level/region/weekly/friend）' })
  getRank(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Param('rank_type') rankType: string,
    @Query() dto: RankQueryDto,
  ) {
    return this.rankService.getRank(gameCode, userId, rankType, dto);
  }
}
