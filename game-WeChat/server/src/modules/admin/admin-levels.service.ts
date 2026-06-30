import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { PaginatedResult, PaginationDto } from '@common/dto/pagination.dto';
import { AuditLogService } from './audit-log.service';
import { CreateLevelDto, UpdateLevelDto, BatchLevelDto } from './dto/admin-levels.dto';

@Injectable()
export class AdminLevelsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(query: PaginationDto & { game_code?: string }) {
    const { page, pageSize, game_code } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;

    const [list, total] = await Promise.all([
      this.prisma.levelConfig.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: [{ gameCode: 'asc' }, { levelIndex: 'asc' }],
      }),
      this.prisma.levelConfig.count({ where }),
    ]);

    return new PaginatedResult(
      list.map((l) => this.formatLevel(l)),
      total,
      page,
      pageSize,
    );
  }

  async create(dto: CreateLevelDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.levelConfig.findUnique({
      where: { gameCode_levelId: { gameCode: dto.game_code, levelId: dto.level_id } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '关卡已存在');

    const level = await this.prisma.levelConfig.create({
      data: {
        configId: randomUUID(),
        gameCode: dto.game_code,
        levelId: dto.level_id,
        levelName: dto.level_name,
        levelIndex: dto.level_index,
        difficulty: dto.difficulty ?? 1,
        levelData: dto.level_data,
        scoreRules: dto.score_rules ?? undefined,
        starRules: dto.star_rules ?? undefined,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'level_config',
      level.configId,
      null,
      this.formatLevel(level),
      dto.game_code,
    );

    return this.formatLevel(level);
  }

  async detail(id: string) {
    const level = await this.prisma.levelConfig.findUnique({ where: { configId: id } });
    if (!level) throwBiz(ErrorCode.NOT_FOUND, '关卡配置不存在');
    return this.formatLevel(level);
  }

  async update(id: string, dto: UpdateLevelDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.levelConfig.findUnique({ where: { configId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '关卡配置不存在');

    const data: any = {};
    if (dto.level_name !== undefined) data.levelName = dto.level_name;
    if (dto.level_index !== undefined) data.levelIndex = dto.level_index;
    if (dto.difficulty !== undefined) data.difficulty = dto.difficulty;
    if (dto.level_data !== undefined) data.levelData = dto.level_data;
    if (dto.score_rules !== undefined) data.scoreRules = dto.score_rules;
    if (dto.star_rules !== undefined) data.starRules = dto.star_rules;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const level = await this.prisma.levelConfig.update({ where: { configId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'level_config',
      id,
      this.formatLevel(before),
      this.formatLevel(level),
      before.gameCode,
    );

    return this.formatLevel(level);
  }

  async remove(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.levelConfig.findUnique({ where: { configId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '关卡配置不存在');

    await this.prisma.levelConfig.delete({ where: { configId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'level_config',
      id,
      this.formatLevel(before),
      null,
      before.gameCode,
    );

    return { success: true };
  }

  async batch(dto: BatchLevelDto, operatorId: string, operatorName: string) {
    const results: any[] = [];
    for (const item of dto.levels) {
      const existing = await this.prisma.levelConfig.findUnique({
        where: { gameCode_levelId: { gameCode: dto.game_code, levelId: item.level_id } },
      });

      if (existing) {
        const updated = await this.prisma.levelConfig.update({
          where: { configId: existing.configId },
          data: {
            levelName: item.level_name,
            levelIndex: item.level_index,
            difficulty: item.difficulty ?? existing.difficulty,
            levelData: item.level_data,
            scoreRules: item.score_rules ?? existing.scoreRules,
            starRules: item.star_rules ?? existing.starRules,
            isEnabled: item.is_enabled === false ? 0 : 1,
          },
        });
        results.push(this.formatLevel(updated));
      } else {
        const created = await this.prisma.levelConfig.create({
          data: {
            configId: randomUUID(),
            gameCode: dto.game_code,
            levelId: item.level_id,
            levelName: item.level_name,
            levelIndex: item.level_index,
            difficulty: item.difficulty ?? 1,
            levelData: item.level_data,
            scoreRules: item.score_rules ?? undefined,
            starRules: item.star_rules ?? undefined,
            isEnabled: item.is_enabled === false ? 0 : 1,
          },
        });
        results.push(this.formatLevel(created));
      }
    }

    await this.auditLog.log(
      operatorId,
      operatorName,
      'batch_import',
      'level_config',
      null,
      null,
      { game_code: dto.game_code, count: results.length },
      dto.game_code,
    );

    return { success: true, count: results.length };
  }

  private formatLevel(l: any) {
    return {
      config_id: l.configId,
      game_code: l.gameCode,
      level_id: l.levelId,
      level_name: l.levelName,
      level_index: l.levelIndex,
      difficulty: l.difficulty,
      level_data: l.levelData,
      score_rules: l.scoreRules,
      star_rules: l.starRules,
      version: l.version,
      is_enabled: l.isEnabled,
      created_at: l.createdAt,
      updated_at: l.updatedAt,
    };
  }
}
