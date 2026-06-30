import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { ItemsService } from '../items/items.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { TriggerEventDto } from './dto/trigger-event.dto';

export interface RewardItem {
  item_id: string;
  quantity: number;
}

function getWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNum = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNum).padStart(2, '0')}`;
}

function parseRewards(reward: any): RewardItem[] {
  if (!reward) return [];
  if (Array.isArray(reward)) return reward as RewardItem[];
  if (typeof reward === 'object' && reward.item_id) return [reward as RewardItem];
  return [];
}

function getTargetFromCondition(conditionValue: any): number {
  if (!conditionValue) return 1;
  if (typeof conditionValue === 'object') {
    const v = (conditionValue as any).target ?? (conditionValue as any).value ?? 1;
    return Number(v) || 1;
  }
  return 1;
}

@Injectable()
export class EventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly itemsService: ItemsService,
  ) {}

  async trigger(gameCode: string, userId: string, dto: TriggerEventDto) {
    // 1. 写入事件日志
    await this.prisma.eventsLog.create({
      data: {
        logId: uuidv4(),
        gameCode,
        userId,
        eventType: dto.event_type,
        params: dto.params ?? undefined,
      },
    });

    const increment = dto.params?.value ? Number(dto.params.value) || 1 : 1;

    // 2. 更新任务进度
    const now = dayjs();
    const taskDefs = await this.prisma.taskDefinition.findMany({
      where: {
        gameCode,
        conditionType: dto.event_type,
        isEnabled: 1,
        AND: [
          { OR: [{ startTime: null }, { startTime: { lte: now.toDate() } }] },
          { OR: [{ endTime: null }, { endTime: { gte: now.toDate() } }] },
        ],
      },
    });

    const completedTasks: string[] = [];

    for (const def of taskDefs) {
      const cycleKey =
        def.taskType === 'daily'
          ? now.format('YYYYMMDD')
          : def.taskType === 'weekly'
            ? getWeekKey()
            : null;
      const target = getTargetFromCondition(def.conditionValue);

      const existing = await this.prisma.userTask.findUnique({
        where: {
          gameCode_userId_taskId_cycleKey: {
            gameCode,
            userId,
            taskId: def.taskId,
            cycleKey: cycleKey ?? '',
          },
        },
      });

      if (existing) {
        if (existing.status === 'completed' || existing.status === 'claimed') {
          continue;
        }
        const newProgress = Math.min(existing.progress + increment, target);
        const newStatus = newProgress >= target ? 'completed' : 'in_progress';
        await this.prisma.userTask.update({
          where: { id: existing.id },
          data: { progress: newProgress, status: newStatus },
        });
        if (newStatus === 'completed') completedTasks.push(def.taskId);
      } else {
        const newProgress = Math.min(increment, target);
        const newStatus = newProgress >= target ? 'completed' : 'in_progress';
        await this.prisma.userTask.create({
          data: {
            id: uuidv4(),
            gameCode,
            userId,
            taskId: def.taskId,
            progress: newProgress,
            target,
            status: newStatus,
            cycleKey: cycleKey ?? '',
          },
        });
        if (newStatus === 'completed') completedTasks.push(def.taskId);
      }
    }

    // 3. 更新成就进度
    const achievementDefs = await this.prisma.achievementDefinition.findMany({
      where: {
        gameCode,
        conditionType: dto.event_type,
        isEnabled: 1,
      },
    });

    const completedAchievements: string[] = [];

    for (const def of achievementDefs) {
      const target = getTargetFromCondition(def.conditionValue);

      const existing = await this.prisma.userAchievement.findUnique({
        where: {
          gameCode_userId_achievementId: {
            gameCode,
            userId,
            achievementId: def.achievementId,
          },
        },
      });

      if (existing) {
        if (existing.status === 'completed' || existing.status === 'claimed') {
          continue;
        }
        const newProgress = Math.min(existing.progress + increment, target);
        const newStatus = newProgress >= target ? 'completed' : 'in_progress';
        await this.prisma.userAchievement.update({
          where: { id: existing.id },
          data: { progress: newProgress, status: newStatus },
        });
        if (newStatus === 'completed') completedAchievements.push(def.achievementId);
      } else {
        const newProgress = Math.min(increment, target);
        const newStatus = newProgress >= target ? 'completed' : 'in_progress';
        await this.prisma.userAchievement.create({
          data: {
            id: uuidv4(),
            gameCode,
            userId,
            achievementId: def.achievementId,
            progress: newProgress,
            target,
            status: newStatus,
          },
        });
        if (newStatus === 'completed') completedAchievements.push(def.achievementId);
      }
    }

    return {
      completed_tasks: completedTasks,
      completed_achievements: completedAchievements,
      rewards: [],
    };
  }

  async getTasks(gameCode: string, userId: string) {
    const now = dayjs();
    const dailyKey = now.format('YYYYMMDD');
    const weeklyKey = getWeekKey();

    const defs = await this.prisma.taskDefinition.findMany({
      where: {
        gameCode,
        isEnabled: 1,
        AND: [
          { OR: [{ startTime: null }, { startTime: { lte: now.toDate() } }] },
          { OR: [{ endTime: null }, { endTime: { gte: now.toDate() } }] },
        ],
      },
      orderBy: { sortOrder: 'asc' },
    });

    const tasks = await Promise.all(
      defs.map(async (def) => {
        const cycleKey =
          def.taskType === 'daily' ? dailyKey : def.taskType === 'weekly' ? weeklyKey : null;
        const target = getTargetFromCondition(def.conditionValue);

        const userTask = await this.prisma.userTask.findUnique({
          where: {
            gameCode_userId_taskId_cycleKey: {
              gameCode,
              userId,
              taskId: def.taskId,
              cycleKey: cycleKey ?? '',
            },
          },
        });

        return {
          task_id: def.taskId,
          task_name: def.taskName,
          task_type: def.taskType,
          progress: userTask?.progress ?? 0,
          target,
          status: userTask?.status ?? 'in_progress',
          reward: def.reward,
        };
      }),
    );

    return { tasks };
  }

  async claimTask(gameCode: string, userId: string, taskId: string) {
    const def = await this.prisma.taskDefinition.findUnique({
      where: { taskId },
    });
    if (!def || def.gameCode !== gameCode || def.isEnabled !== 1) {
      throwBiz(ErrorCode.NOT_FOUND, '任务不存在');
    }

    const now = dayjs();
    const cycleKey =
      def.taskType === 'daily'
        ? now.format('YYYYMMDD')
        : def.taskType === 'weekly'
          ? getWeekKey()
          : null;

    const userTask = await this.prisma.userTask.findUnique({
      where: {
        gameCode_userId_taskId_cycleKey: {
          gameCode,
          userId,
          taskId,
          cycleKey: cycleKey ?? '',
        },
      },
    });

    if (!userTask) throwBiz(ErrorCode.TASK_NOT_COMPLETED);
    if (userTask.status !== 'completed') throwBiz(ErrorCode.TASK_NOT_COMPLETED);

    await this.prisma.userTask.update({
      where: { id: userTask.id },
      data: { status: 'claimed', claimedAt: now.toDate() },
    });

    const rewards = parseRewards(def.reward);
    for (const r of rewards) {
      if (r.item_id && r.quantity > 0) {
        await this.itemsService.grantItem(userId, gameCode, r.item_id, r.quantity, 'task', taskId);
      }
    }

    return { rewards };
  }

  async getAchievements(gameCode: string, userId: string) {
    const defs = await this.prisma.achievementDefinition.findMany({
      where: { gameCode, isEnabled: 1 },
      orderBy: { sortOrder: 'asc' },
    });

    const achievements = await Promise.all(
      defs.map(async (def) => {
        const target = getTargetFromCondition(def.conditionValue);
        const userAch = await this.prisma.userAchievement.findUnique({
          where: {
            gameCode_userId_achievementId: {
              gameCode,
              userId,
              achievementId: def.achievementId,
            },
          },
        });

        return {
          achievement_id: def.achievementId,
          achievement_name: def.achievementName,
          description: def.description,
          icon_url: def.iconUrl,
          progress: userAch?.progress ?? 0,
          target,
          status: userAch?.status ?? 'in_progress',
          reward: def.reward,
        };
      }),
    );

    return { achievements };
  }

  async checkin(gameCode: string, userId: string) {
    const today = dayjs().startOf('day').toDate();
    const yesterday = dayjs().subtract(1, 'day').startOf('day').toDate();

    // 1. 检查今日是否已签到
    const existing = await this.prisma.userCheckin.findUnique({
      where: {
        gameCode_userId_checkinDate: {
          gameCode,
          userId,
          checkinDate: today,
        },
      },
    });
    if (existing) {
      throwBiz(ErrorCode.BAD_REQUEST, '今日已签到');
    }

    // 2. 计算连续签到天数
    const yesterdayCheckin = await this.prisma.userCheckin.findUnique({
      where: {
        gameCode_userId_checkinDate: {
          gameCode,
          userId,
          checkinDate: yesterday,
        },
      },
    });
    const consecutiveDays = yesterdayCheckin ? yesterdayCheckin.consecutiveDays + 1 : 1;

    // 3. 创建签到记录
    const reward = { item_id: 'coin', quantity: 50 };
    await this.prisma.userCheckin.create({
      data: {
        id: uuidv4(),
        gameCode,
        userId,
        checkinDate: today,
        consecutiveDays,
        reward,
      },
    });

    // 4. 发放奖励
    await this.itemsService.grantItem(userId, gameCode, 'coin', 50, 'checkin');

    return {
      consecutive_days: consecutiveDays,
      reward,
      is_new_day: true,
    };
  }
}
