import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { expHistorySchema } from 'schema/expHistory.schema';
import { userSchema } from 'schema/user.schema';
import { LevelController } from './level.controller';
import { LevelService } from './level.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'expHistory', schema: expHistorySchema },
      { name: 'user', schema: userSchema },
    ]),
  ],
  controllers: [LevelController],
  providers: [LevelService],
  exports: [LevelService],
})
export class LevelModule {}
