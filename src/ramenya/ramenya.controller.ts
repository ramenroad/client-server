import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { RamenyaService } from './ramenya.service';
import { getRamenyasResDTO } from './dto/res/getRamenyas.res.dto';
import { getRamenyaByIdResDTO } from './dto/res/getRamenyaById.res.dto';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiQuery,
  ApiResponse,
} from '@nestjs/swagger';
import { getRamenyaGroupsResDTO } from './dto/res/getRamenyaGroups.res.dto';
import { Public } from 'src/common/decorators/public.decorator';
import { getNearByRamenyaResDTO } from './dto/res/getNearByRamenya.res.dto';
import { JwtPayload } from 'src/common/types/jwtpayloadtype';
import { uploadMenuBoardReqDTO } from './dto/req/uploadMenuBoard.req.dto';
import { User } from 'src/common/decorators/user.decorator';
import { FilesInterceptor } from '@nestjs/platform-express';
import { IMAGE_UPLOAD_OPTIONS } from 'src/common/constants/image-upload.constant';
import { deleteMenuBoardReqDTO } from './dto/req/deleteMenuBoard.req.dto';
import { Express } from 'express';
import { OptionalAtGuard } from 'src/common/guards/optional-at.guard';

@Controller({ path: 'ramenya', version: '1' })
export class RamenyaController {
  constructor(private readonly ramenyaService: RamenyaService) {}

  @Public()
  @ApiOperation({
    summary: '주변 라멘 매장 조회',
    description:
      'radius 값에 따라 주변 라멘야 리스트를 반환합니다. 라멘매장 리스트는 평점 순으로 정렬됩니다.',
  })
  @ApiResponse({
    status: 200,
    description: '주변 라멘매장 조회 성공',
    type: getNearByRamenyaResDTO,
  })
  @ApiQuery({
    name: 'latitude',
    required: true,
    type: Number,
  })
  @ApiQuery({
    name: 'longitude',
    required: true,
    type: Number,
  })
  @ApiQuery({
    name: 'radius',
    required: true,
    type: Number,
    description: '반경 거리(단위: 미터)',
  })
  @Get('/nearby')
  getNearByRamenya(
    @Query('latitude') latitude: number,
    @Query('longitude') longitude: number,
    @Query('radius') radius: number,
  ): Promise<getNearByRamenyaResDTO> {
    return this.ramenyaService.getNearByRamenya(latitude, longitude, radius);
  }

  @Public()
  @ApiOperation({
    summary: '라멘야 전체 정보 조회',
    description:
      '저장된 모든 라멘야 리스트를 조회합니다. 지역별/장르별 기준을 쿼리로 선택할 수 있습니다',
  })
  @ApiQuery({
    name: 'region',
    required: false,
    type: String,
  })
  @ApiQuery({
    name: 'genre',
    required: false,
    type: String,
    description: '라멘 장르(ex. 돈코츠, 시오)',
    examples: {
      active: {
        summary: '검색하고자 하는 장르가 1가지',
        description: '검색하고자 하는 장르가 1가지일 경우 단어 하나',
        value: '시오',
      },
      inactive: {
        summary: '검색하고자 하는 장르가 2가지 이상',
        description: '장르가 2가지 이상일 경우 쉼표(,)로 구분',
        value: '시오,쇼유',
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 전체 정보 조회 성공',
    type: getRamenyasResDTO,
    isArray: true,
  })
  @Get('/all')
  getRamenyas(
    @Query('region') region?: string,
    @Query('genre') genre?: string,
  ): Promise<getRamenyasResDTO[]> {
    return this.ramenyaService.getRamenyas(region, genre);
  }

  @Public()
  @ApiOperation({
    summary: '라멘야 리전 정보 조회',
    description: '저장된 라멘야의 모든 리전을 조회합니다.',
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 리전 조회 성공',
    type: String,
    isArray: true,
  })
  @Get('/regions')
  getRamenyasRegion(): Promise<Array<string>> {
    return this.ramenyaService.getRamenyasRegion();
  }

  @Public()
  @UseGuards(OptionalAtGuard)
  @ApiOperation({
    summary: '라멘야 상세 정보 조회(로그인 선택)',
    description: '라멘야 id로 상세 정보를 조회합니다. 로그인 시 조회한 라멘야 정보를 저장합니다.',
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 상세 정보 조회 성공',
    type: getRamenyaByIdResDTO,
  })
  @ApiBearerAuth('accessToken')
  @Get('/:id')
  getRamenyaById(@Param('id') id: string, @User() user?: JwtPayload): Promise<getRamenyaByIdResDTO> {
    return this.ramenyaService.getRamenyaById(id, user?.id);
  }

  @ApiOperation({
    summary: '라멘야 저장(북마크) 추가',
  })
  @ApiResponse({
    status: 201,
    description: '라멘야 저장 성공',
  })
  @ApiResponse({
    status: 400,
    description: '이미 저장한 매장인 경우',
  })
  @ApiResponse({
    status: 404,
    description: '해당 ID의 라멘야가 존재하지 않는 경우',
  })
  @ApiBearerAuth('accessToken')
  @Post('/:id/bookmark')
  addBookmark(
    @User() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<void> {
    return this.ramenyaService.addBookmark(user, id);
  }

  @ApiOperation({
    summary: '라멘야 저장(북마크) 해제',
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 저장 해제 성공',
  })
  @ApiResponse({
    status: 400,
    description: '저장하지 않은 매장인 경우',
  })
  @ApiBearerAuth('accessToken')
  @Delete('/:id/bookmark')
  removeBookmark(
    @User() user: JwtPayload,
    @Param('id') id: string,
  ): Promise<void> {
    return this.ramenyaService.removeBookmark(user, id);
  }

  @Public()
  @ApiOperation({
    summary: '라멘야 그룹 별 보기 조회',
    description: '라멘야 그룹의 isShown 필드가 true인 documents만 조회됩니다.',
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 그룹 별 보기 조회 성공',
    type: getRamenyaGroupsResDTO,
    isArray: true,
  })
  @Get('/group/all')
  getRamenyaGroups(): Promise<getRamenyaGroupsResDTO[]> {
    return this.ramenyaService.getRamenyaGroups();
  }

  @ApiOperation({
    summary: '라멘야 메뉴판 업로드',
  })
  @ApiResponse({
    status: 201,
    description: '라멘야 메뉴판 업로드 성공',
  })
  @ApiResponse({
    status: 404,
    description: '해당 ID의 라멘야가 존재하지 않는 경우',
  })
  @ApiConsumes('multipart/form-data')
  @ApiBearerAuth('accessToken')
  @UseInterceptors(FilesInterceptor('menuBoardImages', undefined, IMAGE_UPLOAD_OPTIONS))
  @Post('/menu-board')
  uploadMenuBoard(
    @User() user: JwtPayload,
    @Body() dto: uploadMenuBoardReqDTO,
    @UploadedFiles() menuBoardImages: Express.Multer.File[],
  ): Promise<void> {
    return this.ramenyaService.uploadMenuBoard(user, dto, menuBoardImages);
  }

  @ApiOperation({
    summary: '라멘야 메뉴판 삭제',
  })
  @ApiResponse({
    status: 200,
    description: '라멘야 메뉴판 삭제 성공',
  })
  @ApiResponse({
    status: 400,
    description: '해당 ID의 라멘야가 존재하지 않는 경우',
  })
  @ApiResponse({
    status: 403,
    description: '해당 메뉴판의 작성자가 본인이 아닌 경우',
  })
  @ApiResponse({
    status: 404,
    description: '해당 ID의 메뉴판이 존재하지 않는 경우',
  })
  @ApiBearerAuth('accessToken')
  @Delete('/menu-board')
  deleteMenuBoard(
    @User() user: JwtPayload,
    @Body() dto: deleteMenuBoardReqDTO,
  ): Promise<void> {
    return this.ramenyaService.deleteMenuBoard(user, dto);
  }
}
