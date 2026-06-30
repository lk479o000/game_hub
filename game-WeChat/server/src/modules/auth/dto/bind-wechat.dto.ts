import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class BindWechatDto {
  @ApiProperty({ description: '微信登录 code' })
  @IsString()
  code: string;
}
