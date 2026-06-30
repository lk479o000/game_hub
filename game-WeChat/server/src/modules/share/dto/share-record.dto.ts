import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class ShareRecordDto {
  @ApiProperty({ description: '分享类型', example: 'game_share' })
  @IsString()
  share_type: string;

  @ApiPropertyOptional({ description: '分享者用户ID（被分享场景下传入）' })
  @IsOptional()
  @IsString()
  share_user_id?: string;
}
