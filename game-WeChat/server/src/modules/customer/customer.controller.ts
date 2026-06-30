import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { CustomerService } from './customer.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { CreateMessageDto } from './dto/create-message.dto';

class GetMessagesQuery {
  @ApiPropertyOptional({ description: '会话 ID' })
  @IsOptional()
  @IsString()
  session_id?: string;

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

@ApiTags('Customer')
@ApiBearerAuth('JWT')
@Controller('customer')
export class CustomerController {
  constructor(private readonly customerService: CustomerService) {}

  @Post('session')
  @ApiOperation({ summary: '创建客服会话' })
  createSession(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: CreateSessionDto,
  ) {
    return this.customerService.createSession(userId, gameCode, dto);
  }

  @Get('messages')
  @ApiOperation({ summary: '获取客服消息列表' })
  getMessages(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Query() query: GetMessagesQuery,
  ) {
    return this.customerService.getMessages(
      userId,
      gameCode,
      query.session_id,
      query.page || 1,
      query.page_size || 20,
    );
  }

  @Post('message')
  @ApiOperation({ summary: '发送客服消息' })
  createMessage(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: CreateMessageDto,
  ) {
    return this.customerService.createMessage(userId, gameCode, dto);
  }
}
