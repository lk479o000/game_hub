import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { FeedbackService } from './feedback.service';
import { CreateFeedbackDto } from './dto/create-feedback.dto';

class FeedbackListQuery {
  @ApiPropertyOptional({ description: '页码', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ description: '每页数量', default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page_size?: number;
}

@ApiTags('Feedback')
@ApiBearerAuth('JWT')
@Controller('feedback')
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  @Post()
  @ApiOperation({ summary: '创建用户反馈' })
  create(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: CreateFeedbackDto,
  ) {
    return this.feedbackService.create(userId, gameCode, dto);
  }

  @Get('list')
  @ApiOperation({ summary: '获取用户反馈列表' })
  getList(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Query() query: FeedbackListQuery,
  ) {
    return this.feedbackService.getList(userId, gameCode, query.page || 1, query.page_size || 20);
  }

  @Get(':feedback_id')
  @ApiOperation({ summary: '获取反馈详情' })
  getDetail(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Param('feedback_id') feedbackId: string,
  ) {
    return this.feedbackService.getDetail(userId, gameCode, feedbackId);
  }
}
