import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz } from '@common/exceptions/business.exception';
import { ErrorCode } from '@common/response/api-response';
import { UpdateProfileDto } from './dto/update-profile.dto';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { userId } });
    if (!user) throwBiz(ErrorCode.NOT_FOUND, '用户不存在');

    return {
      user_id: user.userId,
      nickname: user.nickname,
      avatar_url: user.avatarUrl,
      is_guest: user.isGuest,
      realname_status: user.realnameStatus,
      is_minor: user.isMinor,
      ad_free_expire_time: user.adFreeExpireTime,
      created_at: user.createdAt,
    };
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const data: { nickname?: string; avatarUrl?: string } = {};
    if (dto.nickname !== undefined) data.nickname = dto.nickname;
    if (dto.avatar_url !== undefined) data.avatarUrl = dto.avatar_url;

    const user = await this.prisma.user.update({
      where: { userId },
      data,
    });

    return {
      user_id: user.userId,
      nickname: user.nickname,
      avatar_url: user.avatarUrl,
    };
  }
}
