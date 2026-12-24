import { Injectable } from '@nestjs/common';

import { V2Db } from './v2-db.service';

/** 수집 배치가 받아 가는 노선 한 줄. */
export interface BatchRouteRow {
  origin_city: string;
  dest_city: string;
  months_ahead: number;
  priority: number;
}

/** 월별 예상가 한 줄 (`v2_flight_month_prices`). */
export interface MonthPriceRow {
  id: number;
  depart_month: string;
  price_per_adult: number;
  currency: string;
  fetched_at: string;
}

/** 그 달에 싼 목적지 한 줄. "2 월에 어디가 싸?" 에 쓴다. */
export interface CheapestDestRow {
  dest_city: string;
  price_per_adult: number;
  currency: string;
  fetched_at: string;
}

/** 그 출발지에서 많이 가는 목적지 한 줄. 도착지를 안 말했을 때 보여줄 목록이다. */
export interface PopularDestRow {
  dest_city: string;
  priority: number;
}

/** 나라별 항공 도시 수. 관리 화면의 나라 → 도시 선택에 쓴다. */
export interface FlightCountryRow {
  country_code: string | null;
  city_count: number;
  airport_count: number;
}

/** 목적지별 가장 가까운 달의 예상가. 목록 카드의 값 줄에 쓴다. */
export interface DestMonthPriceRow {
  dest_city: string;
  depart_month: string;
  price_per_adult: number;
  currency: string;
}

/** 수집 배치가 보내온 월별 가격 한 건. */
export interface IncomingMonthPrice {
  originCity: string;
  destCity: string;
  departMonth: string;
  /** 그 최저가가 몇 박 일정이었는지. 참고값이고 키가 아니다. 안 보냈으면 null. */
  nights: number | null;
  pricePerAdult: number;
  currency: string;
}

/**
 * 항공권 예상가와 검색 기록 (DESIGN.md 12장).
 *
 * 예상가는 **달 단위**다 — 수집이 "그 달 왕복 최저가" 를 박수와 상관없이 모으기 때문이다.
 *
 * ⚠️ 날짜별 표(`v2_flight_prices`)는 **남아 있지만 읽고 쓰는 코드가 없다.** 날짜까지
 *    정확히 보여줘야 하는 노선이 생기면 그때 쓴다. 표를 지우지 않은 것은 일부러다.
 */
@Injectable()
export class V2FlightsRepository {
  constructor(private readonly db: V2Db) {}

  /**
   * 그 달의 예상가. **노선의 참고가지, 그 날짜의 가격이 아니다.**
   *
   * 모으는 값이 "그 달 왕복 3 박 최저가" 라서 날짜가 아니라 달로 맞춘다. 사용자가
   * "1 월 12 일" 을 물으면 `2027-01` 을 찾는다. 카드도 그래서 날짜가 아니라 달을 찍는다
   * ("2027년 1월 예상 최저가").
   *
   * `fromMonth` 보다 앞선 달은 보지 않는다. 지난 달 가격은 살 수 없는 값이다.
   *
   * ⚠️ **공항을 보지 않는다.** 서울을 ICN 으로 모았는데 사용자가 "김포" 라고 말하면
   *    공항까지 맞출 때 가격이 사라진다. 어차피 참고가라 도시까지만 맞춘다.
   */
  async monthPrice(p: {
    originCity: string;
    destCity: string;
    month: string;
    maxAgeMs: number;
    now?: Date;
  }): Promise<MonthPriceRow | undefined> {
    return this.db.one<MonthPriceRow>(
      `SELECT id, depart_month, price_per_adult, currency, fetched_at
         FROM v2_flight_month_prices
        WHERE origin_city = ? AND dest_city = ? AND depart_month = ? AND currency = 'KRW'
          AND fetched_at > ?
        ORDER BY price_per_adult ASC LIMIT 1`,
      [p.originCity, p.destCity, p.month, staleBefore(p.maxAgeMs, p.now)],
    );
  }

  /**
   * `fromMonth` 부터 세어 **가장 가까운 달**의 예상가. 날짜를 말하지 않은 질문에 쓴다.
   *
   * 이번 달이 비어 있으면 다음 달로 넘어간다 — 12 일에 한 바퀴 도는 수집이라 아직
   * 안 받은 달이 있을 수 있고, 이번 달은 남은 날이 적어 아예 값이 없기도 하다.
   */
  async nearestMonthPrice(p: {
    originCity: string;
    destCity: string;
    fromMonth: string;
    maxAgeMs: number;
    now?: Date;
  }): Promise<MonthPriceRow | undefined> {
    return this.db.one<MonthPriceRow>(
      `SELECT id, depart_month, price_per_adult, currency, fetched_at
         FROM v2_flight_month_prices
        WHERE origin_city = ? AND dest_city = ? AND depart_month >= ? AND currency = 'KRW'
          AND fetched_at > ?
        ORDER BY depart_month ASC, price_per_adult ASC LIMIT 1`,
      [p.originCity, p.destCity, p.fromMonth, staleBefore(p.maxAgeMs, p.now)],
    );
  }

  /**
   * 그 달에 그 도시에서 싸게 가는 곳. "2 월에 어디가 싸?" 를 받을 때 쓴다.
   *
   * 한 점(D+30)만 들고 있던 때는 달끼리 견줄 수가 없어 이런 질문 자체가 성립하지 않았다.
   *
   * ⚠️ **아직 부르는 곳이 없다.** 질의 분석이 "2 월에 어디가 싸?" 를 아직 못 뽑는다
   *    (DESIGN.md 16장 "출시 전에 필요"). 조회만 먼저 둔 것은 일부러다.
   */
  async cheapestDests(p: {
    originCity: string;
    month: string;
    limit: number;
    maxAgeMs: number;
    now?: Date;
  }): Promise<CheapestDestRow[]> {
    return this.db.select<CheapestDestRow>(
      `SELECT dest_city, price_per_adult, currency, fetched_at
         FROM v2_flight_month_prices
        WHERE origin_city = ? AND depart_month = ? AND currency = 'KRW'
          AND fetched_at > ?
        ORDER BY price_per_adult ASC LIMIT ?`,
      [p.originCity, p.month, staleBefore(p.maxAgeMs, p.now), p.limit],
    );
  }

  /**
   * 항공 도시가 있는 나라 목록. 나라 표는 따로 없고 `v2_flight_cities.country_code` 에서 모은다.
   *
   * ⚠️ **나라가 비어 있는 도시도 한 줄(null)로 돌려준다.** 빼면 그 도시는 나라 → 도시
   *    선택으로는 영영 고를 수 없게 된다. 맨 뒤에 둔다.
   */
  async countries(): Promise<FlightCountryRow[]> {
    const rows = await this.db.select<FlightCountryRow>(
      `SELECT c.country_code,
              COUNT(*) AS city_count,
              COALESCE(SUM(a.n), 0) AS airport_count
         FROM v2_flight_cities c
         LEFT JOIN (SELECT city_code, COUNT(*) AS n FROM v2_flight_airports GROUP BY city_code) a
           ON a.city_code = c.code
        GROUP BY c.country_code
        ORDER BY c.country_code IS NULL, c.country_code`,
    );
    // COUNT·SUM 은 드라이버가 문자열로 줄 수 있다.
    return rows.map((r) => ({
      country_code: r.country_code,
      city_count: Number(r.city_count),
      airport_count: Number(r.airport_count),
    }));
  }

  /**
   * 그 출발지에서 많이 가는 곳. **도착지를 안 말했을 때** 보여줄 목록이다 (18장 둘러보기).
   *
   * 목적지 후보를 `v2_flight_batch_routes` 에서 가져오는 것은 일부러다. 수집이 도는
   * 노선이 곧 예상가를 보여줄 수 있는 노선이라, 이 표에 없는 곳을 목록에 올리면 눌러도
   * 값이 없는 카드가 나간다. `priority` 는 이미 한국인 출국 수요 순이라 그대로 쓴다.
   */
  async popularDests(p: { originCity: string; limit: number }): Promise<PopularDestRow[]> {
    return this.db.select<PopularDestRow>(
      `SELECT dest_city, priority FROM v2_flight_batch_routes
        WHERE origin_city = ? AND is_active = TRUE
        ORDER BY priority DESC, id LIMIT ?`,
      [p.originCity, p.limit],
    );
  }

  /**
   * 목적지마다 **가장 가까운 달**의 예상가. 목록에 올릴 도시를 한 번에 묻는다.
   *
   * 도시마다 `nearestMonthPrice` 를 부르면 열 번 왕복한다. 한 번에 받아 와 호출하는 쪽이
   * 도시별 첫 줄만 집는다 — 정렬이 `dest_city, depart_month` 라 첫 줄이 곧 가장 가까운
   * 달이다. 값이 없는 도시는 아예 줄이 없다(그 도시는 가격 없이 이름만 보여준다).
   */
  async destMonthPrices(p: {
    originCity: string;
    destCities: string[];
    fromMonth: string;
    maxAgeMs: number;
    now?: Date;
  }): Promise<DestMonthPriceRow[]> {
    if (!p.destCities.length) return [];
    const holes = p.destCities.map(() => '?').join(', ');
    return this.db.select<DestMonthPriceRow>(
      `SELECT dest_city, depart_month, price_per_adult, currency
         FROM v2_flight_month_prices
        WHERE origin_city = ? AND dest_city IN (${holes}) AND depart_month >= ?
          AND currency = 'KRW' AND fetched_at > ?
        ORDER BY dest_city ASC, depart_month ASC, price_per_adult ASC`,
      [p.originCity, ...p.destCities, p.fromMonth, staleBefore(p.maxAgeMs, p.now)],
    );
  }

  /** 수집 배치가 매일 훑을 노선. 끈 노선은 빼고 우선순위가 높은 것부터. */
  async activeRoutes(): Promise<BatchRouteRow[]> {
    return this.db.select<BatchRouteRow>(
      `SELECT origin_city, dest_city, months_ahead, priority FROM v2_flight_batch_routes
        WHERE is_active = TRUE ORDER BY priority DESC, id`,
    );
  }

  /**
   * 받은 월별 가격을 넣는다. **같은 칸이면 덮어쓴다.**
   *
   * `v2_flight_prices` 와 달리 조회 시점이 키에 없다. 이쪽은 이력이 아니라 **상태**라
   * 노선 × 달마다 한 행만 남는다. 그래서 날마다 받아도 표가 커지지 않는다.
   *
   * ⚠️ 더 비싼 값이 와도 덮어쓴다. 최저가가 오른 것도 사실이기 때문이다. 싼 값만 남기면
   *    이미 팔린 가격이 영영 박혀 있게 된다.
   */
  async saveMonthPrices(rows: IncomingMonthPrice[], provider: string, now: Date): Promise<number> {
    if (!rows.length) return 0;
    const fetchedAt = now.toISOString().slice(0, 19).replace('T', ' ');
    await this.db.execute(
      `INSERT INTO v2_flight_month_prices
         (origin_city, dest_city, depart_month, nights, price_per_adult, currency, provider, fetched_at)
       VALUES ? AS new
       ON DUPLICATE KEY UPDATE
         nights = new.nights,
         price_per_adult = new.price_per_adult,
         provider = new.provider,
         fetched_at = new.fetched_at`,
      [
        rows.map((r) => [
          r.originCity, r.destCity, r.departMonth, r.nights,
          r.pricePerAdult, r.currency, provider, fetchedAt,
        ]),
      ],
    );
    // ⚠️ affectedRows 를 세지 않는다. 업서트에서 그 값은 **새로 넣으면 1, 덮어쓰면 2** 라
    //    보낸 건수와 다르다. 보내는 쪽에 "몇 건 받았나" 를 답해야 하므로 받은 수를 돌려준다.
    return rows.length;
  }

  /** 노선별 수집 결과를 찍는다. 없는 노선은 조용히 넘어간다. */
  async markRun(originCity: string, destCity: string, status: string, now: Date): Promise<void> {
    await this.db.execute(
      `UPDATE v2_flight_batch_routes SET last_run_at = ?, last_status = ?
        WHERE origin_city = ? AND dest_city = ?`,
      [now.toISOString().slice(0, 19).replace('T', ' '), status, originCity, destCity],
    );
  }

  async insertSearch(s: {
    userId: string | null;
    userQuery: string;
    originCity: string;
    destCity: string;
    originAirport: string | null;
    destAirport: string | null;
    /** 날짜를 말하지 않았으면 null 이다 (0017 에서 칸을 비울 수 있게 했다). */
    departDate: string | null;
    returnDate: string | null;
    adults: number;
    children: number;
    infants: number;
    /** 날짜별 표(`v2_flight_prices`)를 보여줬을 때만. 지금은 늘 null 이다. */
    priceId: number | null;
    /** 월별 표(`v2_flight_month_prices`)의 행. 평소 보여주는 쪽이다. */
    monthPriceId: number | null;
    shownPrice: number | null;
    shownCurrency: string | null;
  }): Promise<number> {
    const result = await this.db.execute(
      `INSERT INTO v2_flight_searches
         (user_id, user_query, origin_city, dest_city, origin_airport, dest_airport, depart_date, return_date,
          adults, children, infants, price_id, month_price_id, shown_price, shown_currency)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.userId, s.userQuery, s.originCity, s.destCity, s.originAirport, s.destAirport, s.departDate,
        s.returnDate, s.adults, s.children, s.infants, s.priceId, s.monthPriceId, s.shownPrice, s.shownCurrency,
      ],
    );
    return Number(result.insertId);
  }
}

/**
 * 이 시각보다 오래 전에 받은 값은 안 쓴다. MySQL 에 넘길 `YYYY-MM-DD HH:MM:SS` 다.
 *
 * 비교를 SQL 에서 `DATE_SUB(UTC_TIMESTAMP(), ...)` 로 하지 않고 여기서 만드는 것은
 * 테스트가 `now` 를 넣어 흔들 수 있게 하려는 것이다.
 */
function staleBefore(maxAgeMs: number, now: Date = new Date()): string {
  return new Date(now.getTime() - maxAgeMs).toISOString().slice(0, 19).replace('T', ' ');
}
