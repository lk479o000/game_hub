import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ description: '微信登录 code' })
  @IsString()
  code: string;

  @ApiProperty({ description: '游戏代码', example: 'arrow-game' })
  @IsString()
  @MaxLength(64)
  game_code: string;

  @ApiPropertyOptional({ description: '设备 ID' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  device_id?: string;

  @ApiPropertyOptional({ description: '邀请人用户 ID' })
  @IsOptional()
  @IsString()
  invite_user_id?: string;
}
