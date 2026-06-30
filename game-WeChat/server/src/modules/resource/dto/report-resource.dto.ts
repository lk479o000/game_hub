import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString } from 'class-validator';

export class ReportResourceDto {
  @ApiProperty({ description: '资源类型' })
  @IsString()
  resource_type: string;

  @ApiPropertyOptional({ description: '资源名称' })
  @IsOptional()
  @IsString()
  resource_name?: string;

  @ApiProperty({ description: '资源版本' })
  @IsString()
  version: string;

  @ApiProperty({ description: '状态 (success/failed)' })
  @IsString()
  status: string;

  @ApiPropertyOptional({ description: 'MD5 是否匹配' })
  @IsOptional()
  @IsBoolean()
  md5_match?: boolean;

  @ApiPropertyOptional({ description: '耗时 (ms)' })
  @IsOptional()
  @IsInt()
  cost_ms?: number;

  @ApiPropertyOptional({ description: '错误信息' })
  @IsOptional()
  @IsString()
  error_msg?: string;
}
