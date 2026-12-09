import { ApiProperty } from '@nestjs/swagger';
import { getEventsResDTO } from './getEvents.res.dto';

class eventRamenya {
  @ApiProperty({ type: String })
  _id: unknown;

  @ApiProperty()
  name: string;

  @ApiProperty({ required: false })
  thumbnailUrl?: string;

  @ApiProperty()
  region: string;

  @ApiProperty()
  address: string;
}

class eventExternalParticipant {
  @ApiProperty()
  name: string;

  @ApiProperty({ required: false, example: 'ramen_irochi' })
  instagramHandle?: string;

  @ApiProperty({ required: false })
  instagramUrl?: string;

  @ApiProperty({ required: false })
  address?: string;

  @ApiProperty({ required: false, description: '주최 매장이면 true' })
  isHost?: boolean;
}

class eventMenu {
  @ApiProperty()
  name: string;

  @ApiProperty({
    type: Number,
    nullable: true,
    description: '가격 미공개면 null',
  })
  price: number | null;

  @ApiProperty({ required: false })
  description?: string;

  @ApiProperty({ required: false, description: '한정 수량' })
  limitedQuantity?: number;
}

class eventPopupLocation {
  @ApiProperty()
  name: string;

  @ApiProperty({ required: false })
  address?: string;

  @ApiProperty({ required: false })
  latitude?: number;

  @ApiProperty({ required: false })
  longitude?: number;
}

export class getEventByIdResDTO extends getEventsResDTO {
  @ApiProperty({
    type: [eventRamenya],
    description: '라멘로드에 등록된 참여 매장',
  })
  ramenyas: eventRamenya[];

  @ApiProperty({
    type: String,
    required: false,
    description: '주최 매장이 라멘로드에 등록된 매장일 때 그 매장의 id',
  })
  hostRamenyaId?: unknown;

  @ApiProperty({
    type: [eventExternalParticipant],
    description:
      '라멘로드에 등록되지 않은 참여 매장. 매장 상세 페이지가 없으므로 인스타그램으로 연결합니다.',
  })
  externalParticipants: eventExternalParticipant[];

  @ApiProperty({ type: [eventMenu] })
  menus: eventMenu[];

  @ApiProperty({ type: [String] })
  imageUrls: string[];

  @ApiProperty({ description: '원문 인스타그램 게시물 링크' })
  instagramUrl: string;

  @ApiProperty({ required: false, description: '한두 줄 요약' })
  description?: string;

  @ApiProperty({
    required: false,
    description: '운영 시간, 선착순, 예약 방법 등 안내',
  })
  notice?: string;

  @ApiProperty({ type: eventPopupLocation, required: false })
  popupLocation?: eventPopupLocation;
}
