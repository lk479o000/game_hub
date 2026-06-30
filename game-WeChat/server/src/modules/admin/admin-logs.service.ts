import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { PaginatedResult, PaginationDto } from '@common/dto/pagination.dto';
import { AuditLogService } from './audit-log.service';
import { ReplyFeedbackDto } from './dto/admin-logs.dto';

@Injectable()
export class AdminLogsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ============ Audit Logs ============

  async listAuditLogs(
    query: PaginationDto & {
      game_code?: string;
      operator_id?: string;
      target_type?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    const { page, pageSize, game_code, operator_id, target_type, start_date, end_date } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (operator_id) where.operatorId = operator_id;
    if (target_type) where.targetType = target_type;
    if (start_date || end_date) {
      where.createdAt = {};
      if (start_date) where.createdAt.gte = new Date(start_date);
      if (end_date) where.createdAt.lte = new Date(end_date);
    }

    const [list, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return new PaginatedResult(list, total, page, pageSize);
  }

  // ============ Content Audit Logs ============

  async listContentAuditLogs(
    query: PaginationDto & {
      game_code?: string;
      result_suggest?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    const { page, pageSize, game_code, result_suggest, start_date, end_date } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (result_suggest) where.resultSuggest = result_suggest;
    if (start_date || end_date) {
      where.createdAt = {};
      if (start_date) where.createdAt.gte = new Date(start_date);
      if (end_date) where.createdAt.lte = new Date(end_date);
    }

    const [list, total] = await Promise.all([
      this.prisma.contentAuditLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.contentAuditLog.count({ where }),
    ]);

    return new PaginatedResult(list, total, page, pageSize);
  }

  // ============ Behavior Logs ============

  async listBehaviorLogs(
    query: PaginationDto & {
      game_code?: string;
      event_name?: string;
      user_id?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    const { page, pageSize, game_code, event_name, user_id, start_date, end_date } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (event_name) where.eventName = event_name;
    if (user_id) where.userId = user_id;
    if (start_date || end_date) {
      where.eventTime = {};
      if (start_date) where.eventTime.gte = new Date(start_date);
      if (end_date) where.eventTime.lte = new Date(end_date);
    }

    const [list, total] = await Promise.all([
      this.prisma.behaviorLog.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { eventTime: 'desc' },
      }),
      this.prisma.behaviorLog.count({ where }),
    ]);

    return new PaginatedResult(
      list.map((l) => ({ ...l, logId: l.logId.toString() })),
      total,
      page,
      pageSize,
    );
  }

  // ============ Feedback ============

  async listFeedback(
    query: PaginationDto & {
      game_code?: string;
      status?: string;
      feedback_type?: string;
    },
  ) {
    const { page, pageSize, game_code, status, feedback_type } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (status) where.status = status;
    if (feedback_type) where.feedbackType = feedback_type;

    const [list, total] = await Promise.all([
      this.prisma.userFeedback.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.userFeedback.count({ where }),
    ]);

    return new PaginatedResult(list, total, page, pageSize);
  }

  async feedbackDetail(id: string) {
    const feedback = await this.prisma.userFeedback.findUnique({ where: { feedbackId: id } });
    if (!feedback) throwBiz(ErrorCode.NOT_FOUND, '反馈不存在');
    return feedback;
  }

  async replyFeedback(id: string, dto: ReplyFeedbackDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.userFeedback.findUnique({ where: { feedbackId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '反馈不存在');

    const feedback = await this.prisma.userFeedback.update({
      where: { feedbackId: id },
      data: {
        reply: dto.reply,
        repliedBy: operatorId,
        repliedAt: new Date(),
        status: dto.status || 'replied',
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'reply',
      'user_feedback',
      id,
      { status: before.status, reply: before.reply },
      { status: feedback.status, reply: feedback.reply },
      before.gameCode,
    );

    return feedback;
  }
}
