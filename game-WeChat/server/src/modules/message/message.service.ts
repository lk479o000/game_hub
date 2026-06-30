import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { SubscribeDto } from './dto/subscribe.dto';
import { SendMessageDto } from './dto/send-message.dto';

@Injectable()
export class MessageService {
  private readonly logger = new Logger(MessageService.name);
  private readonly appid: string;
  private readonly secret: string;
  private readonly accessTokenKey = 'global:wx_access_token';
  private readonly tokenTtl = 7000;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {
    this.appid = this.configService.get<string>('wx.appid') || '';
    this.secret = this.configService.get<string>('wx.secret') || '';
  }

  /**
   * 获取已启用的订阅消息模板列表
   */
  async getTemplates(gameCode: string) {
    const templates = await this.prisma.subscribeTemplate.findMany({
      where: { gameCode, isEnabled: 1 },
    });
    return {
      templates: templates.map((t) => ({
        template_id: t.templateId,
        title: t.templateName,
        type: t.isLongTerm === 1 ? 'long_term' : 'one_time',
        content: t.scene,
      })),
    };
  }

  /**
   * 订阅消息：累加 remaining_count 与 total_subscribed
   */
  async subscribe(userId: string, gameCode: string, dto: SubscribeDto) {
    const template = await this.prisma.subscribeTemplate.findFirst({
      where: { gameCode, templateId: dto.template_id, isEnabled: 1 },
    });
    if (!template) {
      throwBiz(ErrorCode.NOT_FOUND, '订阅模板不存在');
    }

    const existing = await this.prisma.subscribeRecord.findFirst({
      where: { gameCode, userId, templateId: dto.template_id },
    });

    if (existing) {
      const updated = await this.prisma.subscribeRecord.update({
        where: { id: existing.id },
        data: {
          remainingCount: { increment: dto.subscribe_count },
          totalSubscribed: { increment: dto.subscribe_count },
          lastSubscribedAt: dayjs().toDate(),
        },
      });
      return { template_id: dto.template_id, remaining_count: updated.remainingCount };
    }

    const created = await this.prisma.subscribeRecord.create({
      data: {
        id: uuidv4(),
        gameCode,
        userId,
        templateId: dto.template_id,
        remainingCount: dto.subscribe_count,
        totalSubscribed: dto.subscribe_count,
        lastSubscribedAt: dayjs().toDate(),
      },
    });
    return { template_id: dto.template_id, remaining_count: created.remainingCount };
  }

  /**
   * 发送订阅消息：校验剩余次数 -> 调用微信 API -> 写记录 -> 扣减次数
   */
  async send(gameCode: string, dto: SendMessageDto) {
    const record = await this.prisma.subscribeRecord.findFirst({
      where: { gameCode, userId: dto.user_id, templateId: dto.template_id },
    });
    if (!record || record.remainingCount <= 0) {
      throwBiz(ErrorCode.SUBSCRIBE_INSUFFICIENT, '订阅消息次数不足');
    }

    const messageId = uuidv4();
    const sendResult = await this.callSubscribeMessageSend(dto).catch((err) => {
      this.logger.error(`订阅消息发送失败: ${err.message}`);
      return { success: false, msg_id: null, error: err.message };
    });

    const status = sendResult.success ? 'sent' : 'failed';
    await this.prisma.subscribeMessage.create({
      data: {
        messageId,
        gameCode,
        userId: dto.user_id,
        templateId: dto.template_id,
        sendStatus: status,
        content: dto.content as any,
        page: dto.page || null,
        errorMsg: sendResult.success ? null : sendResult.error,
        sentAt: sendResult.success ? dayjs().toDate() : null,
      },
    });

    if (sendResult.success) {
      await this.prisma.subscribeRecord.update({
        where: { id: record.id },
        data: { remainingCount: { decrement: 1 } },
      });
    } else {
      throwBiz(ErrorCode.SUBSCRIBE_SEND_FAILED, '订阅消息发送失败');
    }

    return { msg_id: messageId, status };
  }

  private isDevMode(): boolean {
    return !this.appid || !this.secret;
  }

  private async getAccessToken(): Promise<string> {
    const cached = await this.redis.get(this.accessTokenKey);
    if (cached) return cached;

    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${this.appid}&secret=${this.secret}`;
    const { data } = await axios.get(url);
    if (data.errcode) {
      throw new Error(`获取 access_token 失败: ${data.errmsg}`);
    }
    const token = data.access_token as string;
    await this.redis.set(this.accessTokenKey, token, this.tokenTtl);
    return token;
  }

  /**
   * 调用微信 subscribeMessage.send；开发模式直接 mock 成功
   */
  private async callSubscribeMessageSend(
    dto: SendMessageDto,
  ): Promise<{ success: boolean; msg_id: string | null; error?: string }> {
    if (this.isDevMode()) {
      return { success: true, msg_id: `dev_${Date.now()}` };
    }
    const token = await this.getAccessToken();
    const url = `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${token}`;
    const { data } = await axios.post(url, {
      touser: dto.user_id,
      template_id: dto.template_id,
      page: dto.page || '',
      data: dto.content,
    });
    if (data.errcode) {
      return { success: false, msg_id: null, error: data.errmsg };
    }
    return { success: true, msg_id: data.msgid || null };
  }
}
