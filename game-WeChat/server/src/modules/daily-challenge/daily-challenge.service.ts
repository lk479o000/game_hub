import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { ItemsService } from '../items/items.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { DailyResultDto } from './dto/daily-result.dto';

interface RewardItem {
  item_id: string;
  quantity: number;
}

function parseRewards(reward: any): RewardItem[] {
  if (!reward) return [];
  if (Array.isArray(reward)) return reward as RewardItem[];
  if (typeof reward === 'object' && reward.item_id) return [reward as RewardItem];
  return [];
}

@Injectable()
export class DailyChallengeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly itemsService: ItemsService,
  ) {}

  async getToday(gameCode: string, userId: string) {
    const today = dayjs().startOf('day').toDate();

    const dailyLevel = await this.prisma.dailyLevel.findUnique({
      where: { gameCode_challengeDate: { gameCode, challengeDate: today } },
    });

    if (!dailyLevel) {
      throwBiz(ErrorCode.NOT_FOUND, '今日挑战不存在');
    }

    const userChallenge = await this.prisma.userDailyChallenge.findUnique({
      where: {
        gameCode_userId_challengeDate: { gameCode, userId, challengeDate: today },
      },
    });

    return {
      date: dayjs(today).format('YYYY-MM-DD'),
      level_id: dailyLevel.levelId,
      config: dailyLevel.levelData,
      best_score: userChallenge?.bestScore ?? 0,
      challenge_count: userChallenge?.challengeCount ?? 0,
      reward_claimed: userChallenge?.rewardClaimed ?? 0,
    };
  }

  async submitResult(gameCode: string, userId: string, dto: DailyResultDto) {
    const today = dayjs().startOf('day').toDate();

    const dailyLevel = await this.prisma.dailyLevel.findUnique({
      where: { gameCode_challengeDate: { gameCode, challengeDate: today } },
    });
    if (!dailyLevel) throwBiz(ErrorCode.NOT_FOUND, '今日挑战不存在');

    const existing = await this.prisma.userDailyChallenge.findUnique({
      where: {
        gameCode_userId_challengeDate: { gameCode, userId, challengeDate: today },
      },
    });

    let bestScore: number;
    let challengeCount: number;

    if (existing) {
      bestScore = Math.max(existing.bestScore, dto.score);
      challengeCount = existing.challengeCount + 1;
      await this.prisma.userDailyChallenge.update({
        where: { id: existing.id },
        data: { bestScore, challengeCount },
      });
    } else {
      bestScore = dto.score;
      challengeCount = 1;
      await this.prisma.userDailyChallenge.create({
        data: {
          id: uuidv4(),
          gameCode,
          userId,
          challengeDate: today,
          bestScore,
          challengeCount,
          rewardClaimed: 0,
        },
      });
    }

    // 更新 Redis 排行榜（使用最佳分数）
    const dateKey = dayjs(today).format('YYYYMMDD');
    const rankKey = `${gameCode}:rank:daily:${dateKey}`;
    await this.redis.zadd(rankKey, bestScore, userId);

    return { best_score: bestScore, challenge_count: challengeCount };
  }

  async claim(gameCode: string, userId: string) {
    const today = dayjs().startOf('day').toDate();

    const dailyLevel = await this.prisma.dailyLevel.findUnique({
      where: { gameCode_challengeDate: { gameCode, challengeDate: today } },
    });
    if (!dailyLevel) throwBiz(ErrorCode.NOT_FOUND, '今日挑战不存在');

    const userChallenge = await this.prisma.userDailyChallenge.findUnique({
      where: {
        gameCode_userId_challengeDate: { gameCode, userId, challengeDate: today },
      },
    });
    if (!userChallenge) throwBiz(ErrorCode.BAD_REQUEST, '请先完成今日挑战');
    if (userChallenge.rewardClaimed === 1) {
      throwBiz(ErrorCode.BAD_REQUEST, '奖励已领取');
    }

    await this.prisma.userDailyChallenge.update({
      where: { id: userChallenge.id },
      data: { rewardClaimed: 1, claimedAt: new Date() },
    });

    const rewards = parseRewards(dailyLevel.reward);
    for (const r of rewards) {
      if (r.item_id && r.quantity > 0) {
        await this.itemsService.grantItem(
          userId,
          gameCode,
          r.item_id,
          r.quantity,
          'daily_challenge',
          dailyLevel.levelId,
        );
      }
    }

    return { reward: dailyLevel.reward };
  }
}
