import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export class getEventsReqDTO {
  @ApiProperty({
    example: '2026-11-29',
    description: '달력에 표시되는 첫 날짜 (KST, YYYY-MM-DD)',
  })
  @Matches(DATE_ONLY, { message: 'startDate는 YYYY-MM-DD 형식이어야 합니다.' })
  startDate: string;

  @ApiProperty({
    example: '2027-01-02',
    description: '달력에 표시되는 마지막 날짜 (KST, YYYY-MM-DD, 당일 포함)',
  })
  @Matches(DATE_ONLY, { message: 'endDate는 YYYY-MM-DD 형식이어야 합니다.' })
  endDate: string;
}
