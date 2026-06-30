import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { AuthorizeDto } from './dto/authorize.dto';

@Injectable()
export class PrivacyService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 隐私授权：创建授权记录，更新用户隐私授权状态
   */
  async authorize(userId: string, gameCode: string, dto: AuthorizeDto) {
    const now = dayjs().toDate();
    const consentId = uuidv4();

    await this.prisma.privacyConsent.create({
      data: {
        consentId,
        gameCode,
        userId,
        privacyVersion: dto.privacy_version,
        scope: dto.scope as any,
        status: dto.status,
        grantedAt: dto.status === 'granted' ? now : null,
      },
    });

    if (dto.status === 'granted') {
      await this.prisma.user.update({
        where: { userId },
        data: {
          privacyAuthorized: 1,
          privacyAuthorizedAt: now,
        },
      });
    }

    return { privacy_version: dto.privacy_version, status: dto.status };
  }

  /**
   * 撤销隐私授权：更新最近授权记录状态，更新用户隐私授权状态
   */
  async revoke(userId: string, gameCode: string) {
    const now = dayjs().toDate();

    const latest = await this.prisma.privacyConsent.findFirst({
      where: { gameCode, userId, status: 'granted' },
      orderBy: { createdAt: 'desc' },
    });

    if (latest) {
      await this.prisma.privacyConsent.update({
        where: { consentId: latest.consentId },
        data: { status: 'revoked', revokedAt: now },
      });
    }

    await this.prisma.user.update({
      where: { userId },
      data: { privacyAuthorized: 0 },
    });

    return { status: 'revoked' };
  }

  /**
   * 查询最新隐私授权状态
   */
  async getStatus(userId: string, gameCode: string) {
    const latest = await this.prisma.privacyConsent.findFirst({
      where: { gameCode, userId },
      orderBy: { createdAt: 'desc' },
    });

    if (!latest) {
      return {
        privacy_version: null,
        status: null,
        scope: [],
        authorized_at: null,
      };
    }

    return {
      privacy_version: latest.privacyVersion,
      status: latest.status,
      scope: latest.scope,
      authorized_at: latest.grantedAt,
    };
  }
}
