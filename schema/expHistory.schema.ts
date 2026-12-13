import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema } from 'mongoose';

/**
 * XP 지급 내역
 * - (userId, action, sourceId) unique → 같은 대상에 대한 중복 지급 방지
 * - 하루 상한 계산, 삭제 시 회수, 마이페이지 XP 내역, 이후 뱃지(업적) 판정에 사용
 */
@Schema({
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  versionKey: false,
})
export class ExpHistory extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'user', required: true })
  userId: MongooseSchema.Types.ObjectId;

  @Prop({ required: true })
  action: string;

  /** 지급 대상 id (리뷰/게시글/댓글 id, 좋아요는 `${boardId}:${likerId}`) */
  @Prop({ required: true })
  sourceId: string;

  /** 상위 대상 id (좋아요 → 게시글 id). 게시글 삭제 시 함께 회수하는 데 사용 */
  @Prop({ default: null })
  refId: string | null;

  /** 리뷰의 매장 id (같은 매장 30일 제한 판정) */
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'ramenya', default: null })
  ramenyaId: MongooseSchema.Types.ObjectId | null;

  @Prop({ required: true, default: 0 })
  amount: number;

  /** 상한/쿨다운으로 0XP 처리된 경우 그 사유 */
  @Prop({ type: String, default: null })
  blockedReason: string | null;

  /** KST 기준 날짜 (YYYY-MM-DD) */
  @Prop({ required: true })
  dateKey: string;

  @Prop({ type: Date, default: null })
  revokedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

export const expHistorySchema = SchemaFactory.createForClass(ExpHistory);

expHistorySchema.index({ userId: 1, action: 1, sourceId: 1 }, { unique: true });
expHistorySchema.index({ userId: 1, action: 1, dateKey: 1 });
expHistorySchema.index({ userId: 1, createdAt: -1 });
expHistorySchema.index({ refId: 1 });
