/**
 * 레벨 기능 마이그레이션 / 재계산 스크립트
 *
 * 1) 기존 리뷰·게시글·댓글·게시글 좋아요로 expHistory를 채운다. (하루 상한은 적용하지 않음)
 *    - (userId, action, sourceId) 기준 upsert라 여러 번 실행해도 중복 지급되지 않는다.
 * 2) expHistory의 미회수 amount 합으로 모든 유저의 exp/level을 다시 계산한다.
 *
 * 사용법
 *   npm run level:backfill:dev -- --dry-run      # 쓰기 없이 결과만 출력
 *   npm run level:backfill:dev                   # 개발 DB 반영
 *   npm run level:backfill:prod                  # 운영 DB 반영
 *   npm run level:backfill:dev -- --recalc-only  # 레벨 곡선만 바꿨을 때: 2)만 실행
 */
import mongoose, { Types } from 'mongoose';
import { expHistorySchema } from '../schema/expHistory.schema';
import { userSchema } from '../schema/user.schema';
import { reviewSchema } from '../schema/review.schema';
import { boardSchema } from '../schema/board.schema';
import { commentSchema } from '../schema/comment.schema';
import {
  BOARD_EXP,
  BOARD_LIKE_EXP,
  COMMENT_EXP,
  ExpAction,
  ExpBlockedReason,
  REVIEW_EXP,
} from '../src/level/level.constants';
import {
  calcLevel,
  calcReviewExp,
  getKstDateKey,
  isBoardEligible,
  isCommentEligible,
} from '../src/level/level.utils';

const DRY_RUN = process.argv.includes('--dry-run');
const RECALC_ONLY = process.argv.includes('--recalc-only');
const DAY_MS = 24 * 60 * 60 * 1000;

interface HistoryDoc {
  userId: Types.ObjectId;
  action: ExpAction;
  sourceId: string;
  refId: string | null;
  ramenyaId: Types.ObjectId | null;
  amount: number;
  blockedReason: string | null;
  dateKey: string;
  revokedAt: null;
  createdAt: Date;
  updatedAt: Date;
}

function history(
  userId: unknown,
  action: ExpAction,
  sourceId: string,
  amount: number,
  createdAt: Date,
  extra: Partial<Pick<HistoryDoc, 'refId' | 'ramenyaId' | 'blockedReason'>> = {},
): HistoryDoc {
  const at = createdAt ?? new Date();
  return {
    userId: new Types.ObjectId(String(userId)),
    action,
    sourceId,
    refId: extra.refId ?? null,
    ramenyaId: extra.ramenyaId ?? null,
    amount,
    blockedReason: extra.blockedReason ?? null,
    dateKey: getKstDateKey(at),
    revokedAt: null,
    createdAt: at,
    updatedAt: new Date(),
  };
}

async function main() {
  const url = process.env.MONGODB_URL;
  const dbName = process.env.MONGODB_DB_NAME;
  if (!url) throw new Error('MONGODB_URL 환경변수가 없습니다.');

  await mongoose.connect(url, { dbName });
  console.log(`[level] 연결: db=${dbName} dryRun=${DRY_RUN} recalcOnly=${RECALC_ONLY}`);

  const ExpHistory = mongoose.model('expHistory', expHistorySchema);
  const User = mongoose.model('user', userSchema);
  const Review = mongoose.model('review', reviewSchema);
  const Board = mongoose.model('board', boardSchema);
  const Comment = mongoose.model('comment', commentSchema);

  if (!DRY_RUN) await ExpHistory.syncIndexes();

  let dryRunDocs: HistoryDoc[] | null = null;

  if (!RECALC_ONLY) {
    const docs: HistoryDoc[] = [];

    // 리뷰: 같은 매장 30일 제한 적용, 하루 상한은 미적용
    const lastGrantedAt = new Map<string, number>();
    const reviews = await Review.find({})
      .select('_id userId ramenyaId review reviewImageUrls createdAt')
      .sort({ createdAt: 1 })
      .lean();
    for (const r of reviews) {
      const amount = calcReviewExp(r.review, r.reviewImageUrls?.length ?? 0);
      if (amount <= 0) continue;

      const createdAt = (r as any).createdAt as Date;
      const key = `${r.userId}:${r.ramenyaId}`;
      const last = lastGrantedAt.get(key);
      const blocked =
        last !== undefined &&
        createdAt.getTime() - last < REVIEW_EXP.SAME_RAMENYA_COOLDOWN_DAYS * DAY_MS;
      if (!blocked) lastGrantedAt.set(key, createdAt.getTime());

      docs.push(
        history(r.userId, ExpAction.REVIEW_CREATE, String(r._id), blocked ? 0 : amount, createdAt, {
          ramenyaId: new Types.ObjectId(String(r.ramenyaId)),
          blockedReason: blocked ? ExpBlockedReason.RAMENYA_COOLDOWN : null,
        }),
      );
    }

    // 게시글 + 받은 좋아요 (삭제된 게시글은 제외)
    const boards = await Board.find({})
      .select('_id userId body likeUserIds isDeleted createdAt')
      .lean();
    const boardOwner = new Map<string, string>();
    for (const b of boards) {
      boardOwner.set(String(b._id), String(b.userId));
      if (b.isDeleted) continue;

      if (isBoardEligible(b.body)) {
        docs.push(history(b.userId, ExpAction.BOARD_CREATE, String(b._id), BOARD_EXP.AMOUNT, b.createdAt));
      }
      for (const likerId of new Set(b.likeUserIds ?? [])) {
        if (String(likerId) === String(b.userId)) continue;
        docs.push(
          history(b.userId, ExpAction.BOARD_LIKE_RECEIVED, `${b._id}:${likerId}`, BOARD_LIKE_EXP.AMOUNT, b.createdAt, {
            refId: String(b._id),
          }),
        );
      }
    }

    // 댓글 (삭제된 댓글, 내 게시글에 단 댓글 제외)
    const comments = await Comment.find({ isDeleted: false })
      .select('_id boardId userId body createdAt')
      .lean();
    for (const c of comments) {
      if (boardOwner.get(String(c.boardId)) === String(c.userId)) continue;
      if (!isCommentEligible(c.body)) continue;
      docs.push(history(c.userId, ExpAction.COMMENT_CREATE, String(c._id), COMMENT_EXP.AMOUNT, c.createdAt));
    }

    const summary = docs.reduce<Record<string, { count: number; exp: number }>>((acc, d) => {
      acc[d.action] ??= { count: 0, exp: 0 };
      acc[d.action].count += 1;
      acc[d.action].exp += d.amount;
      return acc;
    }, {});
    console.log('[level] 생성할 XP 내역:', summary);
    if (DRY_RUN) dryRunDocs = docs;

    if (!DRY_RUN) {
      const BATCH = 1000;
      let upserted = 0;
      for (let i = 0; i < docs.length; i += BATCH) {
        const ops = docs.slice(i, i + BATCH).map((d) => ({
          updateOne: {
            filter: { userId: d.userId, action: d.action, sourceId: d.sourceId },
            update: { $setOnInsert: d },
            upsert: true,
          },
        }));
        // timestamps를 직접 넣으므로 native collection으로 실행
        const result = await ExpHistory.collection.bulkWrite(ops, { ordered: false });
        upserted += result.upsertedCount;
      }
      console.log(`[level] 새로 추가된 XP 내역: ${upserted}건 (이미 있던 내역은 유지)`);
    }
  }

  // exp/level 재계산
  const expByUser = new Map<string, number>();
  if (dryRunDocs) {
    // dry-run은 DB에 쓰지 않았으므로 방금 만든 내역으로 계산 (빈 expHistory 기준 결과)
    for (const d of dryRunDocs) {
      const key = String(d.userId);
      expByUser.set(key, (expByUser.get(key) ?? 0) + d.amount);
    }
  } else {
    const totals = await ExpHistory.aggregate<{ _id: Types.ObjectId; exp: number }>([
      { $match: { revokedAt: null } },
      { $group: { _id: '$userId', exp: { $sum: '$amount' } } },
    ]);
    for (const t of totals) expByUser.set(String(t._id), Math.max(0, t.exp));
  }

  const users = await User.find({}).select('_id exp level').lean();
  const ops = [];
  const levelDist: Record<string, number> = {};
  for (const u of users) {
    const exp = expByUser.get(String(u._id)) ?? 0;
    const level = calcLevel(exp);
    const bucket = level >= 100 ? '100+' : `${Math.floor(level / 10) * 10}~${Math.floor(level / 10) * 10 + 9}`;
    levelDist[bucket] = (levelDist[bucket] ?? 0) + 1;
    if ((u as any).exp !== exp || (u as any).level !== level) {
      ops.push({ updateOne: { filter: { _id: u._id }, update: { $set: { exp, level } } } });
    }
  }
  console.log(`[level] 유저 ${users.length}명 중 ${ops.length}명 exp/level 변경`);
  console.log('[level] 레벨 분포:', levelDist);

  if (!DRY_RUN && ops.length > 0) {
    for (let i = 0; i < ops.length; i += 1000) {
      await User.bulkWrite(ops.slice(i, i + 1000), { ordered: false });
    }
  }

  await mongoose.disconnect();
  console.log('[level] 완료');
}

main().catch(async (error) => {
  console.error('[level] 실패', error);
  await mongoose.disconnect();
  process.exit(1);
});
