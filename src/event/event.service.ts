import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types, isValidObjectId } from 'mongoose';
import { EventStatus, event } from 'schema/event.schema';
import { ramenya } from 'schema/ramenya.schema';
import { getEventsReqDTO } from './dto/req/getEvents.req.dto';
import { getEventsResDTO } from './dto/res/getEvents.res.dto';
import { getEventByIdResDTO } from './dto/res/getEventById.res.dto';
import {
  computeEventProgress,
  kstEndOfDay,
  kstStartOfDay,
  toKstDateString,
} from './event.utils';

type EventSummary = Pick<
  event,
  | '_id'
  | 'name'
  | 'category'
  | 'startDate'
  | 'endDate'
  | 'endCondition'
  | 'thumbnailUrl'
>;

@Injectable()
export class EventService {
  constructor(
    @InjectModel('event') private readonly eventModel: Model<event>,
    @InjectModel('ramenya') private readonly ramenyaModel: Model<ramenya>,
  ) {}

  async getEvents(query: getEventsReqDTO): Promise<getEventsResDTO[]> {
    const rangeStart = kstStartOfDay(query.startDate);
    const rangeEnd = kstEndOfDay(query.endDate);

    if (!rangeStart || !rangeEnd) {
      throw new BadRequestException('존재하지 않는 날짜입니다.');
    }
    if (rangeEnd < rangeStart) {
      throw new BadRequestException(
        'endDate는 startDate보다 빠를 수 없습니다.',
      );
    }

    // 조회 기간과 하루라도 겹치는 이벤트. endDate가 없으면 종료일 미정이다.
    const events = await this.eventModel
      .find({
        status: EventStatus.PUBLISHED,
        startDate: { $lte: rangeEnd },
        $or: [{ endDate: { $gte: rangeStart } }, { endDate: null }],
      })
      .select('name category startDate endDate endCondition thumbnailUrl')
      .sort({ startDate: 1, _id: 1 })
      .lean();

    return events.map((found) => this.toSummary(found));
  }

  async getEventById(eventId: string): Promise<getEventByIdResDTO> {
    if (!isValidObjectId(eventId)) {
      throw new BadRequestException('올바르지 않은 이벤트 ID입니다.');
    }

    const found = await this.eventModel
      .findOne({ _id: eventId, status: EventStatus.PUBLISHED })
      .lean();

    if (!found) {
      throw new NotFoundException('존재하지 않는 이벤트입니다.');
    }

    // 원문 캡션, 검수 메모(source) 같은 어드민용 필드가 나가지 않도록 필드를 골라서 반환한다.
    return {
      ...this.toSummary(found),
      ramenyas: await this.findRamenyas(found.ramenyaIds ?? []),
      hostRamenyaId: found.hostRamenyaId,
      externalParticipants: found.externalParticipants ?? [],
      menus: found.menus ?? [],
      imageUrls: found.imageUrls ?? [],
      instagramUrl: found.instagramUrl,
      description: found.description,
      notice: found.notice,
      popupLocation: found.popupLocation,
    };
  }

  /** 참여 매장을 저장된 순서대로 조회한다. 삭제된 매장은 상세 페이지가 없으므로 뺀다. */
  private async findRamenyas(
    ids: Types.ObjectId[],
  ): Promise<getEventByIdResDTO['ramenyas']> {
    const ramenyas = await this.ramenyaModel
      .find({ _id: { $in: ids }, isDeleted: { $ne: true } })
      .select('name thumbnailUrl region address')
      .lean();
    const ramenyaById = new Map(ramenyas.map((r) => [String(r._id), r]));

    return ids.map((id) => ramenyaById.get(String(id))).filter(Boolean);
  }

  private toSummary(found: EventSummary): getEventsResDTO {
    return {
      _id: found._id,
      name: found.name,
      category: found.category,
      progress: computeEventProgress(found.startDate, found.endDate),
      startDate: toKstDateString(found.startDate),
      endDate: found.endDate ? toKstDateString(found.endDate) : null,
      endCondition: found.endCondition,
      thumbnailUrl: found.thumbnailUrl,
    };
  }
}
