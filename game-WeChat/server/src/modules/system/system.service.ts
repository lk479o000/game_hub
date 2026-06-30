import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { CryptoUtil } from '@common/utils/crypto.util';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import dayjs from 'dayjs';
import { TrackDto } from './dto/track.dto';

@Injectable()
export class SystemService {
  private readonly logger = new Logger(SystemService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /**
   * 获取客户端配置：版本配置 + 活动公告 + 维护状态
   */
  async getConfig(gameCode: string) {
    const platform = 'wechat_mp';
    const now = dayjs();

    const versionConfig = await this.prisma.versionConfig.findFirst({
      where: {
        gameCode,
        platform,
        isEnabled: 1,
      },
    });

    const announcements = await this.prisma.announcement.findMany({
      where: {
        gameCode,
        isEnabled: 1,
        startTime: { lte: now.toDate() },
        endTime: { gte: now.toDate() },
      },
      orderBy: { priority: 'desc' },
    });

    return {
      min_client_version: versionConfig?.minVersion || '1.0.0',
      latest_client_version: versionConfig?.latestVersion || '1.0.0',
      hot_update_url: versionConfig?.hotUpdateUrl || '',
      announcements: announcements.map((a) => ({
        announcement_id: a.announcementId,
        title: a.title,
        content: a.content,
        image_url: a.imageUrl,
        priority: a.priority,
      })),
      maintenance: false,
    };
  }

  /**
   * 埋点上报：批量写入行为日志
   */
  async track(userId: string, gameCode: string, dto: TrackDto) {
    const now = dayjs();
    const data = dto.events.map((e) => ({
      gameCode,
      userId,
      eventName: e.event_name,
      params: (e.params ?? null) as any,
      eventTime: e.event_time ? dayjs(e.event_time).toDate() : now.toDate(),
    }));

    if (data.length > 0) {
      await this.prisma.behaviorLog.createMany({ data });
    }
    return null;
  }

  /**
   * 灰度配置：读取启用的灰度规则，判断用户是否命中
   */
  async getGrayConfig(userId: string, gameCode: string) {
    const now = dayjs();
    const rules = await this.prisma.grayRule.findMany({
      where: {
        gameCode,
        isEnabled: 1,
        startTime: { lte: now.toDate() },
        endTime: { gte: now.toDate() },
      },
    });

    const hitRules = rules
      .filter((rule) => this.isHitGray(userId, rule.ruleId, rule.grayPercent))
      .map((rule) => {
        const dimValue = (rule.dimensionValue ?? {}) as Record<string, any>;
        return {
          dimension: rule.dimension,
          rule_id: rule.ruleId,
          version: rule.targetVersion || undefined,
          resource_name: dimValue.resource_name || undefined,
          config_key: dimValue.config_key || undefined,
          config_value: dimValue.config_value || undefined,
          rollout_percent: rule.grayPercent,
        };
      });

    return { rules: hitRules };
  }

  /**
   * 灰度命中判断：hash(userId + ruleId) mod 100 < grayPercent
   */
  private isHitGray(userId: string, ruleId: string, grayPercent: number): boolean {
    if (grayPercent >= 100) return true;
    if (grayPercent <= 0) return false;
    const hashHex = CryptoUtil.sha256(`${userId}:${ruleId}`);
    // 取前 8 位转为整数，mod 100
    const hashNum = parseInt(hashHex.slice(0, 8), 16);
    return hashNum % 100 < grayPercent;
  }
}
