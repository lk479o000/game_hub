import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';

export class DailyResultDto {
  @ApiProperty({ description: '本次挑战得分' })
  @IsInt()
  @Min(0)
  score: number;
}
