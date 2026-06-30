import { ApiProperty } from '@nestjs/swagger';
import { IsObject, IsString } from 'class-validator';

export class GameSaveDto {
  @ApiProperty({ description: '关卡 ID' })
  @IsString()
  level_id: string;

  @ApiProperty({ description: '存档数据' })
  @IsObject()
  save_data: Record<string, any>;
}
