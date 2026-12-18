import { ApiProperty } from '@nestjs/swagger';

class LevelCurveDTO {
  @ApiProperty({
    description: '레벨 L 필요 누적 XP = floor(base * (L-1)^exponent)',
    example: 30,
  })
  base: number;

  @ApiProperty({ example: 1.4 })
  exponent: number;
}

class LevelTierDTO {
  @ApiProperty({ description: '구간 시작 레벨', example: 10 })
  minLevel: number;

  @ApiProperty({ description: '배지 기본 색', example: '#15803D' })
  color: string;

  @ApiProperty({ description: 'solid 배지의 글자색', example: '#FFFFFF' })
  solidTextColor: string;

  @ApiProperty({ required: false, example: '#FF5E00' })
  borderColor?: string;

  @ApiProperty({ required: false, enum: ['flame', 'crown'] })
  icon?: 'flame' | 'crown';
}

class ExpBonusDTO {
  @ApiProperty({ example: 10 })
  amount: number;

  @ApiProperty({ example: '사진 1장 이상 첨부' })
  description: string;
}

class ExpRuleDTO {
  @ApiProperty({ example: 'REVIEW_CREATE' })
  action: string;

  @ApiProperty({ example: 30 })
  amount: number;

  @ApiProperty({ example: '리뷰 작성 (본문 20자 이상)' })
  description: string;

  @ApiProperty({
    description: '하루에 XP를 받을 수 있는 최대 건수 (null: 제한 없음)',
    example: 3,
    nullable: true,
    type: Number,
  })
  dailyLimitCount: number | null;

  @ApiProperty({ type: [ExpBonusDTO] })
  bonuses: ExpBonusDTO[];

  @ApiProperty({ nullable: true, type: String })
  note: string | null;
}

export class getLevelPolicyResDTO {
  @ApiProperty({ type: LevelCurveDTO })
  curve: LevelCurveDTO;

  @ApiProperty({
    type: [LevelTierDTO],
    description:
      '10레벨마다 색 변경. x0~x4는 tint(색 10% 배경+색 글자), x5~x9와 90~99는 solid, 100+는 master, 200+는 legend',
  })
  tiers: LevelTierDTO[];

  @ApiProperty({ type: [ExpRuleDTO] })
  rules: ExpRuleDTO[];

  @ApiProperty()
  note: string;
}
