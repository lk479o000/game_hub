import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { UseItemDto } from './dto/use-item.dto';

@Injectable()
export class ItemsService {
  private readonly logger = new Logger(ItemsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  // ============ 获取道具列表 ============
  async getItemList(userId: string, gameCode: string) {
    const userItems = await this.prisma.userItem.findMany({
      where: { gameCode, userId, quantity: { gt: 0 } },
      include: { item: true },
    });

    const items = userItems.map((ui) => ({
      item_id: ui.itemId,
      item_name: ui.item?.itemName || '',
      item_type: ui.itemType,
      quantity: ui.quantity,
      expire_time: ui.expireTime,
      icon_url: ui.item?.iconUrl || '',
    }));

    return { items };
  }

  // ============ 使用道具 ============
  async useItem(userId: string, gameCode: string, dto: UseItemDto) {
    const userItem = await this.prisma.userItem.findUnique({
      where: { gameCode_userId_itemId: { gameCode, userId, itemId: dto.item_id } },
    });

    if (!userItem || userItem.quantity < dto.quantity) {
      throwBiz(ErrorCode.ITEM_INSUFFICIENT, '道具不足');
    }

    if (userItem.expireTime && userItem.expireTime < new Date()) {
      throwBiz(ErrorCode.ITEM_EXPIRED, '道具已过期');
    }

    // Redis 原子扣减
    const redisKey = `g:${gameCode}:u:${userId}:items`;
    const remaining = await this.redis.hincrby(redisKey, dto.item_id, -dto.quantity);
    if (remaining < 0) {
      // 回滚
      await this.redis.hincrby(redisKey, dto.item_id, dto.quantity);
      throwBiz(ErrorCode.ITEM_INSUFFICIENT, '道具不足');
    }

    // DB 乐观锁更新
    const updated = await this.prisma.userItem.updateMany({
      where: {
        gameCode,
        userId,
        itemId: dto.item_id,
        version: userItem.version,
        quantity: { gte: dto.quantity },
      },
      data: {
        quantity: { decrement: dto.quantity },
        version: { increment: 1 },
      },
    });

    if (updated.count === 0) {
      // 回滚 Redis
      await this.redis.hincrby(redisKey, dto.item_id, dto.quantity);
      throwBiz(ErrorCode.ITEM_INSUFFICIENT, '道具不足或版本冲突');
    }

    // 写入流水
    await this.prisma.itemTransaction.create({
      data: {
        transactionId: randomUUID(),
        gameCode,
        userId,
        itemId: dto.item_id,
        changeAmount: -dto.quantity,
        balanceAfter: remaining,
        sourceType: 'use',
        context: dto.context ?? undefined,
      },
    });

    return { item_id: dto.item_id, remaining };
  }

  // ============ 发放道具（供其他模块调用）============
  async grantItem(
    userId: string,
    gameCode: string,
    itemId: string,
    quantity: number,
    sourceType: string,
    sourceId?: string,
  ) {
    // 查找道具配置
    const item = await this.prisma.item.findUnique({
      where: { gameCode_itemId: { gameCode, itemId } },
    });

    if (!item) {
      throwBiz(ErrorCode.NOT_FOUND, `道具 ${itemId} 不存在`);
    }

    // Upsert 用户道具
    const existing = await this.prisma.userItem.findUnique({
      where: { gameCode_userId_itemId: { gameCode, userId, itemId } },
    });

    let balanceAfter: number;
    if (existing) {
      const updated = await this.prisma.userItem.update({
        where: { id: existing.id },
        data: {
          quantity: { increment: quantity },
          version: { increment: 1 },
        },
      });
      balanceAfter = updated.quantity;
    } else {
      const created = await this.prisma.userItem.create({
        data: {
          id: randomUUID(),
          gameCode,
          userId,
          itemId,
          itemType: item.itemType,
          quantity,
        },
      });
      balanceAfter = created.quantity;
    }

    // 写入流水
    await this.prisma.itemTransaction.create({
      data: {
        transactionId: randomUUID(),
        gameCode,
        userId,
        itemId,
        changeAmount: quantity,
        balanceAfter,
        sourceType,
        sourceId,
      },
    });

    // 更新 Redis 缓存
    const redisKey = `g:${gameCode}:u:${userId}:items`;
    await this.redis.hincrby(redisKey, itemId, quantity);

    return { item_id: itemId, balance: balanceAfter };
  }
}
