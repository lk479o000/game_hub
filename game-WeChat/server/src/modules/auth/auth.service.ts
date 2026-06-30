import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';
import { RedisService } from '@common/redis/redis.service';
import { CryptoUtil } from '@common/utils/crypto.util';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { WxService, WxSessionResult } from './wx.service';
import { LoginDto } from './dto/login.dto';
import { GuestLoginDto } from './dto/guest-login.dto';
import { RealnameVerifyDto } from './dto/realname-verify.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly wxService: WxService,
  ) {}

  // ============ 微信登录 ============
  async login(dto: LoginDto) {
    // 1. 调用微信 API 获取 openid
    let wxSession: WxSessionResult;
    try {
      wxSession = await this.wxService.jscode2session(dto.code);
    } catch (e) {
      this.logger.error(`login wx error: ${(e as Error).message}`);
      throwBiz(ErrorCode.LOGIN_FAILED, '微信登录失败');
    }

    // 使用 sha256 哈希作为 openid 存储（确定性，支持唯一索引查找）
    const openidHash = CryptoUtil.sha256(wxSession.openid);

    // 2. 查找或创建用户
    let isNewUser = false;
    let user = await this.prisma.user.findUnique({
      where: { gameCode_openid: { gameCode: dto.game_code, openid: openidHash } },
    });

    if (!user) {
      isNewUser = true;
      user = await this.prisma.user.create({
        data: {
          userId: randomUUID(),
          gameCode: dto.game_code,
          openid: openidHash,
          deviceId: dto.device_id,
          isGuest: 0,
          lastLoginTime: new Date(),
        },
      });

      // 处理邀请关系
      if (dto.invite_user_id) {
        await this.handleInvite(dto.game_code, dto.invite_user_id, user.userId);
      }
    } else {
      user = await this.prisma.user.update({
        where: { userId: user.userId },
        data: {
          lastLoginTime: new Date(),
          deviceId: dto.device_id || user.deviceId,
          isGuest: 0,
        },
      });
    }

    // 3. 生成 token
    const { accessToken, refreshToken, expiresIn } = await this.generateTokens(user);

    return {
      user_id: user.userId,
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
      is_new_user: isNewUser,
      user_info: {
        user_id: user.userId,
        nickname: user.nickname,
        avatar_url: user.avatarUrl,
        is_guest: user.isGuest,
        realname_status: user.realnameStatus,
        is_minor: user.isMinor,
      },
    };
  }

  // ============ 游客登录 ============
  async guestLogin(dto: GuestLoginDto) {
    const user = await this.prisma.user.create({
      data: {
        userId: randomUUID(),
        gameCode: dto.game_code,
        deviceId: dto.device_id,
        isGuest: 1,
        lastLoginTime: new Date(),
      },
    });

    const { accessToken, refreshToken, expiresIn } = await this.generateTokens(user);

    return {
      user_id: user.userId,
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: expiresIn,
      is_new_user: true,
      user_info: {
        user_id: user.userId,
        nickname: user.nickname,
        avatar_url: user.avatarUrl,
        is_guest: user.isGuest,
        realname_status: user.realnameStatus,
        is_minor: user.isMinor,
      },
    };
  }

  // ============ 绑定微信 ============
  async bindWechat(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');
    if (user.openid) throwBiz(ErrorCode.ACCOUNT_BOUND, '账号已绑定微信');

    let wxSession: WxSessionResult;
    try {
      wxSession = await this.wxService.jscode2session(code);
    } catch {
      throwBiz(ErrorCode.LOGIN_FAILED, '微信授权失败');
    }

    const openidHash = CryptoUtil.sha256(wxSession.openid);

    // 检查该 openid 是否已绑定其他账号
    const existing = await this.prisma.user.findUnique({
      where: { gameCode_openid: { gameCode: user.gameCode, openid: openidHash } },
    });
    if (existing && existing.userId !== userId) {
      throwBiz(ErrorCode.ACCOUNT_BOUND, '该微信已绑定其他账号');
    }

    await this.prisma.user.update({
      where: { userId },
      data: { openid: openidHash, isGuest: 0 },
    });

    return { user_id: userId, bind_status: 'success' };
  }

  // ============ 刷新 Token ============
  async refresh(refreshToken: string) {
    const refreshTokenHash = CryptoUtil.sha256(refreshToken);

    const session = await this.prisma.userSession.findFirst({
      where: { refreshTokenHash },
      include: { user: true },
    });

    if (!session || session.expireTime < new Date()) {
      throwBiz(ErrorCode.REFRESH_TOKEN_INVALID);
    }

    const user = session.user;
    const accessToken = await this.signAccessToken(user);
    const expiresIn = this.getAccessExpires();

    return { access_token: accessToken, expires_in: expiresIn };
  }

  // ============ 实名状态 ============
  async getRealnameStatus(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const isMinor = user.isMinor === 1;
    let playTimeRemaining = 0;
    let isAllowedTime = true;

    if (isMinor) {
      // 未成年人防沉迷：仅允许周五/六/日 20:00-21:00 游戏
      const now = new Date();
      const hour = now.getHours();
      const day = now.getDay(); // 0=周日, 5=周五, 6=周六
      const isAllowedDay = day === 0 || day === 5 || day === 6;
      const isAllowedHour = hour >= 20 && hour < 21;
      isAllowedTime = isAllowedDay && isAllowedHour;
      playTimeRemaining = isAllowedTime ? 3600 : 0;
    }

    return {
      realname_status: user.realnameStatus,
      is_minor: user.isMinor,
      age_group: user.ageGroup,
      play_time_remaining: playTimeRemaining,
      is_allowed_time: isAllowedTime,
    };
  }

  // ============ 实名认证 ============
  async realnameVerify(userId: string, gameCode: string, dto: RealnameVerifyDto) {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    const ageGroup = dto.age_group || 'adult';
    const isMinor = ageGroup !== 'adult' ? 1 : 0;

    const updated = await this.prisma.user.update({
      where: { userId },
      data: {
        realnameStatus: dto.realname_status,
        ageGroup,
        isMinor,
      },
    });

    await this.prisma.realnameRecord.create({
      data: {
        recordId: randomUUID(),
        gameCode,
        userId,
        realnameStatus: dto.realname_status,
        ageGroup,
        verifySource: 'platform',
        verifyTime: new Date(),
      },
    });

    return {
      realname_status: updated.realnameStatus,
      is_minor: updated.isMinor,
    };
  }

  // ============ 私有方法 ============

  private async generateTokens(user: {
    userId: string;
    gameCode: string;
    openid: string | null;
    isMinor: number;
    realnameStatus: string;
    deviceId: string | null;
  }) {
    const accessToken = await this.signAccessToken(user);
    const expiresIn = this.getAccessExpires();

    const refreshToken = CryptoUtil.randomToken(32);
    const refreshTokenHash = CryptoUtil.sha256(refreshToken);
    const refreshExpires = this.configService.get<number>('jwt.refreshExpires') || 2592000;

    await this.prisma.userSession.create({
      data: {
        sessionId: randomUUID(),
        userId: user.userId,
        gameCode: user.gameCode,
        refreshTokenHash,
        expireTime: new Date(Date.now() + refreshExpires * 1000),
        deviceId: user.deviceId,
      },
    });

    return { accessToken, refreshToken, expiresIn };
  }

  private async signAccessToken(user: {
    userId: string;
    gameCode: string;
    openid: string | null;
    isMinor: number;
    realnameStatus: string;
  }): Promise<string> {
    const payload: JwtPayload = {
      userId: user.userId,
      gameCode: user.gameCode,
      openid: user.openid || undefined,
      isMinor: user.isMinor === 1,
      realnameStatus: user.realnameStatus,
      type: 'user',
    };
    return this.jwtService.sign(payload);
  }

  private getAccessExpires(): number {
    return this.configService.get<number>('jwt.accessExpires') || 7200;
  }

  private async handleInvite(gameCode: string, inviterId: string, inviteeId: string) {
    if (inviterId === inviteeId) return;
    const inviter = await this.prisma.user.findUnique({ where: { userId: inviterId } });
    if (!inviter) return;

    try {
      await this.prisma.userInvite.create({
        data: {
          id: randomUUID(),
          gameCode,
          inviterId,
          inviteeId,
          status: 'pending',
        },
      });
    } catch {
      // 忽略重复邀请（唯一约束冲突）
    }
  }
}
