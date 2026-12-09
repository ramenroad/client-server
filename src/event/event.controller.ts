import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { Public } from 'src/common/decorators/public.decorator';
import { EventService } from './event.service';
import { getEventsReqDTO } from './dto/req/getEvents.req.dto';
import { getEventsResDTO } from './dto/res/getEvents.res.dto';
import { getEventByIdResDTO } from './dto/res/getEventById.res.dto';

@Controller('event')
export class EventController {
  constructor(private readonly eventService: EventService) {}

  @Public()
  @ApiOperation({
    summary: '이벤트 달력 조회',
    description:
      'startDate ~ endDate 사이에 하루라도 진행되는 공개 이벤트를 시작일 순으로 조회합니다. ' +
      '종료일이 없는 이벤트는 시작일 이후 모든 기간에 포함됩니다.',
  })
  @ApiResponse({
    status: 200,
    description: '이벤트 달력 조회 성공',
    type: getEventsResDTO,
    isArray: true,
  })
  @ApiResponse({
    status: 400,
    description: '날짜 형식이 잘못됐거나 endDate가 startDate보다 빠른 경우',
  })
  @Get()
  getEvents(@Query() query: getEventsReqDTO): Promise<getEventsResDTO[]> {
    return this.eventService.getEvents(query);
  }

  @Public()
  @ApiOperation({
    summary: '이벤트 상세 조회',
    description: '공개된 이벤트의 상세 정보를 조회합니다.',
  })
  @ApiResponse({
    status: 200,
    description: '이벤트 상세 조회 성공',
    type: getEventByIdResDTO,
  })
  @ApiResponse({
    status: 400,
    description: '이벤트 ID 형식이 잘못된 경우',
  })
  @ApiResponse({
    status: 404,
    description: '이벤트가 없거나 공개되지 않은 경우',
  })
  @Get('/:eventId')
  getEventById(@Param('eventId') eventId: string): Promise<getEventByIdResDTO> {
    return this.eventService.getEventById(eventId);
  }
}
