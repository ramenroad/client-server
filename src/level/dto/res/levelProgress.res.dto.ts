import { ApiProperty } from '@nestjs/swagger';

export class LevelProgressDTO {
  @ApiProperty({ description: '현재 레벨', example: 37 })
  level: number;

  @ApiProperty({ description: '누적 XP', example: 5420 })
  exp: number;

  @ApiProperty({ description: '현재 레벨 시작 XP', example: 5280 })
  currentLevelExp: number;

  @ApiProperty({ description: '다음 레벨 시작 XP', example: 5498 })
  nextLevelExp: number;
}
