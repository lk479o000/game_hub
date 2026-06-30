import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsInt, IsObject, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class TrackEventDto {
  @ApiProperty({ description: '事件名称' })
  @IsString()
  event_name: string;

  @ApiPropertyOptional({ description: '事件参数' })
  @IsOptional()
  @IsObject()
  params?: Record<string, any>;

  @ApiPropertyOptional({ description: '事件时间 (ISO 字符串)' })
  @IsOptional()
  @IsString()
  event_time?: string;
}

export class TrackDto {
  @ApiProperty({ description: '事件列表', type: [TrackEventDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TrackEventDto)
  events: TrackEventDto[];
}
