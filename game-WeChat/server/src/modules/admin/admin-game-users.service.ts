import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { PaginatedResult, PaginationDto } from '@common/dto/pagination.dto';
import { AuditLogService } from './audit-log.service';
import { UpdateGameUserDto, BanUserDto } from './dto/admin-game-users.dto';

@Injectable()
export class AdminGameUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  async list(
    query: PaginationDto & {
      game_code?: string;
      keyword?: string;
      status?: string;
      is_minor?: string;
    },
  ) {
    const { page, pageSize, game_code, keyword, status, is_minor } = query;
    const where: any = {};
    if (game_code) where.gameCode = game_code;
    if (status !== undefined && status !== '') where.status = Number(status);
    if (is_minor !== undefined && is_minor !== '') where.isMinor = Number(is_minor);
    if (keyword) {
      where.OR = [
        { nickname: { contains: keyword } },
        { userId: { contains: keyword } },
        { openid: { contains: keyword } },
        { deviceId: { contains: keyword } },
      ];
    }

    const [list, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.user.count({ where }),
    ]);

    return new PaginatedResult(
      list.map((u) => this.formatUser(u)),
      total,
      page,
      pageSize,
    );
  }

  async detail(id: string) {
    const user = await this.prisma.user.findUnique({ where: { userId: id } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const [itemCount, orderCount, levelProgress] = await Promise.all([
      this.prisma.userItem.count({ where: { gameCode: user.gameCode, userId: id, quantity: { gt: 0 } } }),
      this.prisma.paymentOrder.count({ where: { gameCode: user.gameCode, userId: id } }),
      this.prisma.userLevelProgress.findMany({
        where: { gameCode: user.gameCode, userId: id },
        orderBy: { levelId: 'asc' },
      }),
    ]);

    return {
      ...this.formatUser(user),
      stats: {
        item_count: itemCount,
        order_count: orderCount,
        level_progress: levelProgress.map((p) => ({
          level_id: p.levelId,
          status: p.status,
          stars: p.stars,
          best_score: p.bestScore,
          pass_count: p.passCount,
        })),
      },
    };
  }

  async update(id: string, dto: UpdateGameUserDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.user.findUnique({ where: { userId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const data: any = {};
    if (dto.nickname !== undefined) data.nickname = dto.nickname;
    if (dto.avatar_url !== undefined) data.avatarUrl = dto.avatar_url;
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.ad_free_expire_time !== undefined) {
      data.adFreeExpireTime = dto.ad_free_expire_time ? new Date(dto.ad_free_expire_time) : null;
    }
    if (dto.region_code !== undefined) data.regionCode = dto.region_code;

    const user = await this.prisma.user.update({ where: { userId: id }, data });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'update',
      'game_user',
      id,
      this.formatUser(before),
      this.formatUser(user),
      before.gameCode,
    );

    return this.formatUser(user);
  }

  async ban(id: string, dto: BanUserDto, operatorId: string, operatorName: string) {
    const before = await this.prisma.user.findUnique({ where: { userId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const user = await this.prisma.user.update({
      where: { userId: id },
      data: { status: 0 },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'ban',
      'game_user',
      id,
      { status: before.status },
      { status: 0, reason: dto.reason },
      before.gameCode,
    );

    return this.formatUser(user);
  }

  async unban(id: string, operatorId: string, operatorName: string) {
    const before = await this.prisma.user.findUnique({ where: { userId: id } });
    if (!before) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const user = await this.prisma.user.update({
      where: { userId: id },
      data: { status: 1 },
    });

    await this.auditLog.log(
      operatorId,
      operatorName,
      'unban',
      'game_user',
      id,
      { status: before.status },
      { status: 1 },
      before.gameCode,
    );

    return this.formatUser(user);
  }

  private formatUser(u: any) {
    return {
      user_id: u.userId,
      game_code: u.gameCode,
      openid: u.openid,
      nickname: u.nickname,
      avatar_url: u.avatarUrl,
      device_id: u.deviceId,
      region_code: u.regionCode,
      last_login_time: u.lastLoginTime,
      ad_free_expire_time: u.adFreeExpireTime,
      is_guest: u.isGuest,
      realname_status: u.realnameStatus,
      is_minor: u.isMinor,
      age_group: u.ageGroup,
      status: u.status,
      created_at: u.createdAt,
      updated_at: u.updatedAt,
    };
  }
}
