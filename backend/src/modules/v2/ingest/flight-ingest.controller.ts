import { BadRequestException, Body, Controller, Get, Logger, Post, UseGuards } from '@nestjs/common';
import {
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';

import { IngestTokenGuard } from '../../../common/guards/ingest-token.guard';
import { V2FlightsRepository } from '../db/flights.repository';
import { addMonths, cycleOffset, seoulMonth, seoulToday } from '../recommend/dates';
import { DATED_PRICE_MAX_AGE_MS } from '../recommend/flight.service';
import { V2MetaService } from '../recommend/meta.service';
import { checkDatedPrices, checkPrices, checkRuns } from './flight-ingest.validate';

/** 수집이 한 바퀴 도는 날수. 하루에 달 하나씩 훑어 이만큼이면 12 개월을 덮는다. */
export const CYCLE_DAYS = 12;
/** 한 번에 받는 최대 건수. `prices`·`datedPrices` 를 따로 센다. 노선당 하루 한 건이라 넉넉하다. */
export const MAX_PRICES = 1000;

/**
 * 항공권 최저가 수집 API (`docs/v2/FLIGHT-PRICE-INGEST.md`).
 *
 * 외부 수집 배치가 하루 한 번 노선과 달을 받아 가 그 달의 최저가를 보낸다. 그 최저가의
 * 일정처럼 날짜가 정해진 가격이 있으면 `datedPrices` 로 같이 보낸다.
 * 관리 API 와 **토큰이 다르다** — `X-Ingest-Token`, `FLIGHT_INGEST_TOKEN`.
 */
@ApiTags('v2 수집 · 항공권')
@ApiHeader({ name: 'X-Ingest-Token', description: 'FLIGHT_INGEST_TOKEN', required: true })
@UseGuards(IngestTokenGuard)
@Controller('api/v2/flight-prices')
export class V2FlightIngestController {
  private readonly logger = new Logger(V2FlightIngestController.name);

  constructor(
    private readonly repo: V2FlightsRepository,
    private readonly meta: V2MetaService,
  ) {}

  @Get('routes')
  @ApiOperation({
    summary: '수집할 노선 목록',
    description:
      '매일 이 목록을 받아 간다. 노선과 **그날 훑을 달**이 같이 온다 — 어느 달을 모을지는 서버가 정하므로 수집 쪽이 순서를 들고 있지 않아도 된다.',
  })
  @ApiResponse({ status: 404, description: 'FLIGHT_INGEST_TOKEN 이 설정되지 않았다' })
  async routes() {
    const [rows, meta] = await Promise.all([this.repo.activeRoutes(), this.meta.get()]);
    const airportsOf = (city: string) =>
      meta.airports.filter((a) => a.city_code === city).map((a) => a.code);

    // ⚠️ **어느 달을 훑을지는 서버가 정한다.** 12 개월을 날마다 전부 받으면 노선 225 개
    //    기준 하루 2,700 건이다. 대신 하루에 달 하나씩 돌려 12 일에 한 바퀴를 채운다.
    //    보내는 쪽은 받은 `departMonth` 를 그대로 쓰면 되고 순서를 들고 있을 필요가 없다.
    const now = new Date();
    const thisMonth = seoulMonth(now);
    const offset = cycleOffset(now, CYCLE_DAYS);
    // `months_ahead` 가 offset 보다 작은 노선은 오늘 차례가 아니다. 지방 노선을 3 으로
    // 두면 가까운 석 달만 훑고 나머지 아홉 번은 쉰다.
    const due = rows.filter((r) => offset < r.months_ahead);

    return {
      cycleDays: CYCLE_DAYS,
      routes: due.map((r) => ({
        originCity: r.origin_city,
        destCity: r.dest_city,
        originAirports: airportsOf(r.origin_city),
        destAirports: airportsOf(r.dest_city),
        departMonth: addMonths(thisMonth, offset),
        priority: r.priority,
      })),
    };
  }

  /**
   * ⚠️ **한 건이 틀려도 나머지는 저장한다.** 노선 수십 개를 한 번에 보내므로, 공항 코드
   *    하나 때문에 그날 전체를 버리면 고쳐 보낼 때까지 모든 노선에 가격이 없다.
   */
  @Post()
  @ApiOperation({
    summary: '최저가 적재',
    description:
      '`prices` 는 월별(노선 × 달마다 한 행, 박수 무관), `datedPrices` 는 날짜별(노선 × 가는 날 × 오는 날마다 한 행, 왕복만)이다. ' +
      '둘 중 하나만 보내도 된다. 같은 칸이면 덮어쓰므로 5xx·타임아웃이면 같은 본문을 그대로 다시 보내도 안전하다.',
  })
  @ApiResponse({ status: 201, description: '받았다. 일부 거절됐을 수 있으니 errors·dated.errors 를 본다' })
  @ApiResponse({ status: 400, description: '본문이 깨졌거나 prices·datedPrices 가 각각 1000건을 넘는다' })
  @ApiResponse({ status: 401, description: '토큰이 틀렸다' })
  async ingest(@Body() body: unknown) {
    const b = (body ?? {}) as Record<string, unknown>;
    const provider = typeof b.provider === 'string' ? b.provider.trim().slice(0, 30) : '';
    // 본문 자체가 못 쓸 모양이면 400 이다. 한 건짜리 오류(errors)와 구분한다.
    if (!provider) throw new BadRequestException('provider 가 없다');
    const raw = b.prices ?? [];
    const rawDated = b.datedPrices ?? [];
    if (!Array.isArray(raw)) throw new BadRequestException('prices 가 배열이 아니다');
    if (!Array.isArray(rawDated)) throw new BadRequestException('datedPrices 가 배열이 아니다');
    if (b.prices == null && b.datedPrices == null) throw new BadRequestException('prices 나 datedPrices 가 있어야 한다');
    if (raw.length > MAX_PRICES) throw new BadRequestException(`prices 는 한 번에 ${MAX_PRICES} 건까지다`);
    if (rawDated.length > MAX_PRICES) throw new BadRequestException(`datedPrices 는 한 번에 ${MAX_PRICES} 건까지다`);

    const meta = await this.meta.get();
    const now = new Date();
    const { prices, errors } = checkPrices(raw, meta, seoulMonth(now));
    if (prices.length) await this.repo.saveMonthPrices(prices, provider, now);
    const dated = checkDatedPrices(rawDated, meta, seoulToday(now));
    if (dated.prices.length) await this.repo.saveDatedPrices(dated.prices, provider, now, DATED_PRICE_MAX_AGE_MS);

    const runs = checkRuns(b.runs, new Set(meta.flightCities.map((c) => c.code)));
    for (const run of runs) await this.repo.markRun(run.originCity, run.destCity, run.status, now);

    this.logger.log(
      `flight prices provider=${provider} saved=${prices.length} rejected=${errors.length} ` +
        `dated=${dated.prices.length} datedRejected=${dated.errors.length} runs=${runs.length}`,
    );
    // 오류가 수백 건이면 본문이 통째로 틀린 것이다. 앞 50건이면 원인을 찾기에 넉넉하다.
    return {
      saved: prices.length,
      rejected: errors.length,
      errors: errors.slice(0, 50),
      dated: { saved: dated.prices.length, rejected: dated.errors.length, errors: dated.errors.slice(0, 50) },
    };
  }
}
