import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { expHistorySchema } from 'schema/expHistory.schema';
import { userSchema } from 'schema/user.schema';
import { reviewSchema } from 'schema/review.schema';
import { boardSchema } from 'schema/board.schema';
import { commentSchema } from 'schema/comment.schema';
import { LevelController } from './level.controller';
import { LevelService } from './level.service';
import { LevelMigrationService } from './level-migration.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'expHistory', schema: expHistorySchema },
      { name: 'user', schema: userSchema },
      { name: 'review', schema: reviewSchema },
      { name: 'board', schema: boardSchema },
      { name: 'comment', schema: commentSchema },
    ]),
  ],
  controllers: [LevelController],
  providers: [LevelService, LevelMigrationService],
  exports: [LevelService],
})
export class LevelModule {}
