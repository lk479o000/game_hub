import { Body, Controller, Get, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentGameCode, CurrentUserId } from '@common/decorators/current-user.decorator';
import { MessageService } from './message.service';
import { SubscribeDto } from './dto/subscribe.dto';
import { SendMessageDto } from './dto/send-message.dto';

@ApiTags('Message')
@ApiBearerAuth('JWT')
@Controller('message')
export class MessageController {
  constructor(private readonly messageService: MessageService) {}

  @Get('templates')
  @ApiOperation({ summary: '获取订阅消息模板列表' })
  getTemplates(@CurrentGameCode() gameCode: string) {
    return this.messageService.getTemplates(gameCode);
  }

  @Post('subscribe')
  @ApiOperation({ summary: '订阅消息模板' })
  subscribe(
    @CurrentUserId() userId: string,
    @CurrentGameCode() gameCode: string,
    @Body() dto: SubscribeDto,
  ) {
    return this.messageService.subscribe(userId, gameCode, dto);
  }

  @Post('send')
  @ApiOperation({ summary: '发送订阅消息' })
  send(
    @CurrentGameCode() gameCode: string,
    @Body() dto: SendMessageDto,
  ) {
    return this.messageService.send(gameCode, dto);
  }
}
