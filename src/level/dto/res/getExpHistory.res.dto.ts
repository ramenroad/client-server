import { ApiProperty } from '@nestjs/swagger';

class ExpHistoryItemDTO {
  @ApiProperty({ type: String })
  _id: unknown;

  @ApiProperty({
    enum: [
      'REVIEW_CREATE',
      'BOARD_CREATE',
      'COMMENT_CREATE',
      'BOARD_LIKE_RECEIVED',
    ],
  })
  action: string;

  @ApiProperty({ description: '대상 id (좋아요는 `${boardId}:${likerId}`)' })
  sourceId: string;

  @ApiProperty({ nullable: true, type: String })
  refId: string | null;

  @ApiProperty({ example: 40 })
  amount: number;

  @ApiProperty({
    description: '회수된 경우 회수 시각',
    nullable: true,
    type: Date,
  })
  revokedAt: Date | null;

  @ApiProperty()
  createdAt: Date;
}

export class getExpHistoryResDTO {
  @ApiProperty()
  lastPage: number;

  @ApiProperty({ type: [ExpHistoryItemDTO] })
  histories: ExpHistoryItemDTO[];
}
