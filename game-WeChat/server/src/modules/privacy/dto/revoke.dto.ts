import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsOptional, IsString } from 'class-validator';

export class RevokeDto {
  @ApiPropertyOptional({ description: '撤销范围', type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  scope?: string[];
}
