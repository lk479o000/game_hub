import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString } from 'class-validator';

export class TriggerEventDto {
  @ApiProperty({ description: '事件类型', example: 'level_pass' })
  @IsString()
  event_type: string;

  @ApiPropertyOptional({ description: '事件参数' })
  @IsOptional()
  @IsObject()
  params?: Record<string, any>;
}
