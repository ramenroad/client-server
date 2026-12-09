import { ApiProperty } from '@nestjs/swagger';
import { EventCategory, EventEndCondition } from 'schema/event.schema';
import { EventProgress } from '../../event.utils';

export class getEventsResDTO {
  @ApiProperty({ type: String })
  _id: unknown;

  @ApiProperty()
  name: string;

  @ApiProperty({
    enum: EventCategory,
    description:
      'COLLAB: 콜라보 / SHORT_TERM: 단기(3일 이하) / LONG_TERM: 장기(4일 이상 또는 종료일 미정) / POPUP: 팝업',
  })
  category: EventCategory;

  @ApiProperty({
    enum: ['UPCOMING', 'ONGOING', 'ENDED'],
    description: '현재 시각 기준 진행 상태',
  })
  progress: EventProgress;

  @ApiProperty({ example: '2026-12-14', description: '시작일 (KST)' })
  startDate: string;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '2026-12-16',
    description: '종료일 (KST, 당일 포함). 종료일이 정해지지 않았으면 null',
  })
  endDate: string | null;

  @ApiProperty({
    required: false,
    enum: EventEndCondition,
    description: 'UNTIL_SOLD_OUT: 소진 시까지 / TBD: 종료일 미정',
  })
  endCondition?: EventEndCondition;

  @ApiProperty({ required: false })
  thumbnailUrl?: string;
}
