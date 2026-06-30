import { Injectable } from '@nestjs/common';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { RankQueryDto } from './dto/rank-query.dto';

export interface RankEntry {
  rank: number;
  user_id: string;
  nickname: string | null;
  avatar_url: string | null;
  score: number;
}

function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

@Injectable()
export class RankService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async getRank(gameCode: string, userId: string, rankType: string, dto: RankQueryDto) {
    const validTypes = ['world', 'friend', 'region', 'level', 'weekly'];
    if (!validTypes.includes(rankType)) {
      throwBiz(ErrorCode.BAD_REQUEST, '排行榜类型无效');
    }

    // 好友排行榜使用微信开放数据域，服务端不处理
    if (rankType === 'friend') {
      const myScore = await this.redis.zscore(`${gameCode}:rank:world`, userId);
      return {
        rank_type: 'friend',
        my_rank: 0,
        my_score: myScore ?? 0,
        list: [],
      };
    }

    let redisKey: string;
    if (rankType === 'world') {
      redisKey = `${gameCode}:rank:world`;
    } else if (rankType === 'level') {
      if (!dto.level_id) throwBiz(ErrorCode.BAD_REQUEST, 'level_id 必填');
      redisKey = `${gameCode}:rank:level:${dto.level_id}`;
    } else if (rankType === 'region') {
      const user = await this.prisma.user.findUnique({ where: { userId } });
      const regionCode = user?.regionCode || 'default';
      redisKey = `${gameCode}:rank:region:${regionCode}`;
    } else {
      // weekly
      redisKey = `${gameCode}:rank:weekly:${getWeekKey()}`;
    }

    const page = dto.page;
    const pageSize = dto.page_size;
    const start = (page - 1) * pageSize;
    const stop = page * pageSize - 1;

    const entries = await this.redis.zrevrangeWithScores(redisKey, start, stop);
    const myRank = await this.redis.zrevrank(redisKey, userId);
    const myScore = await this.redis.zscore(redisKey, userId);

    // 批量获取用户昵称/头像
    const userIds = entries.map((e) => e.member).filter((id) => id && id !== 'null');
    const users =
      userIds.length > 0
        ? await this.prisma.user.findMany({
            where: { userId: { in: userIds } },
            select: { userId: true, nickname: true, avatarUrl: true },
          })
        : [];
    const userMap = new Map(users.map((u) => [u.userId, u]));

    const list: RankEntry[] = entries.map((e, idx) => {
      const u = userMap.get(e.member);
      return {
        rank: start + idx + 1,
        user_id: e.member,
        nickname: u?.nickname ?? null,
        avatar_url: u?.avatarUrl ?? null,
        score: e.score,
      };
    });

    return {
      rank_type: rankType,
      my_rank: myRank !== null ? myRank + 1 : 0,
      my_score: myScore ?? 0,
      list,
    };
  }
}
