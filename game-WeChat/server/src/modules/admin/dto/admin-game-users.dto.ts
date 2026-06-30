import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString } from 'class-validator';

export class UpdateGameUserDto {
  @ApiPropertyOptional({ description: '昵称' })
  @IsOptional()
  @IsString()
  nickname?: string;

  @ApiPropertyOptional({ description: '头像 URL' })
  @IsOptional()
  @IsString()
  avatar_url?: string;

  @ApiPropertyOptional({ description: '状态: 1正常 0封禁' })
  @IsOptional()
  @IsInt()
  status?: number;

  @ApiPropertyOptional({ description: '免广告到期时间' })
  @IsOptional()
  ad_free_expire_time?: string;

  @ApiPropertyOptional({ description: '地区编码' })
  @IsOptional()
  @IsString()
  region_code?: string;
}

export class BanUserDto {
  @ApiPropertyOptional({ description: '封禁原因' })
  @IsOptional()
  @IsString()
  reason?: string;
}
