import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import { v4 as uuidv4 } from 'uuid';
import { CreateFeedbackDto } from './dto/create-feedback.dto';

@Injectable()
export class FeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 创建用户反馈
   */
  async create(userId: string, gameCode: string, dto: CreateFeedbackDto) {
    const feedbackId = uuidv4();
    await this.prisma.userFeedback.create({
      data: {
        feedbackId,
        gameCode,
        userId,
        feedbackType: dto.feedback_type,
        title: dto.title || null,
        content: dto.content,
        images: (dto.images ?? null) as any,
        contact: dto.contact || null,
        status: 'pending',
      },
    });
    return { feedback_id: feedbackId, status: 'submitted' };
  }

  /**
   * 获取用户反馈列表（分页）
   */
  async getList(userId: string, gameCode: string, page = 1, pageSize = 20) {
    const where = { gameCode, userId };
    const [list, total] = await Promise.all([
      this.prisma.userFeedback.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.userFeedback.count({ where }),
    ]);

    return {
      list: list.map((f) => ({
        feedback_id: f.feedbackId,
        feedback_type: f.feedbackType,
        title: f.title,
        status: f.status,
        created_at: f.createdAt,
      })),
      page,
      page_size: pageSize,
      total,
    };
  }

  /**
   * 获取反馈详情（含回复）
   */
  async getDetail(userId: string, gameCode: string, feedbackId: string) {
    const feedback = await this.prisma.userFeedback.findFirst({
      where: { feedbackId, gameCode, userId },
    });
    if (!feedback) {
      throwBiz(ErrorCode.NOT_FOUND, '反馈不存在');
    }

    const replies: any[] = [];
    if (feedback.reply) {
      replies.push({
        content: feedback.reply,
        replied_by: feedback.repliedBy,
        replied_at: feedback.repliedAt,
      });
    }

    return {
      feedback_id: feedback.feedbackId,
      feedback_type: feedback.feedbackType,
      title: feedback.title,
      content: feedback.content,
      images: feedback.images,
      contact: feedback.contact,
      status: feedback.status,
      created_at: feedback.createdAt,
      replies,
    };
  }
}
