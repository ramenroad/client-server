import { ApiProperty } from '@nestjs/swagger';

export class LevelUpDTO {
  @ApiProperty({ example: 4 })
  from: number;

  @ApiProperty({ example: 5 })
  to: number;
}

export class ExpResultDTO {
  @ApiProperty({
    description: '이번에 획득한 XP (상한/제한에 걸리면 0)',
    example: 50,
  })
  gained: number;

  @ApiProperty({
    description:
      '0XP 처리 사유 (DAILY_LIMIT: 하루 상한, RAMENYA_COOLDOWN: 같은 매장 30일 제한)',
    example: null,
    nullable: true,
    type: String,
  })
  blockedReason: string | null;

  @ApiProperty({ description: '지급 후 누적 XP', example: 520 })
  exp: number;

  @ApiProperty({ description: '지급 후 레벨', example: 5 })
  level: number;

  @ApiProperty({
    description: '레벨업 했을 때만 값이 있음',
    type: LevelUpDTO,
    nullable: true,
  })
  levelUp: LevelUpDTO | null;
}

export class CreateWithExpResDTO {
  @ApiProperty({
    description: 'XP 지급 결과. XP 대상이 아니거나 처리에 실패하면 null',
    type: ExpResultDTO,
    nullable: true,
  })
  exp: ExpResultDTO | null;
}
