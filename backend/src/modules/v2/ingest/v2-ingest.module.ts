import { Module } from '@nestjs/common';

import { V2CoreModule } from '../v2-core.module';
import { V2FlightIngestController } from './flight-ingest.controller';

/**
 * 외부 수집 배치가 쓰는 입구. 관리 API 와 **토큰이 다르다**
 * (`FLIGHT_INGEST_TOKEN` · `X-Ingest-Token`).
 */
@Module({ imports: [V2CoreModule], controllers: [V2FlightIngestController] })
export class V2IngestModule {}
