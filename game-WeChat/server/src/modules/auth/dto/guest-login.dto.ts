import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class GuestLoginDto {
  @ApiProperty({ description: '游戏代码', example: 'arrow-game' })
  @IsString()
  @MaxLength(64)
  game_code: string;

  @ApiProperty({ description: '设备 ID' })
  @IsString()
  @MaxLength(64)
  device_id: string;
}
