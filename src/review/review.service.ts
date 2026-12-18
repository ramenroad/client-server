import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  NotAcceptableException,
  NotFoundException,
} from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import mongoose, { Model } from 'mongoose';
import { review } from 'schema/review.schema';
import { JwtPayload } from 'src/common/types/jwtpayloadtype';
import { createReviewReqDTO } from './dto/req/createReview.req.dto';
import { CommonService } from 'src/common/common.service';
import { ramenya } from 'schema/ramenya.schema';
import { createReviewResDTO } from './dto/res/createReview.res.dto';
import { getRamenyaReviewsResDTO } from './dto/res/getRamenyaReviews.res.dto';
import { getRamenyaReviewImagesResDTO } from './dto/res/getRamenyaReviewImages.res.dto';
import { updateReviewReqDTO } from './dto/req/updateReview.req.dto';
import { getUserReviewsResDTO } from './dto/res/getUserReviews.res.dto';
import { getReviewResDTO } from './dto/res/getReview.res.dto';
import { user } from 'schema/user.schema';
import { getMyReviewsResDTO } from './dto/res/getMyReviews.res.dto';
import { Express } from 'express';
import { LevelService } from 'src/level/level.service';
import { CreateWithExpResDTO } from 'src/level/dto/res/expResult.res.dto';
import { MAX_REVIEW_IMAGE_COUNT } from 'src/common/constants/image-upload.constant';

@Injectable()
export class ReviewService {
  constructor(
    @InjectModel('review')
    private readonly reviewModel: Model<review>,
    @InjectModel('ramenya') private readonly ramenyaModel: Model<ramenya>,
    @InjectModel('user') private readonly userModel: Model<user>,
    private readonly commonService: CommonService,
    @InjectConnection() private readonly connection: mongoose.Connection,
    private readonly levelService: LevelService,
  ) {}

  //리뷰작성하기 API
  async createReview(
    user: JwtPayload,
    dto: createReviewReqDTO,
    reviewImages: Express.Multer.File[],
  ): Promise<CreateWithExpResDTO> {
    this.validateReviewImageCount(reviewImages?.length ?? 0);

    const ramenya = await this.ramenyaModel
      .findById(dto.ramenyaId)
      .select('rating reviewCount');

    if (!ramenya) {
      throw new InternalServerErrorException('라멘야 정보 조회 실패');
    }

    //이미지 s3에 업로드
    const reviewImagesUrls = [];

    for (const image of reviewImages) {
      const url = await this.commonService.uploadImageFileToS3(
        'images/reviews/',
        image.originalname,
        image,
      );
      reviewImagesUrls.push(url);
    }

    const transactionSession = await this.connection.startSession();
    const menusArray = dto.menus.split(',').map((item) => item.trim());
    let review;

    try {
      transactionSession.startTransaction();
      review = await this.reviewModel.create({
        userId: user.id,
        ramenyaId: dto.ramenyaId,
        rating: dto.rating,
        menus: menusArray,
        review: dto.review,
        reviewImageUrls: reviewImagesUrls,
      });

      //라멘야 정보 업데이트
      const newRating =
        (ramenya.rating * ramenya.reviewCount + Number(dto.rating)) /
        (ramenya.reviewCount + 1);

      await this.ramenyaModel.findByIdAndUpdate(dto.ramenyaId, {
        $push: {
          reviews: review._id,
        },
        $inc: {
          reviewCount: 1,
        },
        rating: parseFloat(newRating.toFixed(10)),
      });

      const userByUserId = await this.userModel.findById(user.id);

      if (!userByUserId) {
        throw new InternalServerErrorException('유저 정보 조회 실패');
      }

      const userNewAvgRating =
        (userByUserId.avgReviewRating * userByUserId.reviewCount + Number(dto.rating)) /
        (userByUserId.reviewCount + 1);

      //유저 정보 업데이트
      await this.userModel.findByIdAndUpdate(user.id, {
        $inc: {
          reviewCount: 1,
        },
        avgReviewRating: parseFloat(userNewAvgRating.toFixed(10)),
      });

      await transactionSession.commitTransaction();
    } catch (error) {
      await transactionSession.abortTransaction();
      throw new Error('리뷰 작성 실패(DB)');
    } finally {
      await transactionSession.endSession();
    }

    // XP 지급 (실패해도 리뷰 작성은 성공으로 처리)
    const exp = await this.levelService.grantForReview(user.id, review);
    return { exp };
  }

  async deleteReview(user: JwtPayload, reviewId: string): Promise<void> {
    const review = await this.reviewModel.findById(reviewId);

    if (!review) {
      throw new NotFoundException('리뷰 정보 조회 실패');
    }

    if (String(review.userId) != user.id) {
      throw new ForbiddenException('리뷰 삭제 권한 없음');
    }

    const transactionSession = await this.connection.startSession();

    try {
      transactionSession.startTransaction();

      const ramenya = await this.ramenyaModel.findById(review.ramenyaId);

      let rating;

      if (ramenya.reviewCount == 1) {
        rating = 0;
      } else {
        rating =
          (ramenya.rating * ramenya.reviewCount - review.rating) /
          (ramenya.reviewCount - 1);
      }

      await this.reviewModel.findByIdAndDelete(reviewId);

      await this.ramenyaModel.findByIdAndUpdate(review.ramenyaId, {
        rating: rating,
        $pull: {
          reviews: reviewId,
        },
        $inc: {
          reviewCount: -1,
        },
      });


      //유저 정보 업데이트
      console.log("리뷰" + review)
      const userByUserId = await this.userModel.findById(review.userId);
      console.log("유저" + userByUserId)


      if (!userByUserId) {
        throw new InternalServerErrorException('유저 정보 조회 실패');
      }
      
      let userNewAvgRating; 

      if (userByUserId.reviewCount == 1) {
        userNewAvgRating = 0;
      } else {
        userNewAvgRating = (userByUserId.avgReviewRating * userByUserId.reviewCount - review.rating) /
        (userByUserId.reviewCount - 1);
      }

      console.log("userNewAvgRating" + userNewAvgRating)
      console.log(typeof userNewAvgRating)

      await this.userModel.findByIdAndUpdate(review.userId, {
        $inc: {
          reviewCount: -1,
        },
        avgReviewRating: parseFloat(userNewAvgRating.toFixed(10)),
      });

      await transactionSession.commitTransaction();
    } catch (error) {
      await transactionSession.abortTransaction();
      throw new Error('리뷰 삭제 transaction 실패');
    } finally {
      await transactionSession.endSession();
    }

    await this.levelService.revokeForReview(reviewId);
  }

  async getRamenyaReview(ramenyaId: string, page?: number, limit?: number): Promise<getRamenyaReviewsResDTO> {
    const total = await this.reviewModel.countDocuments({ ramenyaId });
    const lastPage = Math.ceil(total / limit);

    const reviews = await this.reviewModel
      .find({ ramenyaId })
      .select(
        '_id ramenyaId userId rating review reviewImageUrls createdAt updatedAt menus',
      )
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate({ path: 'userId', select: 'nickname profileImageUrl avgReviewRating reviewCount level' });

    const response = {
      lastPage: lastPage,
      reviews: reviews,
    };

    return response;
  }

  async getRamenyaReviewImages(
    ramenyaId: string,
  ): Promise<getRamenyaReviewImagesResDTO> {
    const ramenyas = await this.reviewModel
      .find({
        ramenyaId: ramenyaId,
      })
      .select('reviewImageUrls');

    const ramenyaReviewImagesUrls = [];

    for (let i = 0; i < ramenyas.length; i++) {
      if (ramenyas[i].reviewImageUrls.length == 0) {
        continue;
      }

      ramenyaReviewImagesUrls.push(...ramenyas[i].reviewImageUrls);
    }

    const response = {
      ramenyaReviewImagesUrls: ramenyaReviewImagesUrls,
    };

    return response;
  }

  async updateReview(
    user: JwtPayload,
    reviewId: string,
    dto: updateReviewReqDTO,
    reviewImages: Express.Multer.File[],
  ) {
    const prevReview = await this.reviewModel.findById(reviewId);
    const ramenya = await this.ramenyaModel.findById(prevReview.ramenyaId);

    if (!prevReview) {
      throw new NotFoundException('리뷰 정보 조회 실패');
    }

    if (String(prevReview.userId) != user.id) {
      throw new ForbiddenException('리뷰 수정 권한 없음');
    }

    // 유지할 기존 이미지 + 새로 올린 이미지 합계로 장수 제한
    this.validateReviewImageCount(
      (dto.reviewImageUrls?.length ?? 0) + (reviewImages?.length ?? 0),
    );

    //이미지 s3에 업로드
    const reviewImagesUrls = dto.reviewImageUrls;

    for (const image of reviewImages) {
      const url = await this.commonService.uploadImageFileToS3(
        'images/reviews/',
        image.originalname,
        image,
      );

      if (url instanceof Error) {
        throw new InternalServerErrorException('S3 이미지 업로드 실패');
      }

      reviewImagesUrls.push(url);
    }

    const transactionSession = await this.connection.startSession();
    const menusArray = dto.menus.split(',').map((item) => item.trim());

    try {
      transactionSession.startTransaction();
      const updatedReview = await this.reviewModel.findByIdAndUpdate(reviewId, {
        rating: dto.rating,
        menus: menusArray,
        review: dto.review,
        reviewImageUrls: reviewImagesUrls,
      });

      //라멘야 정보 업데이트
      const newRating = 
        (ramenya.rating * ramenya.reviewCount - Number(prevReview.rating) + Number(dto.rating)) /
        ramenya.reviewCount;

      await this.ramenyaModel.findByIdAndUpdate(ramenya._id, {
        rating: parseFloat(newRating.toFixed(10)),
      });

      //유저 정보 업데이트
      //기존 리뷰 별점과 수정한 리뷰의 별점이 다른 경우에만 업데이트
      if (prevReview.rating != dto.rating) {
        
        const userByUserId = await this.userModel.findById(prevReview.userId);

        if (!userByUserId) {
          throw new InternalServerErrorException('유저 정보 조회 실패');
        }

        const userNewAvgRating = 
          (userByUserId.avgReviewRating * userByUserId.reviewCount - Number(prevReview.rating) + Number(dto.rating)) /
          (userByUserId.reviewCount);

        await this.userModel.findByIdAndUpdate(prevReview.userId, {
          avgReviewRating: parseFloat(userNewAvgRating.toFixed(10)),
        });
      }
    

      //s3에서 기존 사진들 삭제
      //보안 상 삭제 로직 주석처리 (불필요한 사진 업로드 등 문제 발생 시 저장되었던 이미지 확인해야함)
      /* if (prevReview.reviewImageUrls.length > 0) {
        const s3Keys = prevReview.reviewImageUrls.map(url => {
          const urlObj = new URL(url);
          return urlObj.pathname.substring(1); // 앞의 '/' 제거
        });

        await this.commonService.deleteObjectsFromS3(s3Keys);
      } */

      await transactionSession.commitTransaction();
    } catch (error) {
      await transactionSession.abortTransaction();
      throw new Error('리뷰 수정 트랜잭션 실패');
    } finally {
      await transactionSession.endSession();
    }

    // 사진/글자 수 보너스 재계산
    await this.levelService.recalculateForReview(reviewId, {
      review: dto.review,
      reviewImageUrls: reviewImagesUrls,
    });
  }

  async getUserReviews(userId: string, page: number, limit: number): Promise<getUserReviewsResDTO> {

    const total = await this.reviewModel.countDocuments({ userId });
    const lastPage = Math.ceil(total / limit);
    const user = await this.userModel.findById(userId).select('isPublic reviewCount');

    if (!user) {
      throw new NotFoundException('유저 정보 조회 실패');
    }

    if (user.isPublic == false) {
      throw new ForbiddenException('유저 프로필 미공개');
    }

    const reviews = await this.reviewModel
      .find({ userId: user.id })
      .select(
        '_id ramenyaId rating review reviewImageUrls createdAt updatedAt menus',
      )
      .populate({ path: 'ramenyaId', select: 'name' })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const response = {
      reviewCount: user.reviewCount,
      lastPage: lastPage,
      reviews: reviews,
    };

    return response;
  }

  async getReview(
    user: JwtPayload,
    reviewId: string,
  ): Promise<getReviewResDTO> {
    const review = await this.reviewModel
      .findById(reviewId)
      .select(
        '_id ramenyaId userId rating review reviewImageUrls createdAt updatedAt menus',
      )
      .populate({ path: 'ramenyaId', select: 'name' });

    if (!review) {
      throw new NotFoundException('리뷰 정보 조회 실패');
    }

    if (String(review.userId) != user.id) {
      throw new ForbiddenException('리뷰 조회 권한 없음');
    }

    return review;
  }

  async getMyReviews(user: JwtPayload, page: number, limit: number): Promise<getMyReviewsResDTO> {

    const total = await this.reviewModel.countDocuments({ userId: user.id });
    const lastPage = Math.ceil(total / limit);
    const userInfo = await this.userModel.findById(user.id).select('isPublic reviewCount');

    const reviews = await this.reviewModel
      .find({ userId: user.id })
      .select(
        '_id ramenyaId rating review reviewImageUrls createdAt updatedAt menus',
      )
      .populate({ path: 'ramenyaId', select: 'name' })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const response = {
      reviewCount: userInfo.reviewCount,
      lastPage: lastPage,
      reviews: reviews,
    };

    return response;

  }

  private validateReviewImageCount(count: number) {
    if (count > MAX_REVIEW_IMAGE_COUNT) {
      throw new BadRequestException(
        `리뷰 이미지는 최대 ${MAX_REVIEW_IMAGE_COUNT}장까지만 업로드할 수 있습니다.`,
      );
    }
  }
}
