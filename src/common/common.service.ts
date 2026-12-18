import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import * as AWS from 'aws-sdk';
import * as sharp from 'sharp';
import { Express } from 'express';
import {
  MAX_IMAGE_DIMENSION,
  MAX_IMAGE_SIZE,
  MAX_INPUT_PIXELS,
} from './constants/image-upload.constant';

@Injectable()
export class CommonService {
  private readonly s3: AWS.S3;
  private readonly MAXIMUM_IMAGE_SIZE: number;
  private readonly ACCEPTABLE_MIME_TYPES: string[];
  public readonly S3_BUCKET_NAME: string;

  constructor() {
    AWS.config.update({
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY,
        secretAccessKey: process.env.S3_SECRET_KEY,
      },
    });
    this.s3 = new AWS.S3();
    this.MAXIMUM_IMAGE_SIZE = MAX_IMAGE_SIZE; // 이미지 용량 5MB 제한
    this.ACCEPTABLE_MIME_TYPES = ['image/jpg', 'image/png', 'image/jpeg', 'image/webp']; // 이미지 확장자 제한
    this.S3_BUCKET_NAME = process.env.S3_BUCKET_NAME;
  }

  async uploadImageFileToS3(
    path: string,
    name: string,
    file: Express.Multer.File,
  ): Promise<string | Error> {
    if (!this.ACCEPTABLE_MIME_TYPES.includes(file.mimetype)) {
      throw new BadRequestException(
        '이미지 파일 확장자는 jpg, png, jpeg, webp만 가능합니다.',
      );
    }
    if (file.size > this.MAXIMUM_IMAGE_SIZE) {
      throw new BadRequestException(
        '업로드 가능한 이미지 최대 용량은 5MB입니다.',
      );
    }

    //모든 이미지는 webp로 변환하여 업로드
    const webpBuffer = await this.convertToWebp(file.buffer);

    try {
      await new AWS.S3()
        .putObject({
          Key: path + name + '.webp',
          Body: webpBuffer,
          Bucket: this.S3_BUCKET_NAME,
          ContentType: 'image/webp',
        })
        .promise();

      const url = `https://${this.S3_BUCKET_NAME}.s3.amazonaws.com/${path}${name}.webp`;

      return url;
    } catch (error) {
      return new Error('S3 업로드 실패');
    }
  }

  async convertToWebp(buffer: Buffer): Promise<Buffer> {
    try {
      const webpBuffer = await sharp(buffer, { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate() // EXIF 방향 정보를 픽셀에 반영 (메타데이터 제거 시 사진이 눕는 문제 방지)
        .resize({
          width: MAX_IMAGE_DIMENSION,
          height: MAX_IMAGE_DIMENSION,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .keepIccProfile() // Display P3 등 원본 색 공간 유지
        .webp({ quality: 90, effort: 4, smartSubsample: true })
        .toBuffer();

      return webpBuffer;
    } catch (error) {
      if (error instanceof Error && error.message.includes('pixel limit')) {
        throw new BadRequestException('이미지 해상도가 너무 큽니다.');
      }
      throw new Error('WebP 변환 실패');
    }
  }

  async deleteObjectFromS3(path: string, name: string) {
    try {
      await this.s3.deleteObject({
        Bucket: this.S3_BUCKET_NAME,
        Key: path + name + '.webp',
      }).promise();
    } catch (error) {
      throw new Error('S3 이미지 삭제 실패');
    }
  }
  async deleteObjectsFromS3(paths: string[]) {
    try {
      await this.s3.deleteObjects({
        Bucket: this.S3_BUCKET_NAME,
        Delete: {
          Objects: paths.map((path) => ({ Key: path })),
        },
      }).promise();
    } catch (error) {
      throw new Error('S3 이미지 삭제 실패');
    }
  }
}
