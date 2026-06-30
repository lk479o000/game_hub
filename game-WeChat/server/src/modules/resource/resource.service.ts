import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { throwBiz, ErrorCode } from '@common/exceptions/business.exception';
import dayjs from 'dayjs';
import { ReportResourceDto } from './dto/report-resource.dto';

@Injectable()
export class ResourceService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 获取最新资源版本
   */
  async getVersion(gameCode: string, resourceType: string, resourceName?: string) {
    const where: any = { gameCode, resourceType, isEnabled: 1 };
    if (resourceName) {
      where.resourceName = resourceName;
    }

    const version = await this.prisma.resourceVersion.findFirst({
      where,
      orderBy: { createdAt: 'desc' },
    });

    if (!version) {
      throwBiz(ErrorCode.RESOURCE_VERSION_NOT_FOUND, '资源版本不存在');
    }

    return {
      version: version.version,
      download_url: version.downloadUrl,
      md5: version.md5,
      size_bytes: version.sizeBytes ? version.sizeBytes.toString() : null,
      min_client_version: version.minClientVersion || '',
    };
  }

  /**
   * 上报资源下载/更新结果（写入行为日志）
   */
  async report(userId: string, gameCode: string, dto: ReportResourceDto) {
    await this.prisma.behaviorLog.create({
      data: {
        gameCode,
        userId,
        eventName: 'resource_report',
        params: {
          resource_type: dto.resource_type,
          resource_name: dto.resource_name,
          version: dto.version,
          status: dto.status,
          md5_match: dto.md5_match,
          cost_ms: dto.cost_ms,
          error_msg: dto.error_msg,
        } as any,
        eventTime: dayjs().toDate(),
      },
    });
    return null;
  }
}
