import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { JwtPayload } from '@common/guards/jwt-auth.guard';
import { AdminLoginDto } from './dto/admin-auth.dto';

@Injectable()
export class AdminAuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async login(dto: AdminLoginDto, ip?: string) {
    const admin = await this.prisma.adminUser.findUnique({
      where: { username: dto.username },
    });

    if (!admin) {
      throwBiz(ErrorCode.ADMIN_LOGIN_FAILED, '账号不存在');
    }
    if (admin.status !== 1) {
      throwBiz(ErrorCode.ADMIN_LOGIN_FAILED, '账号已禁用');
    }

    const valid = bcrypt.compareSync(dto.password, admin.password);
    if (!valid) {
      throwBiz(ErrorCode.ADMIN_LOGIN_FAILED, '用户名或密码错误');
    }

    const roles = (admin.roles as string[]) || [];
    const expiresIn = this.configService.get<number>('jwt.adminExpires') || 86400;
    const secret = this.configService.get<string>('jwt.adminSecret')!;

    const payload: JwtPayload = {
      userId: admin.adminId,
      gameCode: '',
      adminId: admin.adminId,
      username: admin.username,
      roles,
      isMinor: false,
      realnameStatus: 'verified',
      type: 'admin',
    };

    const accessToken = this.jwtService.sign(payload, {
      secret,
      expiresIn,
    });

    await this.prisma.adminUser.update({
      where: { adminId: admin.adminId },
      data: { lastLoginAt: new Date(), lastLoginIp: ip || null },
    });

    return {
      access_token: accessToken,
      expires_in: expiresIn,
      admin: {
        admin_id: admin.adminId,
        username: admin.username,
        real_name: admin.realName,
        roles,
      },
    };
  }

  async getProfile(adminId: string) {
    const admin = await this.prisma.adminUser.findUnique({
      where: { adminId },
    });
    if (!admin) throwBiz(ErrorCode.NOT_FOUND, '管理员不存在');

    return {
      admin_id: admin.adminId,
      username: admin.username,
      real_name: admin.realName,
      email: admin.email,
      phone: admin.phone,
      avatar: admin.avatar,
      roles: (admin.roles as string[]) || [],
      status: admin.status,
      last_login_at: admin.lastLoginAt,
      created_at: admin.createdAt,
    };
  }

  async logout() {
    return { success: true };
  }
}
