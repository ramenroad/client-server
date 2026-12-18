import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { getRamenyasResDTO } from './dto/res/getRamenyas.res.dto';
import { getRamenyaByIdResDTO } from './dto/res/getRamenyaById.res.dto';
import { ramenya } from 'schema/ramenya.schema';
import { ramenyaGroup } from 'schema/ramenyaGroup.schema';
import { Bookmark } from 'schema/bookmark.schema';
import { getRamenyaGroupsResDTO } from './dto/res/getRamenyaGroups.res.dto';
import { getNearByRamenyaResDTO } from './dto/res/getNearByRamenya.res.dto';
import { JwtPayload } from 'src/common/types/jwtpayloadtype';
import { uploadMenuBoardReqDTO } from './dto/req/uploadMenuBoard.req.dto';
import { CommonService } from 'src/common/common.service';
import { v4 as uuidv4 } from 'uuid';
import { deleteMenuBoardReqDTO } from './dto/req/deleteMenuBoard.req.dto';
import { Express } from 'express';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { currentThumbnailUrls } from './ramenya.utils';

@Injectable()
export class RamenyaService {
  constructor(
    @InjectModel('ramenya') private readonly ramenyaModel: Model<ramenya>,
    @InjectModel('ramenyaGroup')
    private readonly ramenyaGroupModel: Model<ramenyaGroup>,
    @InjectModel('bookmark') private readonly bookmarkModel: Model<Bookmark>,
    private readonly commonService: CommonService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getRamenyas(
    region?: string,
    genre?: string,
  ): Promise<getRamenyasResDTO[]> {
    type queryType = {
      region?: string;
      genre?: {
        $in: string[];
      };
    };

    const query: queryType = {};

    if (region) {
      query.region = region;
    }
    if (genre) {
      const searchKeywordOfGenreArray = genre.split(',');

      query.genre = { $in: searchKeywordOfGenreArray };
    }

    const ramenyas = await this.ramenyaModel
      .find(query)
      .select(
        'name thumbnailUrl genre region address businessHours longitude latitude ramenroadReview rating reviewCount',
      )
      .sort({ reviewCount: -1 });

    return ramenyas;
  }

  async getRamenyaById(id: string, userId?: string): Promise<getRamenyaByIdResDTO> {
    const ramenya = await this.ramenyaModel
      .findById(id)
      .select(
        'name thumbnailUrl thumbnailUrls genre region address latitude longitude contactNumber instagramProfile businessHours recommendedMenu ramenroadReview isSelfmadeNoodle rating reviewCount menus reviews kakaoMapUrl kakaoMapDeepLink naverMapUrl naverMapDeepLink googleMapUrl googleMapDeepLink menuBoard isDeleted',
      )
      .populate({
        path: 'reviews',
        options: { limit: 3, sort: { createdAt: -1 } },
        populate: { path: 'userId', select: 'nickname profileImageUrl level' },
      })
      .populate({
        path: 'menuBoard',
        populate: { path: 'userId', select: 'nickname profileImageUrl' },
      });

    if (!ramenya) {
      throw new HttpException('Ramenya not found', HttpStatus.NOT_FOUND);
    }

    if (ramenya.isDeleted) {
      throw new NotFoundException('존재하지 않는 라멘 매장입니다.');
    }

    // 라멘야 조회 이벤트 발생
    if (userId) {
      this.eventEmitter.emit('ramenya.viewed', {
        userId,
        ramenyaId: id,
      });
    }

    const isBookmarked = userId
      ? (await this.bookmarkModel.exists({
          user: new Types.ObjectId(userId),
          ramenya: ramenya._id,
        })) != null
      : false;

    const ramenyaObject = ramenya.toObject();

    return {
      ...ramenyaObject,
      thumbnailUrls: currentThumbnailUrls(ramenyaObject),
      isBookmarked,
    };
  }

  async addBookmark(user: JwtPayload, ramenyaId: string): Promise<void> {
    const ramenya = await this.ramenyaModel.findById(ramenyaId);

    if (!ramenya || ramenya.isDeleted) {
      throw new NotFoundException('존재하지 않는 라멘 매장입니다.');
    }

    try {
      await this.bookmarkModel.create({
        user: new Types.ObjectId(user.id),
        ramenya: ramenya._id,
      });
    } catch (error) {
      // 동시 요청으로 unique index에 걸린 경우
      if (error.code === 11000) {
        throw new BadRequestException('이미 저장한 매장입니다.');
      }
      throw error;
    }

    return;
  }

  async removeBookmark(user: JwtPayload, ramenyaId: string): Promise<void> {
    const bookmark = await this.bookmarkModel.findOneAndDelete({
      user: new Types.ObjectId(user.id),
      ramenya: new Types.ObjectId(ramenyaId),
    });

    if (!bookmark) {
      throw new BadRequestException('저장하지 않은 매장입니다.');
    }

    return;
  }

  async getRamenyasRegion(): Promise<Array<string>> {
    const result = await this.ramenyaModel.find().select('region');

    const regions = [];

    let i;
    for (i = 0; i < result.length; i++) {
      regions.push(result[i].region);
    }

    const regionsSet = new Set(regions);
    const uniqueRegions = [...regionsSet];

    return uniqueRegions;
  }

  async getRamenyaGroups(): Promise<getRamenyaGroupsResDTO[]> {
    const ramenyaGroups = await this.ramenyaGroupModel
      .find({
        isShown: true,
      })
      .sort({ priority: 1 });

    return ramenyaGroups;
  }

  async getNearByRamenya(
    latitude: number,
    longitude: number,
    radius: number,
  ): Promise<getNearByRamenyaResDTO> {
    const ramenyas = await this.ramenyaModel
      .find({
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [longitude, latitude],
            },
            $maxDistance: radius,
          },
        },
      })
      .select(
        'name thumbnailUrl genre region address businessHours longitude latitude rating reviewCount',
      )
      .sort({ rating: -1 });

    return {
      ramenyas: ramenyas,
    };
  }

  async uploadMenuBoard(
    user: JwtPayload,
    dto: uploadMenuBoardReqDTO,
    menuBoardImages: Express.Multer.File[],
  ): Promise<void> {
    const ramenya = await this.ramenyaModel.findById(dto.ramenyaId);

    if (!ramenya) {
      throw new NotFoundException('존재하지 않는 라멘 매장입니다.');
    }

    for (const image of menuBoardImages) {
      const url = await this.commonService.uploadImageFileToS3(
        'images/menu-board/',
        uuidv4(),
        image,
      );

      if (url instanceof Error) {
        throw new InternalServerErrorException('S3 이미지 업로드 실패');
      }

      await this.ramenyaModel
        .findByIdAndUpdate(ramenya._id, {
          $push: {
            menuBoard: {
              imageUrl: url,
              description: dto.description,
              userId: user.id,
            },
          },
        })
        .catch((error) => {
          throw new InternalServerErrorException('메뉴판 업로드 실패');
        });
    }

    return;
  }

  async deleteMenuBoard(
    user: JwtPayload,
    dto: deleteMenuBoardReqDTO,
  ): Promise<void> {
    const ramenya = await this.ramenyaModel.findById(dto.ramenyaId);

    if (!ramenya) {
      throw new BadRequestException('존재하지 않는 라멘 매장입니다.');
    }

    const menuBoard = ramenya.menuBoard.find(
      (menuBoard) => String(menuBoard._id) === dto.menuBoardId,
    );

    if (!menuBoard) {
      throw new NotFoundException('존재하지 않는 메뉴판입니다.');
    }

    if (String(menuBoard.userId) !== user.id) {
      throw new ForbiddenException('메뉴판 삭제 권한이 없습니다.');
    }

    await this.ramenyaModel.findByIdAndUpdate(dto.ramenyaId, {
      $pull: {
        menuBoard: { _id: dto.menuBoardId },
      },
    });
  }
}
