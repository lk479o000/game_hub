import { ApiProperty } from '@nestjs/swagger';
import { ArrayMinSize, IsArray, IsIn, IsString } from 'class-validator';

export class AuthorizeDto {
  @ApiProperty({ description: '隐私协议版本' })
  @IsString()
  privacy_version: string;

  @ApiProperty({ description: '授权范围', type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  scope: string[];

  @ApiProperty({ description: '授权状态', enum: ['granted', 'denied'] })
  @IsIn(['granted', 'denied'])
  status: string;
}
