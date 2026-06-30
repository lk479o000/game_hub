import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { AuditLogService } from './audit-log.service';
import { CreateAdsDto, UpdateAdsDto } from './dto/admin-ads.dto';

@Injectable()
export class AdminAdsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;

    const list = await this.prisma.adsConfig.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { adSlot: 'asc' }],
    });

    return list.map((a) => this.formatAds(a));
  }

  async create(dto: CreateAdsDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.adsConfig.findUnique({
      where: { gameCode_adSlot: { gameCode: dto.game_code, adSlot: dto.ad_slot } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '广告位已存在');

    const ads = await this.prisma.adsConfig.create({
      data: {
        configId: randomUUID(),
        gameCode: dto.game_code,
        adSlot: dto.ad_slot,
        adType: dto.ad_type,
        cooldownSeconds: dto.cooldown_seconds ?? 0,
        dailyMax: dto.daily_max ?? 0,
        reward: dto.reward ?? undefined,
        weight: dto.weight ?? 1,
        isAdFreeDisabled: dto.is_ad_free_disabled ? 1 : 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'ads_config',
      ads.configId,
      null,
      this.formatAds(ads),
      dto.game_code,
    );

    return this.formatAds(ads);
  }

  async update(id: string, dto: UpdateAdsDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.adsConfig.findUnique({ where: { configId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '广告配置不存在');

    const data: any = {};
    if (dto.ad_type !== undefined) data.adType = dto.ad_type;
    if (dto.cooldown_seconds !== undefined) data.cooldownSeconds = dto.cooldown_seconds;
    if (dto.daily_max !== undefined) data.dailyMax = dto.daily_max;
    if (dto.reward !== undefined) data.reward = dto.reward;
    if (dto.weight !== undefined) data.weight = dto.weight;
    if (dto.is_ad_free_disabled !== undefined) data.isAdFreeDisabled = dto.is_ad_free_disabled ? 1 : 0;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const ads = await this.prisma.adsConfig.update({ where: { configId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'ads_config',
      id,
      this.formatAds(before),
      this.formatAds(ads),
      before.gameCode,
    );

    return this.formatAds(ads);
  }

  async remove(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.adsConfig.findUnique({ where: { configId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '广告配置不存在');

    await this.prisma.adsConfig.delete({ where: { configId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'ads_config',
      id,
      this.formatAds(before),
      null,
      before.gameCode,
    );

    return { success: true };
  }

  private formatAds(a: any) {
    return {
      config_id: a.configId,
      game_code: a.gameCode,
      ad_slot: a.adSlot,
      ad_type: a.adType,
      cooldown_seconds: a.cooldownSeconds,
      daily_max: a.dailyMax,
      reward: a.reward,
      weight: a.weight,
      is_ad_free_disabled: a.isAdFreeDisabled,
      is_enabled: a.isEnabled,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    };
  }
}
