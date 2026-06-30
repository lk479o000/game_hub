import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { EventsService } from './events.service';
import { TriggerEventDto } from './dto/trigger-event.dto';

@ApiTags('Events')
@ApiBearerAuth('JWT')
@Controller()
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post('events/trigger')
  @ApiOperation({ summary: '触发事件（更新任务/成就进度）' })
  trigger(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Body() dto: TriggerEventDto,
  ) {
    return this.eventsService.trigger(gameCode, userId, dto);
  }

  @Get('tasks')
  @ApiOperation({ summary: '获取任务列表' })
  getTasks(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.eventsService.getTasks(gameCode, userId);
  }

  @Post('tasks/:task_id/claim')
  @ApiOperation({ summary: '领取任务奖励' })
  claimTask(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
    @Param('task_id') taskId: string,
  ) {
    return this.eventsService.claimTask(gameCode, userId, taskId);
  }

  @Get('achievements')
  @ApiOperation({ summary: '获取成就列表' })
  getAchievements(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.eventsService.getAchievements(gameCode, userId);
  }

  @Post('checkin')
  @ApiOperation({ summary: '每日签到' })
  checkin(
    @CurrentGameCode() gameCode: string,
    @CurrentUserId() userId: string,
  ) {
    return this.eventsService.checkin(gameCode, userId);
  }
}
