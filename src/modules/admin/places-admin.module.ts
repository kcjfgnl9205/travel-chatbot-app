import { Module } from '@nestjs/common';

import { PlacesModule } from '../places/places.module';
import { PlacesAdminController } from './places-admin.controller';

/** 관리 화면 "도시 관리". PlacesModule 은 나라를 고친 뒤 해석 메모리를 비우려고 쓴다. */
@Module({ imports: [PlacesModule], controllers: [PlacesAdminController] })
export class PlacesAdminModule {}
