import { Module } from '@nestjs/common';
import { LocationsModule } from '../locations/locations.module';
import { IncidentsController } from './incidents.controller';
import { IncidentsService } from './incidents.service';

@Module({ imports: [LocationsModule], controllers: [IncidentsController], providers: [IncidentsService] })
export class IncidentsModule {}
