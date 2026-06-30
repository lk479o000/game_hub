import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { LiveService } from './live.service';
import { ReportTaskDto } from './dto/report-task.dto';

@ApiTags('Live')
@ApiBearerAuth('JWT')
@Controller('live')
export class LiveController {
  constructor(private readonly liveService: LiveService) {}

  @Get('tasks')
  @ApiOperation({ summary: '获取直播任务列表' })
  getTasks(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
  ) {
    return this.liveService.getTasks(userId, gameCode);
  }

  @Post('task/:task_id/report')
  @ApiOperation({ summary: '上报直播任务进度' })
  reportTask(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Param('task_id') taskId: string,
    @Body() dto: ReportTaskDto,
  ) {
    return this.liveService.reportTask(userId, gameCode, taskId, dto);
  }

  @Post('task/:task_id/claim')
  @ApiOperation({ summary: '领取直播任务奖励' })
  claimTask(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Param('task_id') taskId: string,
  ) {
    return this.liveService.claimTask(userId, gameCode, taskId);
  }
}
