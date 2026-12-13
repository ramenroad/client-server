import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { LevelService } from './level.service';
import { getLevelPolicyResDTO } from './dto/res/getLevelPolicy.res.dto';

@Controller('level')
export class LevelController {
  constructor(private readonly levelService: LevelService) {}

  @Public()
  @ApiOperation({
    summary: '레벨 정책 조회 (레벨 곡선, 배지 색 구간, XP 지급 기준)',
  })
  @ApiResponse({ status: 200, type: getLevelPolicyResDTO })
  @Get('policy')
  getPolicy(): getLevelPolicyResDTO {
    return this.levelService.getPolicy();
  }
}
