import { Model, Types } from 'mongoose';
import {
  BOARD_EXP,
  BOARD_LIKE_EXP,
  COMMENT_EXP,
  ExpAction,
  ExpBlockedReason,
  REVIEW_EXP,
} from './level.constants';
import {
  calcLevel,
  calcReviewExp,
  getKstDateKey,
  isBoardEligible,
  isCommentEligible,
} from './level.utils';

/**
 * 레벨 기능 도입 전에 쌓인 리뷰·게시글·댓글·좋아요로 XP를 채우는 로직.
 * 서버 기동 시 자동 실행(LevelMigrationService)과 수동 스크립트(scripts/backfill-level.ts)가 함께 쓴다.
 *
 * 운영 중에 돌아도 안전하도록
 * - XP 내역은 (userId, action, sourceId) 기준 $setOnInsert upsert라 이미 있는 내역(서비스가 지급한 것 포함)은 건드리지 않고,
 * - 유저 exp는 "이번에 새로 들어간 내역"만큼만 원자적으로 더한다. (절대값으로 덮어쓰지 않으므로 동시에 일어난 지급이 사라지지 않음)
 * 그래서 여러 번 실행해도 중복 지급되지 않는다.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH_SIZE = 1000;

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface BackfillModels {
  expHistory: Model<any>;
  user: Model<any>;
  review: Model<any>;
  board: Model<any>;
  comment: Model<any>;
}
/* eslint-enable @typescript-eslint/no-explicit-any */

export interface BackfillHistoryDoc {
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

export type BackfillSummary = Record<string, { count: number; exp: number }>;

export interface BackfillResult {
  generated: BackfillSummary;
  insertedHistories: number;
  updatedUsers: number;
  levelDistribution: Record<string, number>;
}

function history(
  userId: unknown,
  action: ExpAction,
  sourceId: string,
  amount: number,
  createdAt: Date | undefined,
  extra: Partial<
    Pick<BackfillHistoryDoc, 'refId' | 'ramenyaId' | 'blockedReason'>
  > = {},
): BackfillHistoryDoc {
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

const historyKey = (d: { userId: unknown; action: string; sourceId: string }) =>
  `${String(d.userId)}|${d.action}|${d.sourceId}`;

/** 기존 콘텐츠로 만들 XP 내역 (읽기만 함). 하루 상한은 적용하지 않고, 같은 매장 30일 제한은 적용한다. */
export async function buildBackfillHistories(
  models: BackfillModels,
): Promise<BackfillHistoryDoc[]> {
  const docs: BackfillHistoryDoc[] = [];

  // 리뷰
  const lastGrantedAt = new Map<string, number>();
  const reviews = await models.review
    .find({})
    .select('_id userId ramenyaId review reviewImageUrls createdAt')
    .sort({ createdAt: 1 })
    .lean();
  for (const r of reviews) {
    if (!r.userId) continue;
    const amount = calcReviewExp(
      r.review ?? '',
      r.reviewImageUrls?.length ?? 0,
    );
    if (amount <= 0) continue;

    const createdAt: Date | undefined = r.createdAt;
    const at = createdAt?.getTime() ?? Date.now();
    const key = `${r.userId}:${r.ramenyaId}`;
    const last = lastGrantedAt.get(key);
    const blocked =
      last !== undefined &&
      at - last < REVIEW_EXP.SAME_RAMENYA_COOLDOWN_DAYS * DAY_MS;
    if (!blocked) lastGrantedAt.set(key, at);

    docs.push(
      history(
        r.userId,
        ExpAction.REVIEW_CREATE,
        String(r._id),
        blocked ? 0 : amount,
        createdAt,
        {
          ramenyaId: r.ramenyaId
            ? new Types.ObjectId(String(r.ramenyaId))
            : null,
          blockedReason: blocked ? ExpBlockedReason.RAMENYA_COOLDOWN : null,
        },
      ),
    );
  }

  // 게시글 + 받은 좋아요 (삭제된 게시글 제외)
  const boards = await models.board
    .find({})
    .select('_id userId body likeUserIds isDeleted createdAt')
    .lean();
  const boardOwner = new Map<string, string>();
  for (const b of boards) {
    if (!b.userId) continue;
    boardOwner.set(String(b._id), String(b.userId));
    if (b.isDeleted) continue;

    if (isBoardEligible(b.body ?? '')) {
      docs.push(
        history(
          b.userId,
          ExpAction.BOARD_CREATE,
          String(b._id),
          BOARD_EXP.AMOUNT,
          b.createdAt,
        ),
      );
    }
    const likers = new Set<string>((b.likeUserIds ?? []).map(String));
    for (const likerId of likers) {
      if (likerId === String(b.userId)) continue;
      docs.push(
        history(
          b.userId,
          ExpAction.BOARD_LIKE_RECEIVED,
          `${b._id}:${likerId}`,
          BOARD_LIKE_EXP.AMOUNT,
          b.createdAt,
          {
            refId: String(b._id),
          },
        ),
      );
    }
  }

  // 댓글 (삭제된 댓글, 내 게시글에 단 댓글 제외)
  const comments = await models.comment
    .find({ isDeleted: false })
    .select('_id boardId userId body createdAt')
    .lean();
  for (const c of comments) {
    if (!c.userId) continue;
    if (boardOwner.get(String(c.boardId)) === String(c.userId)) continue;
    if (!isCommentEligible(c.body ?? '')) continue;
    docs.push(
      history(
        c.userId,
        ExpAction.COMMENT_CREATE,
        String(c._id),
        COMMENT_EXP.AMOUNT,
        c.createdAt,
      ),
    );
  }

  return docs;
}

export function summarize(docs: BackfillHistoryDoc[]): BackfillSummary {
  return docs.reduce<BackfillSummary>((acc, d) => {
    acc[d.action] ??= { count: 0, exp: 0 };
    acc[d.action].count += 1;
    acc[d.action].exp += d.amount;
    return acc;
  }, {});
}

function addLevelBucket(dist: Record<string, number>, level: number) {
  const bucket =
    level >= 100
      ? '100+'
      : `${Math.floor(level / 10) * 10}~${Math.floor(level / 10) * 10 + 9}`;
  dist[bucket] = (dist[bucket] ?? 0) + 1;
}

/** 내역 중 아직 DB에 없는 것만 골라 유저별 추가 XP를 계산한다 (쓰기 없음, dry-run용) */
export async function previewBackfill(
  models: BackfillModels,
  docs: BackfillHistoryDoc[],
) {
  const existing = await models.expHistory
    .find({})
    .select('userId action sourceId')
    .lean<{ userId: unknown; action: string; sourceId: string }[]>();
  const existingKeys = new Set(existing.map(historyKey));
  const newDocs = docs.filter((d) => !existingKeys.has(historyKey(d)));

  const deltaByUser = new Map<string, number>();
  for (const d of newDocs) {
    deltaByUser.set(
      String(d.userId),
      (deltaByUser.get(String(d.userId)) ?? 0) + d.amount,
    );
  }

  const users = await models.user.find({}).select('_id exp').lean();
  const levelDistribution: Record<string, number> = {};
  let changedUsers = 0;
  for (const u of users) {
    const delta = deltaByUser.get(String(u._id)) ?? 0;
    if (delta > 0) changedUsers += 1;
    addLevelBucket(
      levelDistribution,
      calcLevel(Math.max(0, (u.exp ?? 0) + delta)),
    );
  }

  return {
    newHistories: newDocs.length,
    changedUsers,
    totalUsers: users.length,
    levelDistribution,
  };
}

/** 백필을 실제로 반영한다. 운영 중 실행해도 안전 (위 설명 참고) */
export async function applyBackfill(
  models: BackfillModels,
  docs: BackfillHistoryDoc[],
): Promise<BackfillResult> {
  // 레벨 기능 이전 유저 문서에는 필드가 없으므로 기본값을 채운다 (없는 경우에만)
  await models.user.updateMany(
    { exp: { $exists: false } },
    { $set: { exp: 0 } },
  );
  await models.user.updateMany(
    { level: { $exists: false } },
    { $set: { level: 1 } },
  );

  // unique 인덱스가 있어야 upsert가 중복 없이 동작한다
  await models.expHistory.init();

  const deltaByUser = new Map<string, number>();
  let insertedHistories = 0;

  for (let i = 0; i < docs.length; i += BATCH_SIZE) {
    const batch = docs.slice(i, i + BATCH_SIZE);
    const ops = batch.map((d) => ({
      updateOne: {
        filter: { userId: d.userId, action: d.action, sourceId: d.sourceId },
        update: { $setOnInsert: d },
        upsert: true,
      },
    }));
    // createdAt을 원래 작성 시각으로 넣기 위해 native collection으로 실행 (mongoose timestamps 우회)
    const result = await models.expHistory.collection.bulkWrite(ops, {
      ordered: false,
    });
    const upsertedIndexes = Object.keys(result.upsertedIds ?? {}).map(Number);
    insertedHistories += upsertedIndexes.length;

    for (const index of upsertedIndexes) {
      const d = batch[index];
      if (d.amount <= 0) continue;
      deltaByUser.set(
        String(d.userId),
        (deltaByUser.get(String(d.userId)) ?? 0) + d.amount,
      );
    }
  }

  // 새로 들어간 내역만큼 exp를 원자적으로 더하고 level을 맞춘다
  let updatedUsers = 0;
  for (const [userId, delta] of deltaByUser) {
    const updated = await models.user
      .findByIdAndUpdate(
        userId,
        [
          {
            $set: {
              exp: { $max: [0, { $add: [{ $ifNull: ['$exp', 0] }, delta] }] },
            },
          },
        ],
        { new: true },
      )
      .select('exp')
      .lean<{ exp: number }>();
    if (!updated) continue;
    // 그 사이 exp가 또 바뀌었다면 그 요청이 level을 맞추므로 조건부로만 갱신
    await models.user.updateOne(
      { _id: userId, exp: updated.exp },
      { $set: { level: calcLevel(updated.exp) } },
    );
    updatedUsers += 1;
  }

  const levelDistribution: Record<string, number> = {};
  const users = await models.user.find({}).select('level').lean();
  for (const u of users) addLevelBucket(levelDistribution, u.level ?? 1);

  return {
    generated: summarize(docs),
    insertedHistories,
    updatedUsers,
    levelDistribution,
  };
}

/** 레벨 곡선만 바꿨을 때: 각 유저의 exp로 level만 다시 계산한다 */
export async function recalcLevels(models: BackfillModels): Promise<number> {
  const users = await models.user.find({}).select('_id exp level').lean();
  let changed = 0;
  for (const u of users) {
    const exp = u.exp ?? 0;
    const level = calcLevel(exp);
    if (u.level === level) continue;
    const result = await models.user.updateOne(
      { _id: u._id, exp: u.exp ?? { $exists: false } },
      { $set: { level } },
    );
    changed += result.modifiedCount;
  }
  return changed;
}
