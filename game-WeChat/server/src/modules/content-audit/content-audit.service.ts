import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { CryptoUtil } from '@common/utils/crypto.util';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { WxContentService } from './wx-content.service';
import { AuditTextDto } from './dto/audit-text.dto';
import { AuditImageDto } from './dto/audit-image.dto';
import { AuditMediaDto } from './dto/audit-media.dto';

@Injectable()
export class ContentAuditService {
  private readonly cacheTtl = 7 * 24 * 3600; // 7 天

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly wxContent: WxContentService,
  ) {}

  /**
   * 文本审核：先查缓存，再调微信 API，结果缓存 7d
   */
  async auditText(userId: string, gameCode: string, dto: AuditTextDto) {
    const contentHash = CryptoUtil.sha256(dto.content);
    const cacheKey = `${gameCode}:content:audit:${contentHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      return { suggest: parsed.suggest, trace_id: parsed.trace_id };
    }

    const result = await this.wxContent.msgSecCheck(dto.content, dto.scene, dto.openid);
    const traceId = uuidv4();

    await this.prisma.contentAuditLog.create({
      data: {
        logId: traceId,
        gameCode,
        userId,
        contentType: 'text',
        contentHash,
        auditApi: 'msgSecCheck',
        scene: dto.scene,
        resultSuggest: result.suggest,
        resultDetail: (result.detail ?? null) as any,
        traceId,
        isSync: 1,
        auditedAt: dayjs().toDate(),
      },
    });

    const cacheValue = JSON.stringify({ suggest: result.suggest, trace_id: traceId });
    await this.redis.set(cacheKey, cacheValue, this.cacheTtl);

    return { suggest: result.suggest, trace_id: traceId };
  }

  /**
   * 图片审核：先查缓存，再调微信 API，结果缓存 7d
   */
  async auditImage(userId: string, gameCode: string, dto: AuditImageDto) {
    const contentHash = CryptoUtil.sha256(dto.image_url);
    const cacheKey = `${gameCode}:content:audit:${contentHash}`;

    const cached = await this.redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      return { suggest: parsed.suggest, trace_id: parsed.trace_id };
    }

    const result = await this.wxContent.imgSecCheck(dto.image_url, dto.scene, dto.openid);
    const traceId = uuidv4();

    await this.prisma.contentAuditLog.create({
      data: {
        logId: traceId,
        gameCode,
        userId,
        contentType: 'image',
        contentHash,
        auditApi: 'imgSecCheck',
        scene: dto.scene,
        resultSuggest: result.suggest,
        resultDetail: (result.detail ?? null) as any,
        traceId,
        isSync: 1,
        auditedAt: dayjs().toDate(),
      },
    });

    const cacheValue = JSON.stringify({ suggest: result.suggest, trace_id: traceId });
    await this.redis.set(cacheKey, cacheValue, this.cacheTtl);

    return { suggest: result.suggest, trace_id: traceId };
  }

  /**
   * 音视频异步审核：写入审核日志 (is_sync=0)，返回 trace_id
   */
  async auditMedia(userId: string, gameCode: string, dto: AuditMediaDto) {
    const result = await this.wxContent.mediaCheckAsync(
      dto.media_url,
      dto.media_type,
      dto.scene,
      dto.openid,
    );
    const traceId = result.traceId || uuidv4();

    await this.prisma.contentAuditLog.create({
      data: {
        logId: uuidv4(),
        gameCode,
        userId,
        contentType: dto.media_type,
        contentHash: null,
        auditApi: 'mediaCheckAsync',
        scene: dto.scene,
        resultSuggest: null,
        resultDetail: (result.detail ?? null) as any,
        traceId,
        isSync: 0,
      },
    });

    return { trace_id: traceId, status: 'processing' };
  }

  /**
   * 查询异步审核结果
   */
  async getResult(gameCode: string, traceId: string) {
    const log = await this.prisma.contentAuditLog.findFirst({
      where: { gameCode, traceId },
    });
    if (!log) {
      return { trace_id: traceId, status: 'not_found', suggest: null };
    }
    const status = log.isSync === 1 ? 'done' : 'processing';
    return {
      trace_id: traceId,
      status,
      suggest: log.resultSuggest,
    };
  }
}
