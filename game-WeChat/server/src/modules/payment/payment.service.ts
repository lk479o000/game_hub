import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { CryptoUtil } from '@common/utils/crypto.util';
import { ItemsService } from '../items/items.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { CreateOrderDto } from './dto/create-order.dto';
import { PaymentNotifyDto } from './dto/payment-notify.dto';
import { MinorCheckDto } from './dto/minor-check.dto';

interface RewardItem {
  item_id: string;
  quantity: number;
}

interface AgeLimit {
  single: number; // 单笔限额（元），-1 表示不限
  monthly: number; // 月累计限额（元），-1 表示不限
}

const AGE_LIMITS: Record<string, AgeLimit> = {
  under_8: { single: 0, monthly: 0 },
  '8_15': { single: 50, monthly: 200 },
  '16_17': { single: 100, monthly: 400 },
  adult: { single: -1, monthly: -1 },
};

@Injectable()
export class PaymentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly itemsService: ItemsService,
    private readonly configService: ConfigService,
  ) {}

  private isDev(): boolean {
    return this.configService.get<string>('app.env') !== 'production';
  }

  async createOrder(gameCode: string, userId: string, dto: CreateOrderDto) {
    // 1. 校验商品
    const product = await this.prisma.product.findUnique({
      where: { gameCode_productId: { gameCode, productId: dto.product_id } },
    });
    if (!product || product.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '商品不存在或已下架');
    }

    // 2. 幂等校验
    const idemSetKey = `${gameCode}:u:${userId}:orders:idem`;
    const isUsed = await this.redis.sismember(idemSetKey, dto.idempotent_key);
    if (isUsed) {
      throwBiz(ErrorCode.ORDER_CREATE_FAILED, '请勿重复下单');
    }

    // 3. 创建订单
    const orderId = uuidv4();
    const billNo = `${gameCode}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const payMode = dto.pay_mode || product.payMode;

    const order = await this.prisma.paymentOrder.create({
      data: {
        orderId,
        gameCode,
        userId,
        productId: dto.product_id,
        payMode,
        amount: product.price,
        amountFen: product.amountFen,
        status: 'pending',
        idempotentKey: dto.idempotent_key,
        billNo,
      },
    });

    await this.redis.sadd(idemSetKey, dto.idempotent_key);

    // 4. 生成支付参数
    const ts = Math.floor(Date.now() / 1000);
    const offerId = this.configService.get<string>('wx.midasOfferId') || '';
    const signature = this.isDev()
      ? CryptoUtil.randomToken(16)
      : CryptoUtil.hmacSha256(`${billNo}|${ts}|${offerId}`, this.configService.get<string>('wx.midasAppKey') || '');

    return {
      order_id: order.orderId,
      status: order.status,
      midas_pay_params: {
        mode: payMode,
        bill_no: billNo,
        signature,
        offer_id: offerId,
        ts,
        zone_id: '1',
        pf: 'mp',
      },
    };
  }

  async getOrder(gameCode: string, userId: string, orderId: string) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { orderId },
    });
    if (!order || order.gameCode !== gameCode || order.userId !== userId) {
      throwBiz(ErrorCode.NOT_FOUND, '订单不存在');
    }
    return order;
  }

  async getBalance(gameCode: string, userId: string) {
    const userItem = await this.prisma.userItem.findUnique({
      where: { gameCode_userId_itemId: { gameCode, userId, itemId: 'coin' } },
    });
    const balance = userItem?.quantity ?? 0;
    const balanceRefreshToken = CryptoUtil.randomToken(16);
    return {
      balance,
      first_save: 0,
      save_amt: 0,
      balance_refresh_token: balanceRefreshToken,
    };
  }

  async notify(dto: PaymentNotifyDto) {
    // 1. 签名校验（dev 跳过）
    if (!this.isDev()) {
      const appKey = this.configService.get<string>('wx.midasAppKey') || '';
      const expectedSig = CryptoUtil.hmacSha256(`${dto.bill_no}|${dto.user_id}`, appKey);
      if (expectedSig !== dto.signature) {
        throwBiz(ErrorCode.MIDAS_SIGN_FAILED);
      }
    }

    // 2. 查找订单
    const order = await this.prisma.paymentOrder.findFirst({
      where: { billNo: dto.bill_no },
    });
    if (!order) {
      throwBiz(ErrorCode.MIDAS_ORDER_MISSING);
    }

    // 3. 幂等：已发货直接返回成功
    if (order.status === 'delivered' || order.status === 'completed') {
      return { bill_no: dto.bill_no, delivered: true };
    }

    // 4. 分布式锁发货
    const lockKey = `${order.gameCode}:payment:deliver:${order.orderId}`;
    const lockToken = uuidv4();
    const locked = await this.redis.acquireLock(lockKey, 60, lockToken);
    if (!locked) {
      throwBiz(ErrorCode.PAY_CALLBACK_ERROR, '正在处理中，请勿重复回调');
    }

    try {
      // 重新查询订单状态
      const fresh = await this.prisma.paymentOrder.findUnique({
        where: { orderId: order.orderId },
      });
      if (!fresh) throwBiz(ErrorCode.MIDAS_ORDER_MISSING);
      if (fresh.status === 'delivered' || fresh.status === 'completed') {
        return { bill_no: dto.bill_no, delivered: true };
      }

      // 5. 更新订单为已支付
      await this.prisma.paymentOrder.update({
        where: { orderId: order.orderId },
        data: {
          status: 'paid',
          paidAt: new Date(),
          notifyResponse: JSON.stringify(dto),
        },
      });

      // 6. 发货
      const product = await this.prisma.product.findUnique({
        where: { gameCode_productId: { gameCode: order.gameCode, productId: order.productId } },
      });
      if (!product) throwBiz(ErrorCode.NOT_FOUND, '商品不存在');

      const rewards = (product.itemRewards as unknown as RewardItem[]) || [];
      for (const r of rewards) {
        if (r.item_id && r.quantity > 0) {
          await this.itemsService.grantItem(
            order.userId,
            order.gameCode,
            r.item_id,
            r.quantity,
            'payment',
            order.orderId,
          );
        }
      }

      // 7. 去广告商品处理
      const user = await this.prisma.user.findUnique({ where: { userId: order.userId } });
      if (product.productType === 'no_ads' && user) {
        const currentExpire = user.adFreeExpireTime ? dayjs(user.adFreeExpireTime) : dayjs(0);
        const newExpire = dayjs().add(30, 'day');
        const expireTime = newExpire.isAfter(currentExpire) ? newExpire.toDate() : currentExpire.toDate();
        await this.prisma.user.update({
          where: { userId: order.userId },
          data: { adFreeExpireTime: expireTime },
        });
      }

      // 8. 更新订单为已发货
      await this.prisma.paymentOrder.update({
        where: { orderId: order.orderId },
        data: {
          status: 'delivered',
          deliveredAt: new Date(),
        },
      });

      // 9. 未成年人防沉迷日志
      if (user && user.isMinor === 1) {
        await this.prisma.antiAddictionLog.create({
          data: {
            logId: uuidv4(),
            gameCode: order.gameCode,
            userId: order.userId,
            eventType: 'payment',
            isMinor: 1,
            detail: { orderId: order.orderId, productId: order.productId, amount: Number(order.amount) },
          },
        });
      }

      return { bill_no: dto.bill_no, delivered: true };
    } finally {
      await this.redis.releaseLock(lockKey, lockToken);
    }
  }

  async minorCheck(gameCode: string, userId: string, dto: MinorCheckDto) {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const ageGroup = user.ageGroup || 'adult';
    const isMinor = user.isMinor === 1;
    const limit = AGE_LIMITS[ageGroup] || AGE_LIMITS.adult;

    // 月累计已消费
    const monthStart = dayjs().startOf('month').toDate();
    const monthEnd = dayjs().endOf('month').toDate();
    const agg = await this.prisma.paymentOrder.aggregate({
      where: {
        gameCode,
        userId,
        status: { in: ['paid', 'delivered', 'completed'] },
        createdAt: { gte: monthStart, lte: monthEnd },
      },
      _sum: { amount: true },
    });
    const monthlyUsed = Number(agg._sum.amount ?? 0);

    let allowPay = true;
    let reason = '';

    if (dto.product_id) {
      const product = await this.prisma.product.findUnique({
        where: { gameCode_productId: { gameCode, productId: dto.product_id } },
      });
      if (!product) throwBiz(ErrorCode.NOT_FOUND, '商品不存在');

      const price = Number(product.price);

      if (isMinor) {
        if (limit.single === 0) {
          allowPay = false;
          reason = '未成年人禁止消费';
        } else if (limit.single > 0 && price > limit.single) {
          allowPay = false;
          reason = `单笔金额超过限额 ${limit.single} 元`;
        } else if (limit.monthly > 0 && monthlyUsed + price > limit.monthly) {
          allowPay = false;
          reason = `月累计消费超过限额 ${limit.monthly} 元`;
        }
      }
    }

    return {
      is_minor: isMinor,
      allow_pay: allowPay,
      single_limit: limit.single,
      monthly_limit: limit.monthly,
      monthly_used: monthlyUsed,
      reason,
    };
  }
}
