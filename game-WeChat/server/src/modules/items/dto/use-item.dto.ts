import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsObject, IsOptional, IsString, Min } from 'class-validator';

export class UseItemDto {
  @ApiProperty({ description: '道具 ID' })
  @IsString()
  item_id: string;

  @ApiProperty({ description: '使用数量' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({ description: '使用上下文' })
  @IsOptional()
  @IsObject()
  context?: Record<string, any>;
}
