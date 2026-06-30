import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsObject, IsOptional, Min } from 'class-validator';

export class LevelResultDto {
  @ApiProperty({ description: '关卡结果状态', enum: ['won', 'lost', 'quit'] })
  @IsIn(['won', 'lost', 'quit'])
  status: 'won' | 'lost' | 'quit';

  @ApiPropertyOptional({ description: '得分' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  score?: number;

  @ApiPropertyOptional({ description: '步数' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  moves?: number;

  @ApiPropertyOptional({ description: '用时(毫秒)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  time_ms?: number;

  @ApiPropertyOptional({ description: '使用的道具' })
  @IsOptional()
  @IsObject()
  used_items?: Record<string, any>;

  @ApiPropertyOptional({ description: '快照数据' })
  @IsOptional()
  @IsObject()
  snapshot?: Record<string, any>;
}
