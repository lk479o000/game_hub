import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class RealnameVerifyDto {
  @ApiProperty({ description: '实名状态', enum: ['unverified', 'verifying', 'verified', 'rejected'] })
  @IsString()
  @IsIn(['unverified', 'verifying', 'verified', 'rejected'])
  realname_status: string;

  @ApiPropertyOptional({ description: '年龄段', enum: ['adult', 'teen', 'child'] })
  @IsOptional()
  @IsString()
  @IsIn(['adult', 'teen', 'child'])
  age_group?: string;

  @ApiPropertyOptional({ description: '验证 token（平台下发）' })
  @IsOptional()
  @IsString()
  verify_token?: string;
}
