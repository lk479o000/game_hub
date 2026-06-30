import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class SyncDto {
  @ApiProperty({ description: 'KV 类型', enum: ['kv', 'list', 'hash'] })
  @IsIn(['kv', 'list', 'hash'])
  kv_type: string;

  @ApiProperty({ description: '键名' })
  @IsString()
  key_name: string;

  @ApiProperty({ description: '值' })
  @IsString()
  value: string;

  @ApiProperty({ description: '同步状态', enum: ['pending', 'synced', 'failed'] })
  @IsIn(['pending', 'synced', 'failed'])
  sync_status: string;
}
