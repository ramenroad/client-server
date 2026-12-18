import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document } from 'mongoose';
import { Schema as MongooseSchema } from 'mongoose';

@Schema({
  timestamps: { createdAt: true, updatedAt: false },
  versionKey: false,
})
export class MenuBoard {
  _id: MongooseSchema.Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: 'user', required: true })
  userId: MongooseSchema.Types.ObjectId; // 작성자 ID (User 스키마와 연결)

  @Prop({ required: true })
  imageUrl: string;

  @Prop({ required: false })
  description: string;

  @Prop({ required: true, default: true })
  isApproved: boolean;

  createdAt: Date;
}

export const MenuBoardSchema = SchemaFactory.createForClass(MenuBoard);

@Schema({
  timestamps: { createdAt: 'createdAt', updatedAt: 'updatedAt' },
  versionKey: false,
})
export class ramenya extends Document {
  @Prop({
    required: true,
    unique: true,
  })
  name: string;

  /** 대표 사진 중 첫 번째. thumbnailUrls[0]과 항상 같다 (어드민에서 맞춰 저장). */
  @Prop({
    required: false,
  })
  thumbnailUrl: string;

  /** 대표 사진 목록. 순서대로 노출되고 첫 번째가 thumbnailUrl이다. */
  @Prop({
    type: [String],
    default: [],
  })
  thumbnailUrls: string[];

  @Prop({
    required: true,
  })
  genre: string[];

  @Prop({
    required: true,
  })
  region: string;

  @Prop({
    required: true,
  })
  address: string;

  @Prop({
    required: true,
  })
  latitude: number;

  @Prop({
    required: true,
  })
  longitude: number;

  @Prop({
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point',
    },
    coordinates: {
      type: [Number],
      required: true,
    },
  })
  location: {
    type: 'Point';
    coordinates: [number, number]; // [lng, lat]
  };

  @Prop()
  contactNumber: string;

  @Prop()
  instagramProfile: string;

  @Prop([
    {
      day: { type: String, required: true },
      operatingTime: { type: String },
      breakTime: { type: String },
      isOpen: { type: Boolean, required: true },
      _id: false,
    },
  ])
  businessHours: {
    day: string;
    operatingTime?: string;
    breakTime?: string;
    isOpen: boolean;
  }[];

  @Prop([{ name: String, price: Number, _id: false }])
  recommendedMenu: { name: string; price: number }[];

  @Prop({
    required: true,
    type: {
      oneLineReview: { type: String, required: true },
      description: { type: String, required: true },
    },
    _id: false,
  })
  ramenroadReview: { oneLineReview: string; description: string };

  @Prop({
    required: true,
  })
  isSelfmadeNoodle: boolean;

  @Prop({
    required: true,
    default: [],
  })
  menus: string[];

  @Prop({
    type: Number,
    default: 0,
    required: true,
  })
  rating: number;

  @Prop({
    type: Number,
    default: 0,
    required: true,
  })
  reviewCount: number;

  @Prop({
    type: [{ type: MongooseSchema.Types.ObjectId, ref: 'review' }], // 배열로 수정
    required: false,
  })
  reviews: MongooseSchema.Types.ObjectId[];

  @Prop({
    required: false,
  })
  kakaoMapUrl: string;

  @Prop({
    required: false,
  })
  kakaoMapDeepLink: string;

  @Prop({
    required: false,
  })
  naverMapUrl: string;

  @Prop({
    required: false,
  })
  naverMapDeepLink: string;

  @Prop({
    required: false,
  })
  googleMapUrl: string;

  @Prop({
    required: false,
  })
  googleMapDeepLink: string;

  @Prop({
    type: [MenuBoardSchema],
    default: [],
  })
  menuBoard: MenuBoard[];

  @Prop({
    required: false,
    default: false,
  })
  isDeleted?: boolean;
}

export const ramenyaSchema = SchemaFactory.createForClass(ramenya);
ramenyaSchema.index({ location: '2dsphere' });
