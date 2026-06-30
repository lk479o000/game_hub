import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { CreateSessionDto } from './dto/create-session.dto';
import { CreateMessageDto } from './dto/create-message.dto';

@Injectable()
export class CustomerService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 创建客服会话（有效期 48h）
   */
  async createSession(userId: string, gameCode: string, dto: CreateSessionDto) {
    const sessionId = uuidv4();
    const expireAt = dayjs().add(48, 'hour').toDate();

    await this.prisma.customerSession.create({
      data: {
        sessionId,
        gameCode,
        userId,
        status: 'open',
        windowExpireTime: expireAt,
      },
    });

    return { session_id: sessionId, expire_at: expireAt };
  }

  /**
   * 获取客服消息列表（分页）
   */
  async getMessages(
    userId: string,
    gameCode: string,
    sessionId?: string,
    page = 1,
    pageSize = 20,
  ) {
    let sid = sessionId;
    if (!sid) {
      const latest = await this.prisma.customerSession.findFirst({
        where: { gameCode, userId, status: 'open' },
        orderBy: { createdAt: 'desc' },
      });
      sid = latest?.sessionId;
    }

    const where = sid ? { sessionId: sid } : { messageId: '__none__' };
    const [list, total] = await Promise.all([
      this.prisma.customerMessage.findMany({
        where,
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.customerMessage.count({ where }),
    ]);

    return {
      list: list.map((m) => ({
        message_id: m.messageId,
        session_id: m.sessionId,
        direction: m.direction,
        msg_type: m.msgType,
        content: m.content,
        created_at: m.createdAt,
      })),
      page,
      page_size: pageSize,
      total,
    };
  }

  /**
   * 用户发送客服消息
   */
  async createMessage(userId: string, gameCode: string, dto: CreateMessageDto) {
    const session = await this.prisma.customerSession.findFirst({
      where: { sessionId: dto.session_id, gameCode, userId },
    });
    if (!session) {
      throwBiz(ErrorCode.NOT_FOUND, '客服会话不存在');
    }
    if (session.status !== 'open' || (session.windowExpireTime && dayjs().isAfter(dayjs(session.windowExpireTime)))) {
      throwBiz(ErrorCode.BAD_REQUEST, '客服会话已过期');
    }

    const messageId = uuidv4();
    await this.prisma.customerMessage.create({
      data: {
        messageId,
        gameCode,
        sessionId: dto.session_id,
        userId,
        direction: 'user_to_cs',
        msgType: dto.msg_type || 'text',
        content: dto.content,
      },
    });

    return { msg_id: messageId, status: 'sent' };
  }
}
