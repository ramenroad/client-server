import { ApiProperty } from '@nestjs/swagger';
import { ObjectId } from 'mongoose';
import { LevelProgressDTO } from 'src/level/dto/res/levelProgress.res.dto';

export class getMyInfoResDTO {
  @ApiProperty({
    description: '유저의 Id',
    type: String,
  })
  _id: unknown;

  @ApiProperty()
  nickname: string;

  @ApiProperty()
  email: string;

  @ApiProperty()
  profileImageUrl: string;

  @ApiProperty({
    description: '레벨 진행 정보 (레벨, 누적 XP, 현재/다음 레벨 시작 XP)',
    type: LevelProgressDTO,
  })
  levelProgress: LevelProgressDTO;
}
