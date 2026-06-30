import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { ItemsService } from '../items/items.service';
import { LevelResultDto } from './dto/level-result.dto';
import { GameSaveDto } from './dto/game-save.dto';

@Injectable()
export class LevelService {
  private readonly logger = new Logger(LevelService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly itemsService: ItemsService,
  ) {}

  // ============ 获取关卡列表 ============
  async getLevelList(userId: string, gameCode: string) {
    const configs = await this.prisma.levelConfig.findMany({
      where: { gameCode, isEnabled: 1 },
      orderBy: { levelIndex: 'asc' },
    });

    const progress = await this.prisma.userLevelProgress.findMany({
      where: { gameCode, userId },
    });

    const progressMap = new Map(progress.map((p) => [p.levelId, p]));

    const levels = configs.map((cfg, index) => {
      const p = progressMap.get(cfg.levelId);
      let status: string;
      if (p) {
        status = p.status;
      } else {
        // 第一关默认解锁
        status = index === 0 ? 'unlocked' : 'locked';
      }
      return {
        level_id: cfg.levelId,
        name: cfg.levelName,
        status,
        stars: p?.stars || 0,
        best_score: p?.bestScore || 0,
        best_moves: p?.bestMoves || 0,
        best_time_ms: p?.bestTimeMs || 0,
      };
    });

    return { levels };
  }

  // ============ 获取关卡配置 ============
  async getLevelConfig(levelId: string, gameCode: string) {
    const cacheKey = `g:${gameCode}:cfg:level:${levelId}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }

    const config = await this.prisma.levelConfig.findUnique({
      where: { gameCode_levelId: { gameCode, levelId } },
    });

    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '关卡不存在');
    }

    const result = {
      level_id: config.levelId,
      name: config.levelName,
      level_data: config.levelData,
      score_rules: config.scoreRules,
      star_rules: config.starRules,
      version: config.version,
    };

    // 缓存 1 小时
    await this.redis.set(cacheKey, JSON.stringify(result), 3600);
    return result;
  }

  // ============ 提交关卡结果 ============
  async submitLevelResult(
    userId: string,
    gameCode: string,
    levelId: string,
    dto: LevelResultDto,
  ) {
    // 1. 校验关卡存在
    const config = await this.prisma.levelConfig.findUnique({
      where: { gameCode_levelId: { gameCode, levelId } },
    });
    if (!config || config.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '关卡不存在');
    }

    // 获取所有关卡（用于判断首关和解锁下一关）
    const allLevels = await this.prisma.levelConfig.findMany({
      where: { gameCode, isEnabled: 1 },
      orderBy: { levelIndex: 'asc' },
      select: { levelId: true, levelIndex: true },
    });
    const isFirstLevel = allLevels[0]?.levelId === levelId;

    // 2. 校验关卡已解锁
    const progress = await this.prisma.userLevelProgress.findUnique({
      where: { gameCode_userId_levelId: { gameCode, userId, levelId } },
    });

    if (!isFirstLevel && (!progress || progress.status === 'locked')) {
      throwBiz(ErrorCode.LEVEL_LOCKED, '关卡未解锁');
    }

    // 3. 反作弊检测
    const score = dto.score || 0;
    const isCheatSuspected = score > 100000 ? 1 : 0;

    // 4. 计算星数
    const stars = dto.status === 'won' ? this.calculateStars(config.starRules, score) : 0;

    // 5. 写入关卡结果日志
    await this.prisma.levelResultLog.create({
      data: {
        logId: randomUUID(),
        gameCode,
        userId,
        levelId,
        status: dto.status,
        score,
        moves: dto.moves || 0,
        timeMs: dto.time_ms || 0,
        usedItems: dto.used_items ?? undefined,
        snapshot: dto.snapshot ?? undefined,
        isCheatSuspected,
      },
    });

    let newBestScore = 0;
    let unlockedLevelId: string | null = null;
    let rewards: { coin?: number } | null = null;

    if (dto.status === 'won') {
      // 6. 更新进度
      const newBestScoreVal = Math.max(progress?.bestScore || 0, score);
      const newBestMoves = progress?.bestMoves
        ? Math.min(progress.bestMoves, dto.moves || 0)
        : dto.moves || 0;
      const newBestTimeMs = progress?.bestTimeMs
        ? Math.min(progress.bestTimeMs, dto.time_ms || 0)
        : dto.time_ms || 0;
      const newStars = Math.max(progress?.stars || 0, stars);
      const newPassCount = (progress?.passCount || 0) + 1;

      newBestScore = newBestScoreVal;

      await this.prisma.userLevelProgress.upsert({
        where: { gameCode_userId_levelId: { gameCode, userId, levelId } },
        create: {
          id: randomUUID(),
          gameCode,
          userId,
          levelId,
          status: 'passed',
          stars: newStars,
          bestScore: newBestScoreVal,
          bestMoves: newBestMoves,
          bestTimeMs: newBestTimeMs,
          passCount: newPassCount,
          lastPlayTime: new Date(),
        },
        update: {
          status: 'passed',
          stars: newStars,
          bestScore: newBestScoreVal,
          bestMoves: newBestMoves,
          bestTimeMs: newBestTimeMs,
          passCount: newPassCount,
          lastPlayTime: new Date(),
        },
      });

      // 7. 解锁下一关
      const currentIndex = allLevels.findIndex((l) => l.levelId === levelId);
      if (currentIndex >= 0 && currentIndex < allLevels.length - 1) {
        const nextLevel = allLevels[currentIndex + 1];
        unlockedLevelId = nextLevel.levelId;

        const nextProgress = await this.prisma.userLevelProgress.findUnique({
          where: { gameCode_userId_levelId: { gameCode, userId, levelId: nextLevel.levelId } },
        });

        if (!nextProgress || nextProgress.status === 'locked') {
          await this.prisma.userLevelProgress.upsert({
            where: { gameCode_userId_levelId: { gameCode, userId, levelId: nextLevel.levelId } },
            create: {
              id: randomUUID(),
              gameCode,
              userId,
              levelId: nextLevel.levelId,
              status: 'unlocked',
            },
            update: {
              status: nextProgress?.status === 'passed' ? 'passed' : 'unlocked',
            },
          });
        }
      }

      // 8. 发放奖励（coin = stars * 50）
      const coinReward = stars * 50;
      if (coinReward > 0) {
        try {
          await this.itemsService.grantItem(userId, gameCode, 'coin', coinReward, 'level', levelId);
          rewards = { coin: coinReward };
        } catch (e) {
          this.logger.error(`grant level reward failed: ${(e as Error).message}`);
        }
      }
    } else {
      // 非胜利：仅更新最后游玩时间
      if (progress) {
        await this.prisma.userLevelProgress.update({
          where: { id: progress.id },
          data: { lastPlayTime: new Date() },
        });
      }
    }

    return {
      level_id: levelId,
      status: dto.status,
      stars,
      new_best_score: newBestScore,
      rewards,
      unlocked_level_id: unlockedLevelId,
    };
  }

  // ============ 获取游戏存档 ============
  async getGameSave(userId: string, gameCode: string) {
    const save = await this.prisma.userGameSave.findUnique({
      where: { gameCode_userId: { gameCode, userId } },
    });

    if (!save) {
      return { has_save: false, level_id: null, save_data: null, updated_at: null };
    }

    return {
      has_save: true,
      level_id: save.levelId,
      save_data: save.saveData,
      updated_at: save.updatedAt,
    };
  }

  // ============ 保存游戏存档 ============
  async saveGame(userId: string, gameCode: string, dto: GameSaveDto) {
    const existing = await this.prisma.userGameSave.findUnique({
      where: { gameCode_userId: { gameCode, userId } },
    });

    if (!existing) {
      await this.prisma.userGameSave.create({
        data: {
          saveId: randomUUID(),
          gameCode,
          userId,
          levelId: dto.level_id,
          saveData: dto.save_data,
          version: 0,
        },
      });
    } else {
      // 乐观锁更新
      const updated = await this.prisma.userGameSave.updateMany({
        where: { gameCode, userId, version: existing.version },
        data: {
          levelId: dto.level_id,
          saveData: dto.save_data,
          version: { increment: 1 },
        },
      });

      if (updated.count === 0) {
        throwBiz(ErrorCode.BAD_REQUEST, '存档版本冲突，请重试');
      }
    }

    return { saved: true };
  }

  // ============ 私有方法 ============

  private calculateStars(starRules: any, score: number): number {
    if (!starRules) return 1;
    if (starRules.three_star && score >= starRules.three_star) return 3;
    if (starRules.two_star && score >= starRules.two_star) return 2;
    return 1;
  }
}
