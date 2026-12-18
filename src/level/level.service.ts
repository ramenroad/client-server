import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ExpHistory } from 'schema/expHistory.schema';
import { user } from 'schema/user.schema';
import {
  BOARD_EXP,
  BOARD_LIKE_EXP,
  COMMENT_EXP,
  DAILY_LIMIT_COUNT,
  ExpAction,
  ExpBlockedReason,
  LEVEL_CURVE,
  LEVEL_TIERS,
  REVIEW_EXP,
} from './level.constants';
import {
  calcLevel,
  calcReviewExp,
  getKstDateKey,
  getLevelProgress,
  isBoardEligible,
  isCommentEligible,
  LevelProgress,
} from './level.utils';
import { ExpResultDTO } from './dto/res/expResult.res.dto';
import { getLevelPolicyResDTO } from './dto/res/getLevelPolicy.res.dto';
import { getExpHistoryResDTO } from './dto/res/getExpHistory.res.dto';

interface GrantParams {
  userId: string;
  action: ExpAction;
  sourceId: string;
  amount: number;
  refId?: string | null;
  ramenyaId?: string | null;
}

/**
 * XP 지급/회수 서비스
 *
 * public 메서드는 예외를 던지지 않는다. XP 처리가 실패해도 리뷰/게시글/댓글 작성 자체는
 * 성공해야 하므로, 내부에서 로그만 남기고 null을 돌려준다.
 */
@Injectable()
export class LevelService {
  private readonly logger = new Logger(LevelService.name);

  constructor(
    @InjectModel('expHistory')
    private readonly expHistoryModel: Model<ExpHistory>,
    @InjectModel('user') private readonly userModel: Model<user>,
  ) {}

  // ───────────────────────── 지급 ─────────────────────────

  async grantForReview(
    userId: string,
    review: {
      _id: unknown;
      ramenyaId: unknown;
      review: string;
      reviewImageUrls?: string[];
    },
  ): Promise<ExpResultDTO | null> {
    return this.safely('grantForReview', async () => {
      const amount = calcReviewExp(
        review.review,
        review.reviewImageUrls?.length ?? 0,
      );
      if (amount <= 0) return null;

      return this.grant({
        userId,
        action: ExpAction.REVIEW_CREATE,
        sourceId: String(review._id),
        ramenyaId: String(review.ramenyaId),
        amount,
      });
    });
  }

  async grantForBoard(
    userId: string,
    board: { _id: unknown; body: string },
  ): Promise<ExpResultDTO | null> {
    return this.safely('grantForBoard', async () => {
      if (!isBoardEligible(board.body)) return null;

      return this.grant({
        userId,
        action: ExpAction.BOARD_CREATE,
        sourceId: String(board._id),
        amount: BOARD_EXP.AMOUNT,
      });
    });
  }

  /** 내 게시글에 단 댓글은 XP 지급 대상이 아니다. */
  async grantForComment(
    userId: string,
    comment: { _id: unknown; body: string },
    boardOwnerId: string,
  ): Promise<ExpResultDTO | null> {
    return this.safely('grantForComment', async () => {
      if (String(boardOwnerId) === String(userId)) return null;
      if (!isCommentEligible(comment.body)) return null;

      return this.grant({
        userId,
        action: ExpAction.COMMENT_CREATE,
        sourceId: String(comment._id),
        refId: null,
        amount: COMMENT_EXP.AMOUNT,
      });
    });
  }

  /**
   * 게시글 좋아요를 받은 작성자에게 지급.
   * (게시글, 누른 사람) 조합당 평생 1회 — 취소 후 다시 눌러도 재지급하지 않는다.
   */
  async grantForBoardLike(
    boardOwnerId: string,
    boardId: string,
    likerId: string,
  ): Promise<void> {
    await this.safely('grantForBoardLike', async () => {
      if (String(boardOwnerId) === String(likerId)) return null;

      return this.grant({
        userId: String(boardOwnerId),
        action: ExpAction.BOARD_LIKE_RECEIVED,
        sourceId: `${boardId}:${likerId}`,
        refId: String(boardId),
        amount: BOARD_LIKE_EXP.AMOUNT,
      });
    });
  }

  // ───────────────────────── 회수/재계산 ─────────────────────────

  async revokeForReview(reviewId: string): Promise<void> {
    await this.safely('revokeForReview', () =>
      this.revoke({
        action: ExpAction.REVIEW_CREATE,
        sourceId: String(reviewId),
      }),
    );
  }

  /** 게시글 XP + 그 게시글로 받은 좋아요 XP를 함께 회수 */
  async revokeForBoard(boardId: string): Promise<void> {
    await this.safely('revokeForBoard', async () => {
      await this.revoke({
        action: ExpAction.BOARD_CREATE,
        sourceId: String(boardId),
      });
      await this.revoke({
        action: ExpAction.BOARD_LIKE_RECEIVED,
        refId: String(boardId),
      });
      return null;
    });
  }

  async revokeForComment(commentId: string): Promise<void> {
    await this.safely('revokeForComment', () =>
      this.revoke({
        action: ExpAction.COMMENT_CREATE,
        sourceId: String(commentId),
      }),
    );
  }

  /**
   * 리뷰 수정 시 사진/글자 수 보너스 재계산.
   * 하루 상한·같은 매장 제한으로 0XP였던 리뷰는 수정해도 지급하지 않는다.
   */
  async recalculateForReview(
    reviewId: string,
    review: { review: string; reviewImageUrls?: string[] },
  ): Promise<void> {
    await this.safely('recalculateForReview', async () => {
      const history = await this.expHistoryModel.findOne({
        action: ExpAction.REVIEW_CREATE,
        sourceId: String(reviewId),
        revokedAt: null,
      });

      if (!history || history.blockedReason) return null;

      const newAmount = calcReviewExp(
        review.review,
        review.reviewImageUrls?.length ?? 0,
      );
      const diff = newAmount - history.amount;
      if (diff === 0) return null;

      const updated = await this.expHistoryModel.findOneAndUpdate(
        { _id: history._id, amount: history.amount, revokedAt: null },
        { $set: { amount: newAmount } },
      );
      if (!updated) return null;

      await this.applyExpDelta(String(history.userId), diff);
      return null;
    });
  }

  // ───────────────────────── 조회 ─────────────────────────

  getProgress(exp: number): LevelProgress {
    return getLevelProgress(exp);
  }

  getPolicy(): getLevelPolicyResDTO {
    return {
      curve: { base: LEVEL_CURVE.BASE, exponent: LEVEL_CURVE.EXPONENT },
      tiers: LEVEL_TIERS,
      rules: [
        {
          action: ExpAction.REVIEW_CREATE,
          amount: REVIEW_EXP.BASE,
          description: `리뷰 작성 (본문 ${REVIEW_EXP.MIN_LENGTH}자 이상)`,
          dailyLimitCount: DAILY_LIMIT_COUNT[ExpAction.REVIEW_CREATE],
          bonuses: [
            {
              amount: REVIEW_EXP.PHOTO_BONUS,
              description: '사진 1장 이상 첨부',
            },
            {
              amount: REVIEW_EXP.LONG_TEXT_BONUS,
              description: `본문 ${REVIEW_EXP.LONG_TEXT_LENGTH}자 이상`,
            },
          ],
          note: `같은 매장 리뷰는 ${REVIEW_EXP.SAME_RAMENYA_COOLDOWN_DAYS}일에 한 번만 XP를 받아요.`,
        },
        {
          action: ExpAction.BOARD_CREATE,
          amount: BOARD_EXP.AMOUNT,
          description: `게시글 작성 (본문 ${BOARD_EXP.MIN_LENGTH}자 이상)`,
          dailyLimitCount: DAILY_LIMIT_COUNT[ExpAction.BOARD_CREATE],
          bonuses: [],
          note: null,
        },
        {
          action: ExpAction.COMMENT_CREATE,
          amount: COMMENT_EXP.AMOUNT,
          description: `댓글 작성 (${COMMENT_EXP.MIN_LENGTH}자 이상)`,
          dailyLimitCount: DAILY_LIMIT_COUNT[ExpAction.COMMENT_CREATE],
          bonuses: [],
          note: '내 게시글에 단 댓글은 제외돼요.',
        },
        {
          action: ExpAction.BOARD_LIKE_RECEIVED,
          amount: BOARD_LIKE_EXP.AMOUNT,
          description: '내 게시글이 좋아요를 받음',
          dailyLimitCount: DAILY_LIMIT_COUNT[ExpAction.BOARD_LIKE_RECEIVED],
          bonuses: [],
          note: '같은 사람의 좋아요는 게시글당 한 번만 인정돼요.',
        },
      ],
      note: '글을 삭제하면 그 글로 받은 XP는 회수돼요.',
    };
  }

  async getExpHistory(
    userId: string,
    page = 1,
    limit = 20,
  ): Promise<getExpHistoryResDTO> {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
    const filter = { userId: new Types.ObjectId(userId), amount: { $gt: 0 } };

    const [total, histories] = await Promise.all([
      this.expHistoryModel.countDocuments(filter),
      this.expHistoryModel
        .find(filter)
        .select('_id action sourceId refId amount revokedAt createdAt')
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .lean(),
    ]);

    return {
      lastPage: Math.ceil(total / safeLimit),
      histories: histories as unknown as getExpHistoryResDTO['histories'],
    };
  }

  // ───────────────────────── 내부 ─────────────────────────

  private async grant(params: GrantParams): Promise<ExpResultDTO | null> {
    const { userId, action, sourceId, refId = null, ramenyaId = null } = params;
    const userObjectId = new Types.ObjectId(userId);
    const dateKey = getKstDateKey();

    let amount = params.amount;
    let blockedReason: ExpBlockedReason | null = null;

    // 같은 매장 리뷰 쿨다운
    if (action === ExpAction.REVIEW_CREATE && ramenyaId) {
      const cooldownStart = new Date(
        Date.now() -
          REVIEW_EXP.SAME_RAMENYA_COOLDOWN_DAYS * 24 * 60 * 60 * 1000,
      );
      const recent = await this.expHistoryModel.exists({
        userId: userObjectId,
        action,
        ramenyaId: new Types.ObjectId(ramenyaId),
        amount: { $gt: 0 },
        revokedAt: null,
        createdAt: { $gte: cooldownStart },
      });
      if (recent) {
        amount = 0;
        blockedReason = ExpBlockedReason.RAMENYA_COOLDOWN;
      }
    }

    // 하루 상한 (null이면 제한 없음)
    const dailyLimit = DAILY_LIMIT_COUNT[action];
    if (!blockedReason && dailyLimit !== null) {
      const todayCount = await this.expHistoryModel.countDocuments({
        userId: userObjectId,
        action,
        dateKey,
        amount: { $gt: 0 },
        revokedAt: null,
      });
      if (todayCount >= dailyLimit) {
        amount = 0;
        blockedReason = ExpBlockedReason.DAILY_LIMIT;
      }
    }

    // 0XP여도 기록은 남긴다 (좋아요 재지급 방지, 리뷰 수정 시 재계산 제외 판정)
    try {
      await this.expHistoryModel.create({
        userId: userObjectId,
        action,
        sourceId,
        refId,
        ramenyaId: ramenyaId ? new Types.ObjectId(ramenyaId) : null,
        amount,
        blockedReason,
        dateKey,
      });
    } catch (error) {
      if (error?.code === 11000) return null; // 이미 지급된 대상
      throw error;
    }

    if (amount <= 0) {
      const current = await this.userModel
        .findById(userObjectId)
        .select('exp level')
        .lean();
      return {
        gained: 0,
        blockedReason,
        exp: current?.exp ?? 0,
        level: current?.level ?? 1,
        levelUp: null,
      };
    }

    const { exp, level, prevLevel } = await this.applyExpDelta(userId, amount);
    return {
      gained: amount,
      blockedReason: null,
      exp,
      level,
      levelUp: level > prevLevel ? { from: prevLevel, to: level } : null,
    };
  }

  private async revoke(filter: {
    action: ExpAction;
    sourceId?: string;
    refId?: string;
  }): Promise<null> {
    const query: Record<string, unknown> = {
      action: filter.action,
      revokedAt: null,
    };
    if (filter.sourceId) query.sourceId = filter.sourceId;
    if (filter.refId) query.refId = filter.refId;

    const histories = await this.expHistoryModel
      .find(query)
      .select('_id userId amount')
      .lean();

    for (const history of histories) {
      // 동시에 두 번 회수되지 않도록 revokedAt: null 조건으로 하나씩 처리
      const revoked = await this.expHistoryModel.findOneAndUpdate(
        { _id: history._id, revokedAt: null },
        { $set: { revokedAt: new Date() } },
      );
      if (revoked && revoked.amount > 0) {
        await this.applyExpDelta(String(revoked.userId), -revoked.amount);
      }
    }
    return null;
  }

  /** exp를 증감하고(0 미만 방지) level을 다시 계산해 저장 */
  private async applyExpDelta(
    userId: string,
    delta: number,
  ): Promise<{ exp: number; level: number; prevLevel: number }> {
    const before = await this.userModel
      .findByIdAndUpdate(
        userId,
        [
          {
            $set: {
              exp: { $max: [0, { $add: [{ $ifNull: ['$exp', 0] }, delta] }] },
            },
          },
        ],
        { new: false },
      )
      .select('exp level')
      .lean();

    const prevExp = before?.exp ?? 0;
    const prevLevel = before?.level ?? calcLevel(prevExp);
    const exp = Math.max(0, prevExp + delta);
    const level = calcLevel(exp);

    if (level !== before?.level) {
      // 그 사이 다른 요청이 exp를 바꿨다면 그 요청이 level을 맞추므로 조건부로만 갱신
      await this.userModel.updateOne({ _id: userId, exp }, { $set: { level } });
    }

    return { exp, level, prevLevel };
  }

  private async safely<T>(
    name: string,
    fn: () => Promise<T>,
  ): Promise<T | null> {
    try {
      return await fn();
    } catch (error) {
      this.logger.error(
        `[Level] ${name} 실패: ${error?.message ?? error}`,
        error?.stack,
      );
      return null;
    }
  }
}
