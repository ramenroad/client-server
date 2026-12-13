import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model } from 'mongoose';
import {
  applyBackfill,
  BackfillModels,
  buildBackfillHistories,
} from './level.backfill';

/** 한 번 끝나면 다시 돌지 않도록 migrations 컬렉션에 남기는 표식 */
export const LEVEL_BACKFILL_MIGRATION_ID = 'level-backfill-v1';
/** 실행 중 표식이 이보다 오래되면 (서버가 중간에 죽었다고 보고) 다시 실행한다 */
const STALE_RUNNING_MS = 30 * 60 * 1000;

interface MigrationDoc {
  _id: string;
  status: 'running' | 'done' | 'failed';
  startedAt: Date;
  finishedAt?: Date;
  result?: unknown;
  error?: string;
}

/**
 * 레벨 기능 첫 배포 때 기존 유저가 모두 Lv.1로 보이지 않도록,
 * 서버가 뜨면 기존 리뷰·게시글·댓글·좋아요로 XP를 한 번 채운다.
 * - 끝나면 migrations 컬렉션에 done 표식을 남겨 다음 기동부터는 건너뛴다.
 * - 실패하면 failed로 남기고 다음 기동 때 다시 시도한다.
 * - 서버 기동을 막지 않도록 백그라운드로 실행한다.
 * - LEVEL_BACKFILL_ON_BOOT=false 로 끌 수 있다.
 */
@Injectable()
export class LevelMigrationService implements OnApplicationBootstrap {
  private readonly logger = new Logger(LevelMigrationService.name);

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel('expHistory') private readonly expHistoryModel: Model<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
    @InjectModel('user') private readonly userModel: Model<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
    @InjectModel('review') private readonly reviewModel: Model<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
    @InjectModel('board') private readonly boardModel: Model<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
    @InjectModel('comment') private readonly commentModel: Model<any>, // eslint-disable-line @typescript-eslint/no-explicit-any
  ) {}

  onApplicationBootstrap() {
    if (process.env.LEVEL_BACKFILL_ON_BOOT === 'false') return;
    void this.runOnce();
  }

  /** 아직 완료되지 않았다면 백필을 실행한다. 실행했으면 true */
  async runOnce(): Promise<boolean> {
    try {
      if (!(await this.claim())) return false;
    } catch (error) {
      this.logger.error(
        `[Level] 백필 시작 확인 실패: ${error?.message ?? error}`,
        error?.stack,
      );
      return false;
    }

    const migrations = this.migrations();
    const startedAt = Date.now();
    this.logger.log('[Level] 기존 콘텐츠로 XP 백필을 시작합니다.');

    try {
      const models: BackfillModels = {
        expHistory: this.expHistoryModel,
        user: this.userModel,
        review: this.reviewModel,
        board: this.boardModel,
        comment: this.commentModel,
      };
      const docs = await buildBackfillHistories(models);
      const result = await applyBackfill(models, docs);

      await migrations.updateOne(
        { _id: LEVEL_BACKFILL_MIGRATION_ID },
        { $set: { status: 'done', finishedAt: new Date(), result } },
      );
      this.logger.log(
        `[Level] XP 백필 완료 (${Date.now() - startedAt}ms): 새 내역 ${
          result.insertedHistories
        }건, ` +
          `유저 ${result.updatedUsers}명 갱신, 레벨 분포 ${JSON.stringify(
            result.levelDistribution,
          )}`,
      );
      return true;
    } catch (error) {
      this.logger.error(
        `[Level] XP 백필 실패: ${error?.message ?? error}`,
        error?.stack,
      );
      await migrations
        .updateOne(
          { _id: LEVEL_BACKFILL_MIGRATION_ID },
          {
            $set: {
              status: 'failed',
              finishedAt: new Date(),
              error: String(error?.message ?? error),
            },
          },
        )
        .catch(() => undefined);
      return false;
    }
  }

  private migrations() {
    return this.connection.collection<MigrationDoc>('migrations');
  }

  /** 이 서버가 실행할 차례인지 확인하고 running 표식을 선점한다 */
  private async claim(): Promise<boolean> {
    const migrations = this.migrations();
    const now = new Date();

    try {
      await migrations.insertOne({
        _id: LEVEL_BACKFILL_MIGRATION_ID,
        status: 'running',
        startedAt: now,
      });
      return true;
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    // 이미 표식이 있음: 실패했거나, 실행 중인 채로 오래 멈춰 있을 때만 다시 가져온다
    const reclaimed = await migrations.findOneAndUpdate(
      {
        _id: LEVEL_BACKFILL_MIGRATION_ID,
        $or: [
          { status: 'failed' },
          {
            status: 'running',
            startedAt: { $lt: new Date(now.getTime() - STALE_RUNNING_MS) },
          },
        ],
      },
      { $set: { status: 'running', startedAt: now }, $unset: { error: '' } },
    );
    return Boolean(reclaimed);
  }
}
