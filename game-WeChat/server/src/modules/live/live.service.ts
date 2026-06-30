import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { ItemsService } from '../items/items.service';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { ReportTaskDto } from './dto/report-task.dto';

@Injectable()
export class LiveService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly itemsService: ItemsService,
  ) {}

  /**
   * 获取直播任务列表（含用户进度）
   */
  async getTasks(userId: string, gameCode: string) {
    const now = dayjs();
    const tasks = await this.prisma.liveTask.findMany({
      where: {
        gameCode,
        isEnabled: 1,
        startTime: { lte: now.toDate() },
        endTime: { gte: now.toDate() },
      },
      orderBy: { startTime: 'asc' },
    });

    const userTasks = await this.prisma.userLiveTask.findMany({
      where: { gameCode, userId, taskId: { in: tasks.map((t) => t.taskId) } },
    });
    const progressMap = new Map(userTasks.map((ut) => [ut.taskId, ut]));

    return {
      tasks: tasks.map((t) => {
        const ut = progressMap.get(t.taskId);
        return {
          task_id: t.taskId,
          title: t.taskName,
          target_minutes: t.targetValue,
          status: ut?.status || 'in_progress',
          progress: ut?.progress || 0,
          reward: t.reward,
        };
      }),
    };
  }

  /**
   * 上报直播任务进度
   */
  async reportTask(userId: string, gameCode: string, taskId: string, dto: ReportTaskDto) {
    const task = await this.prisma.liveTask.findFirst({
      where: { taskId, gameCode, isEnabled: 1 },
    });
    if (!task) {
      throwBiz(ErrorCode.NOT_FOUND, '直播任务不存在');
    }

    const existing = await this.prisma.userLiveTask.findFirst({
      where: { gameCode, userId, taskId },
    });

    const newProgress = Math.max(dto.progress, existing?.progress || 0);
    const completed = newProgress >= task.targetValue;
    const status = existing?.status === 'claimed' ? 'claimed' : completed ? 'completed' : 'in_progress';

    if (existing) {
      await this.prisma.userLiveTask.update({
        where: { id: existing.id },
        data: { progress: newProgress, status },
      });
    } else {
      await this.prisma.userLiveTask.create({
        data: {
          id: uuidv4(),
          gameCode,
          userId,
          taskId,
          progress: newProgress,
          status,
        },
      });
    }

    return {
      task_id: taskId,
      status,
      can_claim: status === 'completed',
    };
  }

  /**
   * 领取直播任务奖励
   */
  async claimTask(userId: string, gameCode: string, taskId: string) {
    const task = await this.prisma.liveTask.findFirst({
      where: { taskId, gameCode, isEnabled: 1 },
    });
    if (!task) {
      throwBiz(ErrorCode.NOT_FOUND, '直播任务不存在');
    }

    const userTask = await this.prisma.userLiveTask.findFirst({
      where: { gameCode, userId, taskId },
    });
    if (!userTask || userTask.status !== 'completed') {
      throwBiz(ErrorCode.TASK_NOT_COMPLETED, '任务未完成，不可领取');
    }

    const rewards = (task.reward as any[]) || [];
    const granted: any[] = [];
    for (const reward of rewards) {
      const result = await this.itemsService.grantItem(
        userId,
        gameCode,
        reward.item_id,
        reward.quantity,
        'live_task',
        taskId,
      );
      granted.push(result);
    }

    await this.prisma.userLiveTask.update({
      where: { id: userTask.id },
      data: { status: 'claimed', claimedAt: dayjs().toDate() },
    });

    return { rewards: granted };
  }
}
