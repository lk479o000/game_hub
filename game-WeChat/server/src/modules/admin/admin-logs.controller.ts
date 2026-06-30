import { Body, Controller, Get, Param, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { PaginationDto } from '@common/dto/pagination.dto';
import { AdminLogsService } from './admin-logs.service';
import { ReplyFeedbackDto } from './dto/admin-logs.dto';

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/logs')
export class AdminLogsController {
  constructor(private readonly adminLogsService: AdminLogsService) {}

  @Get('audit')
  @ApiOperation({ summary: '审计日志列表' })
  async listAuditLogs(
    @Query() query: PaginationDto & {
      game_code?: string;
      operator_id?: string;
      target_type?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    return this.adminLogsService.listAuditLogs(query);
  }

  @Get('content-audit')
  @ApiOperation({ summary: '内容审核日志列表' })
  async listContentAuditLogs(
    @Query() query: PaginationDto & {
      game_code?: string;
      result_suggest?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    return this.adminLogsService.listContentAuditLogs(query);
  }

  @Get('behavior')
  @ApiOperation({ summary: '行为日志列表' })
  async listBehaviorLogs(
    @Query() query: PaginationDto & {
      game_code?: string;
      event_name?: string;
      user_id?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    return this.adminLogsService.listBehaviorLogs(query);
  }

  @Get('feedback')
  @ApiOperation({ summary: '反馈列表' })
  async listFeedback(
    @Query() query: PaginationDto & {
      game_code?: string;
      status?: string;
      feedback_type?: string;
    },
  ) {
    return this.adminLogsService.listFeedback(query);
  }

  @Get('feedback/:id')
  @ApiOperation({ summary: '反馈详情' })
  async feedbackDetail(@Param('id') id: string) {
    return this.adminLogsService.feedbackDetail(id);
  }

  @Put('feedback/:id/reply')
  @ApiOperation({ summary: '回复反馈' })
  async replyFeedback(
    @Param('id') id: string,
    @Body() dto: ReplyFeedbackDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminLogsService.replyFeedback(id, dto, user.adminId!, user.username!);
  }
}
