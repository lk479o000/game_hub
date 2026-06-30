import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { ItemsService } from '../items/items.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { AdsStartDto } from './dto/ads-start.dto';
import { AdsRewardDto } from './dto/ads-reward.dto';

export interface RewardItem {
  item_id: string;
  quantity: number;
}

@Injectable()
export class AdsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly itemsService: ItemsService,
  ) {}

  async getConfig(gameCode: string) {
    const configs = await this.prisma.adsConfig.findMany({
      where: { gameCode, isEnabled: 1 },
      orderBy: { weight: 'asc' },
    });
    return { ad_slots: configs };
  }

  async startSession(gameCode: string, userId: string, dto: AdsStartDto) {
    const config = await this.prisma.adsConfig.findUnique({
      where: { gameCode_adSlot: { gameCode, adSlot: dto.ad_slot } },
    });
    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '广告位配置不存在');
    }

    const sessionId = uuidv4();
    const expireTime = dayjs().add(120, 'second').toDate();

    await this.prisma.adsSession.create({
      data: {
        sessionId,
        gameCode,
        userId,
        adSlot: dto.ad_slot,
        status: 'started',
        expireTime,
      },
    });

    return { session_id: sessionId, expire_seconds: 120 };
  }

  async reward(gameCode: string, userId: string, dto: AdsRewardDto) {
    // 1. 校验会话
    const session = await this.prisma.adsSession.findUnique({
      where: { sessionId: dto.session_id },
    });
    if (!session || session.gameCode !== gameCode || session.userId !== userId) {
      throwBiz(ErrorCode.BAD_REQUEST, '广告会话不存在');
    }
    if (session.status !== 'started') {
      throwBiz(ErrorCode.BAD_REQUEST, '广告会话状态异常');
    }
    if (dayjs().isAfter(dayjs(session.expireTime))) {
      throwBiz(ErrorCode.BAD_REQUEST, '广告会话已过期');
    }
    if (session.adSlot !== dto.ad_slot) {
      throwBiz(ErrorCode.BAD_REQUEST, '广告位与会话不匹配');
    }

    // 2. 获取配置
    const config = await this.prisma.adsConfig.findUnique({
      where: { gameCode_adSlot: { gameCode, adSlot: dto.ad_slot } },
    });
    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '广告位配置不存在');
    }

    // 3. 校验冷却
    const cooldownKey = `${gameCode}:u:${userId}:ads:cooldown:${dto.ad_slot}`;
    const cooldown = await this.redis.get(cooldownKey);
    if (cooldown) {
      throwBiz(ErrorCode.ADS_COOLDOWN);
    }

    // 4. 校验每日次数
    const today = dayjs().format('YYYYMMDD');
    const countKey = `${gameCode}:u:${userId}:ads:count:${dto.ad_slot}:${today}`;
    const currentCountStr = await this.redis.get(countKey);
    const currentCount = currentCountStr ? parseInt(currentCountStr, 10) : 0;
    if (config.dailyMax > 0 && currentCount >= config.dailyMax) {
      throwBiz(ErrorCode.ADS_LIMIT_REACHED);
    }

    // 5. 分布式锁
    const lockKey = `${gameCode}:u:${userId}:ads:reward:${dto.session_id}`;
    const lockToken = uuidv4();
    const locked = await this.redis.acquireLock(lockKey, 30, lockToken);
    if (!locked) {
      throwBiz(ErrorCode.ADS_REWARD_FAILED, '正在处理中，请勿重复请求');
    }

    try {
      // 6. 更新会话状态
      await this.prisma.adsSession.update({
        where: { sessionId: dto.session_id },
        data: { status: 'rewarded' },
      });

      // 7. 发放奖励
      const reward = (config.reward as RewardItem | null) ?? null;
      if (reward && reward.item_id && reward.quantity > 0) {
        await this.itemsService.grantItem(
          userId,
          gameCode,
          reward.item_id,
          reward.quantity,
          'ads',
          dto.session_id,
        );
      }

      // 8. 写入广告日志
      await this.prisma.adsLog.create({
        data: {
          logId: uuidv4(),
          gameCode,
          userId,
          adSlot: dto.ad_slot,
          sessionId: dto.session_id,
          rewardItem: reward?.item_id ?? null,
          rewardQuantity: reward?.quantity ?? 0,
          platformResponse: dto.ad_platform_response,
          status: 'success',
        },
      });

      // 9. 更新冷却与每日计数
      if (config.cooldownSeconds > 0) {
        await this.redis.set(cooldownKey, '1', config.cooldownSeconds);
      }
      const newCount = await this.redis.incr(countKey);
      if (newCount === 1) {
        const secondsUntilEndOfDay = dayjs().endOf('day').diff(dayjs(), 'second');
        await this.redis.expire(countKey, secondsUntilEndOfDay);
      }

      const remainingDaily =
        config.dailyMax > 0 ? Math.max(0, config.dailyMax - newCount) : -1;

      return {
        reward,
        remaining_daily: remainingDaily,
      };
    } finally {
      await this.redis.releaseLock(lockKey, lockToken);
    }
  }
}
