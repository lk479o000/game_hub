import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { CloudStorageService } from './cloud-storage.service';
import { SyncDto } from './dto/sync.dto';

@ApiTags('CloudStorage')
@ApiBearerAuth('JWT')
@Controller('cloud-storage')
export class CloudStorageController {
  constructor(private readonly cloudStorageService: CloudStorageService) {}

  @Post('sync')
  @ApiOperation({ summary: '同步云存储数据' })
  sync(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: SyncDto,
  ) {
    return this.cloudStorageService.sync(userId, gameCode, dto);
  }

  @Get('keys')
  @ApiOperation({ summary: '获取云存储键名列表' })
  getKeys(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
  ) {
    return this.cloudStorageService.getKeys(userId, gameCode);
  }
}
