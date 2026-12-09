import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { eventSchema } from 'schema/event.schema';
import { ramenyaSchema } from 'schema/ramenya.schema';
import { EventController } from './event.controller';
import { EventService } from './event.service';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: 'event', schema: eventSchema },
      { name: 'ramenya', schema: ramenyaSchema },
    ]),
  ],
  controllers: [EventController],
  providers: [EventService],
})
export class EventModule {}
