import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsObject, IsOptional, IsString } from 'class-validator';

export class CreateAdsDto {
  @ApiProperty({ description: '游戏编码' })
  @IsString()
  game_code: string;

  @ApiProperty({ description: '广告位' })
  @IsString()
  ad_slot: string;

  @ApiProperty({ description: '广告类型' })
  @IsString()
  ad_type: string;

  @ApiPropertyOptional({ description: '冷却时间（秒）' })
  @IsOptional()
  @IsInt()
  cooldown_seconds?: number;

  @ApiPropertyOptional({ description: '每日上限' })
  @IsOptional()
  @IsInt()
  daily_max?: number;

  @ApiPropertyOptional({ description: '奖励' })
  @IsOptional()
  @IsObject()
  reward?: any;

  @ApiPropertyOptional({ description: '权重' })
  @IsOptional()
  @IsInt()
  weight?: number;

  @ApiPropertyOptional({ description: '免广告用户是否禁用' })
  @IsOptional()
  @IsBoolean()
  is_ad_free_disabled?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}

export class UpdateAdsDto {
  @ApiPropertyOptional({ description: '广告类型' })
  @IsOptional()
  @IsString()
  ad_type?: string;

  @ApiPropertyOptional({ description: '冷却时间（秒）' })
  @IsOptional()
  @IsInt()
  cooldown_seconds?: number;

  @ApiPropertyOptional({ description: '每日上限' })
  @IsOptional()
  @IsInt()
  daily_max?: number;

  @ApiPropertyOptional({ description: '奖励' })
  @IsOptional()
  @IsObject()
  reward?: any;

  @ApiPropertyOptional({ description: '权重' })
  @IsOptional()
  @IsInt()
  weight?: number;

  @ApiPropertyOptional({ description: '免广告用户是否禁用' })
  @IsOptional()
  @IsBoolean()
  is_ad_free_disabled?: boolean;

  @ApiPropertyOptional({ description: '是否启用' })
  @IsOptional()
  @IsBoolean()
  is_enabled?: boolean;
}
