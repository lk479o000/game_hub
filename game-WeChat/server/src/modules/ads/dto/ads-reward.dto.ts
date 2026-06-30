import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class AdsRewardDto {
  @ApiProperty({ description: '广告位标识', example: 'reward_video' })
  @IsString()
  ad_slot: string;

  @ApiProperty({ description: '广告会话ID' })
  @IsString()
  session_id: string;

  @ApiProperty({ description: '广告平台响应数据（JSON 字符串）' })
  @IsString()
  ad_platform_response: string;
}
