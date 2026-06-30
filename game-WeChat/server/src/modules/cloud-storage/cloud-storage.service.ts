import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma/prisma.service';
import { v4 as uuidv4 } from 'uuid';
import dayjs from 'dayjs';
import { SyncDto } from './dto/sync.dto';

@Injectable()
export class CloudStorageService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 同步云存储 KV 记录
   */
  async sync(userId: string, gameCode: string, dto: SyncDto) {
    await this.prisma.cloudStorageSync.create({
      data: {
        id: uuidv4(),
        gameCode,
        userId,
        kvType: dto.kv_type,
        keyName: dto.key_name,
        value: dto.value,
        syncStatus: dto.sync_status,
        syncedAt: dto.sync_status === 'synced' ? dayjs().toDate() : null,
      },
    });

    return { key_name: dto.key_name, sync_status: dto.sync_status };
  }

  /**
   * 获取用户去重后的键名列表
   */
  async getKeys(userId: string, gameCode: string) {
    const records = await this.prisma.cloudStorageSync.findMany({
      where: { gameCode, userId },
      select: { keyName: true, kvType: true },
      distinct: ['keyName'],
    });

    return {
      keys: records.map((r) => ({
        key_name: r.keyName,
        kv_type: r.kvType,
      })),
    };
  }
}
