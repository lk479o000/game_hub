import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { PaginatedResult, PaginationDto } from '@common/dto/pagination.dto';
import { AuditLogService } from './audit-log.service';
import { RefundOrderDto } from './dto/admin-orders.dto';

@Injectable()
export class AdminOrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(
    query: PaginationDto & {
      game_code?: string;
      status?: string;
      user_id?: string;
      start_date?: string;
      end_date?: string;
    },
  ) {
    const { page, pageSize, game_code, status, user_id, start_date, end_date } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (status) where.status = status;
    if (user_id) where.userId = user_id;
    if (start_date || end_date) {
      where.createdAt = {};
      if (start_date) where.createdAt.gte = new Date(start_date);
      if (end_date) where.createdAt.lte = new Date(end_date);
    }

    const [list, total] = await Promise.all([
      this.prisma.paymentOrder.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: { product: true },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.paymentOrder.count({ where }),
    ]);

    return new PaginatedResult(
      list.map((o) => this.formatOrder(o)),
      total,
      page,
      pageSize,
    );
  }

  async detail(id: string) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { orderId: id },
      include: { product: true, user: true },
    });
    if (!order) throwBiz(ErrorCode.NOT_FOUND, '订单不存在');
    return this.formatOrder(order);
  }

  async refund(id: string, dto: RefundOrderDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.paymentOrder.findUnique({ where: { orderId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '订单不存在');
    if (before.status !== 'paid' && before.status !== 'delivered') {
      throwBiz(ErrorCode.BAD_REQUEST, '当前订单状态不支持退款');
    }

    const order = await this.prisma.paymentOrder.update({
      where: { orderId: id },
      data: { status: 'refund' },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'refund',
      'payment_order',
      id,
      { status: before.status },
      { status: 'refund', reason: dto.reason },
      before.gameCode,
    );

    return this.formatOrder(order);
  }

  private formatOrder(o: any) {
    return {
      order_id: o.orderId,
      game_code: o.gameCode,
      user_id: o.userId,
      product_id: o.productId,
      product_name: o.product?.productName,
      pay_mode: o.payMode,
      amount: o.amount,
      amount_fen: o.amountFen,
      status: o.status,
      bill_no: o.billNo,
      transaction_id: o.transactionId,
      pay_channel: o.payChannel,
      paid_at: o.paidAt,
      delivered_at: o.deliveredAt,
      is_minor_checked: o.isMinorChecked,
      created_at: o.createdAt,
      updated_at: o.updatedAt,
    };
  }
}
