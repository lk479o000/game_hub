import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { AuditLogService } from './audit-log.service';
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
  SendMailDto,
  CreateVersionDto,
  UpdateVersionDto,
  CreateAbExperimentDto,
  UpdateAbExperimentDto,
  CreateGrayRuleDto,
  UpdateGrayRuleDto,
  CreateResourceDto,
  UpdateResourceDto,
  CreateLiveTaskDto,
  UpdateLiveTaskDto,
  CreateSubscribeTemplateDto,
  UpdateSubscribeTemplateDto,
} from './dto/admin-operations.dto';

@Injectable()
export class AdminOperationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ============ Announcements ============

  async listAnnouncements(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.announcement.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { priority: 'desc' }, { startTime: 'desc' }],
    });
  }

  async createAnnouncement(dto: CreateAnnouncementDto, operatorId: string, operatorName: string) {
    const ann = await this.prisma.announcement.create({
      data: {
        announcementId: randomUUID(),
        gameCode: dto.game_code,
        title: dto.title,
        content: dto.content,
        imageUrl: dto.image_url,
        priority: dto.priority ?? 0,
        startTime: new Date(dto.start_time),
        endTime: new Date(dto.end_time),
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'announcement',
      ann.announcementId,
      null,
      ann,
      dto.game_code,
    );

    return ann;
  }

  async updateAnnouncement(id: string, dto: UpdateAnnouncementDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.announcement.findUnique({ where: { announcementId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '公告不存在');

    const data: any = {};
    if (dto.title !== undefined) data.title = dto.title;
    if (dto.content !== undefined) data.content = dto.content;
    if (dto.image_url !== undefined) data.imageUrl = dto.image_url;
    if (dto.priority !== undefined) data.priority = dto.priority;
    if (dto.start_time !== undefined) data.startTime = new Date(dto.start_time);
    if (dto.end_time !== undefined) data.endTime = new Date(dto.end_time);
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const ann = await this.prisma.announcement.update({ where: { announcementId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'announcement',
      id,
      before,
      ann,
      before.gameCode,
    );

    return ann;
  }

  async removeAnnouncement(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.announcement.findUnique({ where: { announcementId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '公告不存在');

    await this.prisma.announcement.delete({ where: { announcementId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'announcement',
      id,
      before,
      null,
      before.gameCode,
    );

    return { success: true };
  }

  // ============ Mails ============

  async sendMail(dto: SendMailDto, operatorId: string, operatorName: string) {
    const mails = await Promise.all(
      dto.user_ids.map((userId) =>
        this.prisma.userMail.create({
          data: {
            mailId: randomUUID(),
            gameCode: dto.game_code,
            userId,
            title: dto.title,
            content: dto.content,
            reward: dto.reward ?? undefined,
            isRead: 0,
            isClaimed: 0,
          },
        }),
      ),
    );

    await this.auditLog.log(
      operatorId,
      operatorName,
      'send_mail',
      'user_mail',
      null,
      null,
      { game_code: dto.game_code, user_ids: dto.user_ids, title: dto.title },
      dto.game_code,
    );

    return { success: true, count: mails.length };
  }

  // ============ Versions ============

  async listVersions(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.versionConfig.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { platform: 'asc' }],
    });
  }

  async createVersion(dto: CreateVersionDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.versionConfig.findUnique({
      where: { gameCode_platform: { gameCode: dto.game_code, platform: dto.platform } },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '版本配置已存在');

    const version = await this.prisma.versionConfig.create({
      data: {
        configId: randomUUID(),
        gameCode: dto.game_code,
        platform: dto.platform,
        minVersion: dto.min_version,
        latestVersion: dto.latest_version,
        updateTitle: dto.update_title,
        updateContent: dto.update_content,
        forceUpdate: dto.force_update ? 1 : 0,
        hotUpdateUrl: dto.hot_update_url,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'version_config',
      version.configId,
      null,
      version,
      dto.game_code,
    );

    return version;
  }

  async updateVersion(id: string, dto: UpdateVersionDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.versionConfig.findUnique({ where: { configId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '版本配置不存在');

    const data: any = {};
    if (dto.min_version !== undefined) data.minVersion = dto.min_version;
    if (dto.latest_version !== undefined) data.latestVersion = dto.latest_version;
    if (dto.update_title !== undefined) data.updateTitle = dto.update_title;
    if (dto.update_content !== undefined) data.updateContent = dto.update_content;
    if (dto.force_update !== undefined) data.forceUpdate = dto.force_update ? 1 : 0;
    if (dto.hot_update_url !== undefined) data.hotUpdateUrl = dto.hot_update_url;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const version = await this.prisma.versionConfig.update({ where: { configId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'version_config',
      id,
      before,
      version,
      before.gameCode,
    );

    return version;
  }

  // ============ AB Experiments ============

  async listAbExperiments(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.abExperiment.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { startTime: 'desc' }],
    });
  }

  async createAbExperiment(dto: CreateAbExperimentDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.abExperiment.findUnique({
      where: {
        gameCode_experimentCode: { gameCode: dto.game_code, experimentCode: dto.experiment_code },
      },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '实验编码已存在');

    const exp = await this.prisma.abExperiment.create({
      data: {
        experimentId: randomUUID(),
        gameCode: dto.game_code,
        experimentCode: dto.experiment_code,
        experimentName: dto.experiment_name,
        groups: dto.groups,
        startTime: new Date(dto.start_time),
        endTime: new Date(dto.end_time),
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'ab_experiment',
      exp.experimentId,
      null,
      exp,
      dto.game_code,
    );

    return exp;
  }

  async updateAbExperiment(id: string, dto: UpdateAbExperimentDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.abExperiment.findUnique({ where: { experimentId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, 'AB 实验不存在');

    const data: any = {};
    if (dto.experiment_name !== undefined) data.experimentName = dto.experiment_name;
    if (dto.groups !== undefined) data.groups = dto.groups;
    if (dto.start_time !== undefined) data.startTime = new Date(dto.start_time);
    if (dto.end_time !== undefined) data.endTime = new Date(dto.end_time);
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const exp = await this.prisma.abExperiment.update({ where: { experimentId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'ab_experiment',
      id,
      before,
      exp,
      before.gameCode,
    );

    return exp;
  }

  // ============ Gray Rules ============

  async listGrayRules(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.grayRule.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createGrayRule(dto: CreateGrayRuleDto, operatorId: string, operatorName: string) {
    const rule = await this.prisma.grayRule.create({
      data: {
        ruleId: randomUUID(),
        gameCode: dto.game_code,
        ruleName: dto.rule_name,
        targetType: dto.target_type,
        targetVersion: dto.target_version,
        dimension: dto.dimension,
        dimensionValue: dto.dimension_value ?? undefined,
        grayPercent: dto.gray_percent ?? 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
        startTime: dto.start_time ? new Date(dto.start_time) : null,
        endTime: dto.end_time ? new Date(dto.end_time) : null,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'gray_rule',
      rule.ruleId,
      null,
      rule,
      dto.game_code,
    );

    return rule;
  }

  async updateGrayRule(id: string, dto: UpdateGrayRuleDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.grayRule.findUnique({ where: { ruleId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '灰度规则不存在');

    const data: any = {};
    if (dto.rule_name !== undefined) data.ruleName = dto.rule_name;
    if (dto.target_type !== undefined) data.targetType = dto.target_type;
    if (dto.target_version !== undefined) data.targetVersion = dto.target_version;
    if (dto.dimension !== undefined) data.dimension = dto.dimension;
    if (dto.dimension_value !== undefined) data.dimensionValue = dto.dimension_value;
    if (dto.gray_percent !== undefined) data.grayPercent = dto.gray_percent;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;
    if (dto.start_time !== undefined) data.startTime = dto.start_time ? new Date(dto.start_time) : null;
    if (dto.end_time !== undefined) data.endTime = dto.end_time ? new Date(dto.end_time) : null;

    const rule = await this.prisma.grayRule.update({ where: { ruleId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'gray_rule',
      id,
      before,
      rule,
      before.gameCode,
    );

    return rule;
  }

  // ============ Resources ============

  async listResources(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.resourceVersion.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { resourceType: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createResource(dto: CreateResourceDto, operatorId: string, operatorName: string) {
    const resource = await this.prisma.resourceVersion.create({
      data: {
        versionId: randomUUID(),
        gameCode: dto.game_code,
        resourceType: dto.resource_type,
        resourceName: dto.resource_name,
        version: dto.version,
        downloadUrl: dto.download_url,
        md5: dto.md5,
        sizeBytes: dto.size_bytes ? BigInt(dto.size_bytes) : null,
        minClientVersion: dto.min_client_version,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'resource_version',
      resource.versionId,
      null,
      { ...resource, sizeBytes: resource.sizeBytes?.toString() },
      dto.game_code,
    );

    return { ...resource, sizeBytes: resource.sizeBytes?.toString() };
  }

  async updateResource(id: string, dto: UpdateResourceDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.resourceVersion.findUnique({ where: { versionId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '资源版本不存在');

    const data: any = {};
    if (dto.resource_type !== undefined) data.resourceType = dto.resource_type;
    if (dto.resource_name !== undefined) data.resourceName = dto.resource_name;
    if (dto.version !== undefined) data.version = dto.version;
    if (dto.download_url !== undefined) data.downloadUrl = dto.download_url;
    if (dto.md5 !== undefined) data.md5 = dto.md5;
    if (dto.size_bytes !== undefined) data.sizeBytes = dto.size_bytes ? BigInt(dto.size_bytes) : null;
    if (dto.min_client_version !== undefined) data.minClientVersion = dto.min_client_version;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const resource = await this.prisma.resourceVersion.update({ where: { versionId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'resource_version',
      id,
      { ...before, sizeBytes: before.sizeBytes?.toString() },
      { ...resource, sizeBytes: resource.sizeBytes?.toString() },
      before.gameCode,
    );

    return { ...resource, sizeBytes: resource.sizeBytes?.toString() };
  }

  async removeResource(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.resourceVersion.findUnique({ where: { versionId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '资源版本不存在');

    await this.prisma.resourceVersion.delete({ where: { versionId: id } });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'delete',
      'resource_version',
      id,
      { ...before, sizeBytes: before.sizeBytes?.toString() },
      null,
      before.gameCode,
    );

    return { success: true };
  }

  // ============ Live Tasks ============

  async listLiveTasks(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.liveTask.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { startTime: 'desc' }],
    });
  }

  async createLiveTask(dto: CreateLiveTaskDto, operatorId: string, operatorName: string) {
    const task = await this.prisma.liveTask.create({
      data: {
        taskId: randomUUID(),
        gameCode: dto.game_code,
        taskName: dto.task_name,
        taskType: dto.task_type,
        targetValue: dto.target_value,
        reward: dto.reward,
        startTime: new Date(dto.start_time),
        endTime: new Date(dto.end_time),
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'live_task',
      task.taskId,
      null,
      task,
      dto.game_code,
    );

    return task;
  }

  async updateLiveTask(id: string, dto: UpdateLiveTaskDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.liveTask.findUnique({ where: { taskId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '直播任务不存在');

    const data: any = {};
    if (dto.task_name !== undefined) data.taskName = dto.task_name;
    if (dto.task_type !== undefined) data.taskType = dto.task_type;
    if (dto.target_value !== undefined) data.targetValue = dto.target_value;
    if (dto.reward !== undefined) data.reward = dto.reward;
    if (dto.start_time !== undefined) data.startTime = new Date(dto.start_time);
    if (dto.end_time !== undefined) data.endTime = new Date(dto.end_time);
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const task = await this.prisma.liveTask.update({ where: { taskId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'live_task',
      id,
      before,
      task,
      before.gameCode,
    );

    return task;
  }

  // ============ Subscribe Templates ============

  async listSubscribeTemplates(query: { game_code?: string }) {
    const where: any = {};
    if (query.game_code) where.gameCode = query.game_code;
    return this.prisma.subscribeTemplate.findMany({
      where,
      orderBy: [{ gameCode: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createSubscribeTemplate(dto: CreateSubscribeTemplateDto, operatorId: string, operatorName: string) {
    const existing = await this.prisma.subscribeTemplate.findUnique({
      where: {
        gameCode_templateCode: { gameCode: dto.game_code, templateCode: dto.template_code },
      },
    });
    if (existing) throwBiz(ErrorCode.BAD_REQUEST, '模板编码已存在');

    const template = await this.prisma.subscribeTemplate.create({
      data: {
        templateId: randomUUID(),
        gameCode: dto.game_code,
        templateCode: dto.template_code,
        templateName: dto.template_name,
        scene: dto.scene,
        isLongTerm: dto.is_long_term ? 1 : 0,
        isEnabled: dto.is_enabled === false ? 0 : 1,
      },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'create',
      'subscribe_template',
      template.templateId,
      null,
      template,
      dto.game_code,
    );

    return template;
  }

  async updateSubscribeTemplate(id: string, dto: UpdateSubscribeTemplateDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.subscribeTemplate.findUnique({ where: { templateId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '订阅模板不存在');

    const data: any = {};
    if (dto.template_name !== undefined) data.templateName = dto.template_name;
    if (dto.scene !== undefined) data.scene = dto.scene;
    if (dto.is_long_term !== undefined) data.isLongTerm = dto.is_long_term ? 1 : 0;
    if (dto.is_enabled !== undefined) data.isEnabled = dto.is_enabled ? 1 : 0;

    const template = await this.prisma.subscribeTemplate.update({ where: { templateId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'subscribe_template',
      id,
      before,
      template,
      before.gameCode,
    );

    return template;
  }
}
