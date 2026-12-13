/**
 * 레벨 기능 백필 / 재계산 스크립트 (수동 실행용)
 *
 * 첫 배포 때는 서버가 뜨면서 LevelMigrationService가 같은 백필을 자동으로 한 번 실행하므로
 * 보통은 이 스크립트를 돌릴 필요가 없다. 결과를 미리 보거나 다시 맞출 때 쓴다.
 *
 * - 기존 리뷰·게시글·댓글·게시글 좋아요로 expHistory를 채우고, 새로 들어간 내역만큼 유저 exp/level을 올린다.
 * - (userId, action, sourceId) 기준 upsert라 여러 번 실행해도 중복 지급되지 않는다.
 *
 * 사용법
 *   npm run level:backfill:dev -- --dry-run      # 쓰기 없이 결과만 출력
 *   npm run level:backfill:dev                   # 개발 DB 반영
 *   npm run level:backfill:dev -- --recalc-only  # 레벨 곡선만 바꿨을 때: exp로 level만 다시 계산
 */
import mongoose from 'mongoose';
import { expHistorySchema } from '../schema/expHistory.schema';
import { userSchema } from '../schema/user.schema';
import { reviewSchema } from '../schema/review.schema';
import { boardSchema } from '../schema/board.schema';
import { commentSchema } from '../schema/comment.schema';
import {
  applyBackfill,
  BackfillModels,
  buildBackfillHistories,
  previewBackfill,
  recalcLevels,
  summarize,
} from '../src/level/level.backfill';

const DRY_RUN = process.argv.includes('--dry-run');
const RECALC_ONLY = process.argv.includes('--recalc-only');

async function main() {
  const url = process.env.MONGODB_URL;
  const dbName = process.env.MONGODB_DB_NAME;
  if (!url) throw new Error('MONGODB_URL 환경변수가 없습니다.');

  // 스크립트에서는 인덱스를 자동으로 만들지 않는다 (applyBackfill이 필요한 인덱스만 init)
  await mongoose.connect(url, { dbName, autoIndex: false });
  console.log(
    `[level] 연결: db=${dbName} dryRun=${DRY_RUN} recalcOnly=${RECALC_ONLY}`,
  );

  const models: BackfillModels = {
    expHistory: mongoose.model('expHistory', expHistorySchema),
    user: mongoose.model('user', userSchema),
    review: mongoose.model('review', reviewSchema),
    board: mongoose.model('board', boardSchema),
    comment: mongoose.model('comment', commentSchema),
  };

  if (RECALC_ONLY) {
    if (DRY_RUN) {
      console.log('[level] --recalc-only는 dry-run을 지원하지 않습니다.');
    } else {
      const changed = await recalcLevels(models);
      console.log(`[level] level 재계산: ${changed}명 변경`);
    }
  } else {
    const docs = await buildBackfillHistories(models);
    console.log('[level] 기존 콘텐츠로 만든 XP 내역:', summarize(docs));

    if (DRY_RUN) {
      const preview = await previewBackfill(models, docs);
      console.log(
        `[level] 새로 추가될 내역 ${preview.newHistories}건, exp가 오를 유저 ${preview.changedUsers}명 / 전체 ${preview.totalUsers}명`,
      );
      console.log('[level] 반영 후 레벨 분포:', preview.levelDistribution);
    } else {
      const result = await applyBackfill(models, docs);
      console.log(
        `[level] 새로 추가된 내역 ${result.insertedHistories}건, 유저 ${result.updatedUsers}명 갱신`,
      );
      console.log('[level] 레벨 분포:', result.levelDistribution);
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
