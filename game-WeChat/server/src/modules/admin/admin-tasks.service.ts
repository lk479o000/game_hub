import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { AuditLogService } from './audit-log.service';
import {
  CreateTaskDto,
  UpdateTaskDto,
  CreateAchievementDto,
  UpdateAchievementDto,
} from './dto/admin-tasks.dto';

@Injectable()
export class AdminTasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ============ Tasks ============

  async listTasks(query: { game_code?: string; task_type?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    if (query.task_type) where.taskType = query.task_type;

    const list = await this.prisma.taskDefinition.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { sortOrder: 'asc' }, { taskCode: 'asc' }],
    });

    return list.map((t) => this.formatTask(t));
  }

  async createTask(dto: CreateTaskDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.taskDefinition.findUnique({
      where: { gameCode_taskCode: { gameCode: dto.game_code, taskCode: dto.task_code } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '任务编码已存在');

    const task = await this.prisma.taskDefinition.create({
      data: {
        taskId: randomUUID(),
        gameCode: dto.game_code,
        taskType: dto.task_type,
        taskCode: dto.task_code,
        taskName: dto.task_name,
        conditionType: dto.condition_type,
        conditionValue: dto.condition_value,
        reward: dto.reward,
        startTime: dto.start_time ? new Date(dto.start_time) : null,
        endTime: dto.end_time ? new Date(dto.end_time) : null,
        sortOrder: dto.sort_order ?? 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'task_definition',
      task.taskId,
      null,
      this.formatTask(task),
      dto.game_code,
    );

    return this.formatTask(task);
  }

  async updateTask(id: string, dto: UpdateTaskDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.taskDefinition.findUnique({ where: { taskId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '任务不存在');

    const data: any = {};
    if (dto.task_name !== undefined) data.taskName = dto.task_name;
    if (dto.condition_type !== undefined) data.conditionType = dto.condition_type;
    if (dto.condition_value !== undefined) data.conditionValue = dto.condition_value;
    if (dto.reward !== undefined) data.reward = dto.reward;
    if (dto.start_time !== undefined) data.startTime = dto.start_time ? new Date(dto.start_time) : null;
    if (dto.end_time !== undefined) data.endTime = dto.end_time ? new Date(dto.end_time) : null;
    if (dto.sort_order !== undefined) data.sortOrder = dto.sort_order;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const task = await this.prisma.taskDefinition.update({ where: { taskId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'task_definition',
      id,
      this.formatTask(before),
      this.formatTask(task),
      before.gameCode,
    );

    return this.formatTask(task);
  }

  async removeTask(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.taskDefinition.findUnique({ where: { taskId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '任务不存在');

    await this.prisma.taskDefinition.delete({ where: { taskId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'task_definition',
      id,
      this.formatTask(before),
      null,
      before.gameCode,
    );

    return { success: true };
  }

  // ============ Achievements ============

  async listAchievements(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;

    const list = await this.prisma.achievementDefinition.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { sortOrder: 'asc' }, { achievementCode: 'asc' }],
    });

    return list.map((a) => this.formatAchievement(a));
  }

  async createAchievement(dto: CreateAchievementDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.achievementDefinition.findUnique({
      where: {
        gameCode_achievementCode: { gameCode: dto.game_code, achievementCode: dto.achievement_code },
      },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '成就编码已存在');

    const achievement = await this.prisma.achievementDefinition.create({
      data: {
        achievementId: randomUUID(),
        gameCode: dto.game_code,
        achievementCode: dto.achievement_code,
        achievementName: dto.achievement_name,
        description: dto.description,
        conditionType: dto.condition_type,
        conditionValue: dto.condition_value,
        reward: dto.reward,
        iconUrl: dto.icon_url,
        sortOrder: dto.sort_order ?? 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'achievement_definition',
      achievement.achievementId,
      null,
      this.formatAchievement(achievement),
      dto.game_code,
    );

    return this.formatAchievement(achievement);
  }

  async updateAchievement(id: string, dto: UpdateAchievementDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.achievementDefinition.findUnique({
      where: { achievementId: id },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '成就不存在');

    const data: any = {};
    if (dto.achievement_name !== undefined) data.achievementName = dto.achievement_name;
    if (dto.description !== undefined) data.description = dto.description;
    if (dto.condition_type !== undefined) data.conditionType = dto.condition_type;
    if (dto.condition_value !== undefined) data.conditionValue = dto.condition_value;
    if (dto.reward !== undefined) data.reward = dto.reward;
    if (dto.icon_url !== undefined) data.iconUrl = dto.icon_url;
    if (dto.sort_order !== undefined) data.sortOrder = dto.sort_order;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const achievement = await this.prisma.achievementDefinition.update({
      where: { achievementId: id },
      data,
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'achievement_definition',
      id,
      this.formatAchievement(before),
      this.formatAchievement(achievement),
      before.gameCode,
    );

    return this.formatAchievement(achievement);
  }

  async removeAchievement(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.achievementDefinition.findUnique({
      where: { achievementId: id },
    });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '成就不存在');

    await this.prisma.achievementDefinition.delete({ where: { achievementId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'achievement_definition',
      id,
      this.formatAchievement(before),
      null,
      before.gameCode,
    );

    return { success: true };
  }

  private formatTask(t: any) {
    return {
      task_id: t.taskId,
      game_code: t.gameCode,
      task_type: t.taskType,
      task_code: t.taskCode,
      task_name: t.taskName,
      condition_type: t.conditionType,
      condition_value: t.conditionValue,
      reward: t.reward,
      start_time: t.startTime,
      end_time: t.endTime,
      sort_order: t.sortOrder,
      is_enabled: t.isEnabled,
      created_at: t.createdAt,
      updated_at: t.updatedAt,
    };
  }

  private formatAchievement(a: any) {
    return {
      achievement_id: a.achievementId,
      game_code: a.gameCode,
      achievement_code: a.achievementCode,
      achievement_name: a.achievementName,
      description: a.description,
      condition_type: a.conditionType,
      condition_value: a.conditionValue,
      reward: a.reward,
      icon_url: a.iconUrl,
      sort_order: a.sortOrder,
      is_enabled: a.isEnabled,
      created_at: a.createdAt,
      updated_at: a.updatedAt,
    };
  }
}
