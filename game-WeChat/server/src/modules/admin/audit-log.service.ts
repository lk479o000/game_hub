import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '@common/prisma/prisma.service';

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(private readonly prisma: PrismaService) {}

  async log(
    operatorId: string,
    operatorName: string,
    operationType: string,
    targetType: string,
    targetId: string | null = null,
    beforeValue?: any,
    afterValue?: any,
    gameCode?: string,
    ip?: string,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          logId: randomUUID(),
          gameCode: gameCode || null,
          operatorId,
          operatorName,
          operationType,
          targetType,
          targetId,
          beforeValue: beforeValue ?? undefined,
          afterValue: afterValue ?? undefined,
          ip: ip || null,
        },
      });
    } catch (e) {
      this.logger.error(`write audit log failed: ${(e as Error).message}`);
    }
  }
}
