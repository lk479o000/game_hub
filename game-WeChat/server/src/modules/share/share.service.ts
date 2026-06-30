import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { ItemsService } from '../items/items.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { ShareRecordDto } from './dto/share-record.dto';

export interface RewardItem {
  item_id: string;
  quantity: number;
}

function parseReward(reward: any): RewardItem | null {
  if (!reward) return null;
  if (Array.isArray(reward) && reward.length > 0) return reward[0] as RewardItem;
  if (typeof reward === 'object' && reward.item_id) return reward as RewardItem;
  return null;
}

@Injectable()
export class ShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly itemsService: ItemsService,
  ) {}

  async getConfig(gameCode: string, shareType: string) {
    if (!shareType) throwBiz(ErrorCode.BAD_REQUEST, 'share_type 必填');
    const config = await this.prisma.shareConfig.findUnique({
      where: { gameCode_shareType: { gameCode, shareType } },
    });
    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '分享配置不存在');
    }
    return {
      title: config.title,
      image_url: config.imageUrl,
      path: config.path,
      daily_reward_limit: config.dailyRewardLimit,
      reward: config.reward,
    };
  }

  async record(gameCode: string, userId: string, dto: ShareRecordDto) {
    // 1. 获取配置
    const config = await this.prisma.shareConfig.findUnique({
      where: { gameCode_shareType: { gameCode, shareType: dto.share_type } },
    });
    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '分享配置不存在');
    }

    // 2. 创建分享记录
    const recordId = uuidv4();
    await this.prisma.shareRecord.create({
      data: {
        recordId,
        gameCode,
        userId,
        shareType: dto.share_type,
        shareUserId: dto.share_user_id ?? null,
        rewarded: 0,
      },
    });

    // 3. 处理邀请关系
    if (dto.share_user_id && dto.share_user_id !== userId) {
      const existingInvite = await this.prisma.userInvite.findUnique({
        where: { gameCode_inviteeId: { gameCode, inviteeId: userId } },
      });
      if (!existingInvite) {
        await this.prisma.userInvite.create({
          data: {
            id: uuidv4(),
            gameCode,
            inviterId: dto.share_user_id,
            inviteeId: userId,
            status: 'pending',
          },
        });
      }
    }

    // 4. 检查每日奖励次数
    const today = dayjs().format('YYYYMMDD');
    const countKey = `${gameCode}:u:${userId}:share:count:${dto.share_type}:${today}`;
    const currentCountStr = await this.redis.get(countKey);
    const currentCount = currentCountStr ? parseInt(currentCountStr, 10) : 0;

    let rewarded = false;
    const reward = parseReward(config.reward);

    if (config.dailyRewardLimit <= 0 || currentCount < config.dailyRewardLimit) {
      if (reward && reward.item_id && reward.quantity > 0) {
        await this.itemsService.grantItem(
          userId,
          gameCode,
          reward.item_id,
          reward.quantity,
          'share',
          recordId,
        );
        rewarded = true;

        // 更新计数
        const newCount = await this.redis.incr(countKey);
        if (newCount === 1) {
          const secondsUntilEndOfDay = dayjs().endOf('day').diff(dayjs(), 'second');
          await this.redis.expire(countKey, secondsUntilEndOfDay);
        }

        // 更新分享记录为已奖励
        await this.prisma.shareRecord.update({
          where: { recordId },
          data: { rewarded: 1 },
        });
      }
    }

    return { rewarded, reward: rewarded ? reward : null };
  }
}
