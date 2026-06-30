import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminGuard } from '@common/guards/admin.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminOperationsService } from './admin-operations.service';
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

@ApiTags('Admin')
@ApiBearerAuth('JWT')
@UseGuards(AdminGuard)
@Controller('admin/operations')
export class AdminOperationsController {
  constructor(private readonly adminOperationsService: AdminOperationsService) {}

  // ============ Announcements ============

  @Get('announcements')
  @ApiOperation({ summary: '公告列表' })
  async listAnnouncements(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listAnnouncements(query);
  }

  @Post('announcements')
  @ApiOperation({ summary: '创建公告' })
  async createAnnouncement(@Body() dto: CreateAnnouncementDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createAnnouncement(dto, user.adminId!, user.username!);
  }

  @Put('announcements/:id')
  @ApiOperation({ summary: '更新公告' })
  async updateAnnouncement(
    @Param('id') id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateAnnouncement(id, dto, user.adminId!, user.username!);
  }

  @Delete('announcements/:id')
  @ApiOperation({ summary: '删除公告' })
  async removeAnnouncement(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.removeAnnouncement(id, user.adminId!, user.username!);
  }

  // ============ Mails ============

  @Post('mails/send')
  @ApiOperation({ summary: '发送邮件' })
  async sendMail(@Body() dto: SendMailDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.sendMail(dto, user.adminId!, user.username!);
  }

  // ============ Versions ============

  @Get('versions')
  @ApiOperation({ summary: '版本配置列表' })
  async listVersions(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listVersions(query);
  }

  @Post('versions')
  @ApiOperation({ summary: '创建版本配置' })
  async createVersion(@Body() dto: CreateVersionDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createVersion(dto, user.adminId!, user.username!);
  }

  @Put('versions/:id')
  @ApiOperation({ summary: '更新版本配置' })
  async updateVersion(
    @Param('id') id: string,
    @Body() dto: UpdateVersionDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateVersion(id, dto, user.adminId!, user.username!);
  }

  // ============ AB Experiments ============

  @Get('ab-experiments')
  @ApiOperation({ summary: 'AB 实验列表' })
  async listAbExperiments(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listAbExperiments(query);
  }

  @Post('ab-experiments')
  @ApiOperation({ summary: '创建 AB 实验' })
  async createAbExperiment(@Body() dto: CreateAbExperimentDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createAbExperiment(dto, user.adminId!, user.username!);
  }

  @Put('ab-experiments/:id')
  @ApiOperation({ summary: '更新 AB 实验' })
  async updateAbExperiment(
    @Param('id') id: string,
    @Body() dto: UpdateAbExperimentDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateAbExperiment(id, dto, user.adminId!, user.username!);
  }

  // ============ Gray Rules ============

  @Get('gray-rules')
  @ApiOperation({ summary: '灰度规则列表' })
  async listGrayRules(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listGrayRules(query);
  }

  @Post('gray-rules')
  @ApiOperation({ summary: '创建灰度规则' })
  async createGrayRule(@Body() dto: CreateGrayRuleDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createGrayRule(dto, user.adminId!, user.username!);
  }

  @Put('gray-rules/:id')
  @ApiOperation({ summary: '更新灰度规则' })
  async updateGrayRule(
    @Param('id') id: string,
    @Body() dto: UpdateGrayRuleDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateGrayRule(id, dto, user.adminId!, user.username!);
  }

  // ============ Resources ============

  @Get('resources')
  @ApiOperation({ summary: '资源版本列表' })
  async listResources(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listResources(query);
  }

  @Post('resources')
  @ApiOperation({ summary: '创建资源版本' })
  async createResource(@Body() dto: CreateResourceDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createResource(dto, user.adminId!, user.username!);
  }

  @Put('resources/:id')
  @ApiOperation({ summary: '更新资源版本' })
  async updateResource(
    @Param('id') id: string,
    @Body() dto: UpdateResourceDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateResource(id, dto, user.adminId!, user.username!);
  }

  @Delete('resources/:id')
  @ApiOperation({ summary: '删除资源版本' })
  async removeResource(@Param('id') id: string, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.removeResource(id, user.adminId!, user.username!);
  }

  // ============ Live Tasks ============

  @Get('live-tasks')
  @ApiOperation({ summary: '直播任务列表' })
  async listLiveTasks(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listLiveTasks(query);
  }

  @Post('live-tasks')
  @ApiOperation({ summary: '创建直播任务' })
  async createLiveTask(@Body() dto: CreateLiveTaskDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createLiveTask(dto, user.adminId!, user.username!);
  }

  @Put('live-tasks/:id')
  @ApiOperation({ summary: '更新直播任务' })
  async updateLiveTask(
    @Param('id') id: string,
    @Body() dto: UpdateLiveTaskDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateLiveTask(id, dto, user.adminId!, user.username!);
  }

  // ============ Subscribe Templates ============

  @Get('subscribe-templates')
  @ApiOperation({ summary: '订阅模板列表' })
  async listSubscribeTemplates(@Query() query: { game_code?: string }) {
    return this.adminOperationsService.listSubscribeTemplates(query);
  }

  @Post('subscribe-templates')
  @ApiOperation({ summary: '创建订阅模板' })
  async createSubscribeTemplate(@Body() dto: CreateSubscribeTemplateDto, @CurrentUser() user: JwtPayload) {
    return this.adminOperationsService.createSubscribeTemplate(dto, user.adminId!, user.username!);
  }

  @Put('subscribe-templates/:id')
  @ApiOperation({ summary: '更新订阅模板' })
  async updateSubscribeTemplate(
    @Param('id') id: string,
    @Body() dto: UpdateSubscribeTemplateDto,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.adminOperationsService.updateSubscribeTemplate(id, dto, user.adminId!, user.username!);
  }
}
