import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class AdsStartDto {
  @ApiProperty({ description: '广告位标识', example: 'reward_video' })
  @IsString()
  ad_slot: string;
}
