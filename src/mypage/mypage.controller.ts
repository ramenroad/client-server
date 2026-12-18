import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { MypageService } from './mypage.service';
import { User } from 'src/common/decorators/user.decorator';
import { updateNicknameReqDTO } from './dto/req/updateNickname.req.dto';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtPayload } from 'src/common/types/jwtpayloadtype';
import { getMyInfoResDTO } from './dto/res/getMyInfo.res.dto';
import { getExpHistoryResDTO } from 'src/level/dto/res/getExpHistory.res.dto';
import { FileInterceptor } from '@nestjs/platform-express';
import { IMAGE_UPLOAD_OPTIONS } from 'src/common/constants/image-upload.constant';
import { updateIsPublicReqDTO } from './dto/req/updateIsPublic.req.dto';
import { Public } from 'src/common/decorators/public.decorator';
import { getUserInfoResDTO } from './dto/res/getUserInfo.res.dto';
import { getNoticesResDTO } from './dto/res/getNotices.res.dto';
import { getNoticeResDTO } from './dto/res/getNotice.res.dto';
import { createInquiryReqDTO } from './dto/req/createInquiry.req.dto';
import { Express } from 'express';
import { getMyPostsResDTO } from './dto/res/getMyPost.res.dto';
import { getRecentViewedRamenyaResDTO } from './dto/res/getRecentViewedRamenya.res.dto';
import { getMyCommentsResDTO } from './dto/res/getMyComments.res.dto';
import { getMyBookmarksResDTO } from './dto/res/getMyBookmarks.res.dto';

@Controller('mypage')
export class MypageController {
  constructor(private readonly mypageService: MypageService) {}

  @ApiOperation({
    summary: '닉네임 변경',
  })
  @ApiResponse({
    status: 200,
    description: '닉네임 변경 성공',
  })
  @ApiResponse({
    status: 409,
    description: '닉네임이 중복인 경우',
  })
  @ApiBearerAuth('accessToken')
  @Patch('/nickname')
  updateNickname(@User() user: JwtPayload, @Body() dto: updateNicknameReqDTO) {
    return this.mypageService.updateNickname(user, dto);
  }

  @ApiOperation({
    summary: '닉네임 중복 체크',
  })
  @ApiResponse({
    status: 200,
    description: '닉네임 중복 체크 성공',
    type: Boolean,
  })
  @ApiBearerAuth('accessToken')
  @Get('/nickname/check')
  checkNickname(@Query('nickname') nickname: string): Promise<boolean> {
    return this.mypageService.checkNickname(nickname);
  }

  @ApiOperation({
    summary: '내 정보 불러오기',
  })
  @ApiResponse({
    status: 200,
    description: '내 정보 불러오기 성공',
    type: getMyInfoResDTO,
  })
  @ApiResponse({
    status: 404,
    description: '토큰 ID에 대한 유저 정보가 없는 경우',
  })
  @ApiBearerAuth('accessToken')
  @Get()
  getMyInfo(@User() user: JwtPayload): Promise<getMyInfoResDTO> {
    return this.mypageService.getMyInfo(user);
  }

  @ApiOperation({
    summary: '내 XP 획득 내역 불러오기',
    description: '실제로 XP가 지급된 내역만 최신순으로 반환합니다. 회수된 내역은 revokedAt이 채워져 있습니다.',
  })
  @ApiResponse({
    status: 200,
    description: 'XP 내역 조회 성공',
    type: getExpHistoryResDTO,
  })
  @ApiBearerAuth('accessToken')
  @Get('/exp-history')
  getMyExpHistory(
    @User() user: JwtPayload,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
  ): Promise<getExpHistoryResDTO> {
    return this.mypageService.getMyExpHistory(user, page, limit);
  }

  @ApiOperation({
    summary: '프로필 사진 변경하기',
  })
  @ApiResponse({
    status: 200,
    description: '프로필 사진 변경 성공',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        profileImageFile: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiBearerAuth('accessToken')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('profileImageFile', IMAGE_UPLOAD_OPTIONS))
  @Patch('/image')
  updateProfileImage(
    @User() user: JwtPayload,
    @UploadedFile() profileImageFile: Express.Multer.File,
  ): Promise<void> {
    return this.mypageService.updateProfileImage(user, profileImageFile);
  }

  @ApiOperation({
    summary: '프로필 공개 여부 변경하기',
  })
  @ApiResponse({
    status: 200,
    description: '프로필 공개 여부 변경 성공',
  })
  @ApiBearerAuth('accessToken')
  @Patch('/isPublic')
  updateIsPublic(
    @User() user: JwtPayload,
    @Body() dto: updateIsPublicReqDTO,
  ): Promise<void> {
    return this.mypageService.updateIsPublic(user, dto);
  }

  @Public()
  @ApiOperation({
    summary: '유저 프로필 정보 불러오기',
  })
  @ApiResponse({
    status: 200,
    description: '유저 프로필 정보 불러오기 성공',
    type: getUserInfoResDTO,
  })
  @ApiResponse({
    status: 404,
    description: '해당 userId에 대한 유저를 찾을 수 없는 경우',
  })
  @Get('/user/:userId')
  getUserInfo(@Param('userId') userId: string): Promise<getUserInfoResDTO> {
    return this.mypageService.getUserInfo(userId);
  }

  @Public()
  @ApiOperation({
    summary: '고객지원 데이터 리스트 조회',
    description: '공지사항/패치노트/약관 정보를 조회할 수 있습니다.',
  })
  @ApiQuery({
    name: 'type',
    required: true,
    enum: ['공지사항', '패치노트', '약관'],
    type: String,
    description: '공지사항/패치노트/약관 정보를 조회할 수 있습니다.',
  })
  @ApiResponse({
    status: 200,
    description: '고객지원 데이터 조회 성공',
    type: getNoticesResDTO,
    isArray: true,
  })
  @Get('/notices')
  getNotices(@Query('type') type: string): Promise<getNoticesResDTO[]> {
    return this.mypageService.getNotices(type);
  }

  @Public()
  @ApiOperation({
    summary: '고객지원 데이터 상세 조회',
  })
  @ApiResponse({
    status: 200,
    description: '고객지원 데이터 상세 조회 성공',
    type: getNoticeResDTO,
  })
  @Get('/notice/:noticeId')
  getNotice(@Param('noticeId') noticeId: string): Promise<getNoticeResDTO> {
    return this.mypageService.getNotice(noticeId);
  }

  @ApiOperation({
    summary: '의견 남기기',
  })
  @ApiResponse({
    status: 201,
    description: '의견 남기기 성공',
  })
  @ApiBearerAuth('accessToken')
  @Post('/inquiry')
  createInquiry(@User() user: JwtPayload, @Body() dto: createInquiryReqDTO): Promise<void> {
    return this.mypageService.createInquiry(user, dto);
  }

  @ApiOperation({
    'summary': '내가 쓴 게시글 조회',
  })
  @ApiResponse({
    status: 200,
    description: '내가 쓴 게시글 조회 성공',
    type: getMyPostsResDTO,
    isArray: true,
  })
  @ApiBearerAuth('accessToken')
  @Get('/posts')
  getMyPosts(@User() user: JwtPayload): Promise<getMyPostsResDTO[]> {
    return this.mypageService.getMyPosts(user);
  }


  @ApiOperation({
    summary: '내가 쓴 댓글 조회',
  })
  @ApiResponse({
    status: 200,
    description: '내가 쓴 댓글 조회 성공',
    type: getMyCommentsResDTO,
    isArray: true,
  })
  @ApiBearerAuth('accessToken')
  @Get('/comments')
  getMyComments(@User() user: JwtPayload) {
    //TODO - DTO 타입 설정
    return this.mypageService.getMyComments(user);
  }

  @ApiOperation({
    summary: '최근 조회한 라멘야 조회',
  })
  @ApiResponse({
    status: 200,
    description: '최근 조회한 라멘야 조회 성공',
    type: getRecentViewedRamenyaResDTO,
    isArray: true,
  })
  @ApiBearerAuth('accessToken')
  @Get('/recent-viewed-ramenya')
  getRecentViewedRamenya(@User() user: JwtPayload): Promise<getRecentViewedRamenyaResDTO[]> {
    return this.mypageService.getRecentViewedRamenya(user);
  }

  @ApiOperation({
    summary: '저장한 라멘야 조회',
  })
  @ApiResponse({
    status: 200,
    description: '저장한 라멘야 조회 성공',
    type: getMyBookmarksResDTO,
    isArray: true,
  })
  @ApiBearerAuth('accessToken')
  @Get('/bookmarks')
  getMyBookmarks(@User() user: JwtPayload): Promise<getMyBookmarksResDTO[]> {
    return this.mypageService.getMyBookmarks(user);
  }
}
