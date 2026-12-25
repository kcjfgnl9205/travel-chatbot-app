import { Injectable } from '@nestjs/common';

import { LINK_MERCHANTS } from '../../flight/link-offers';
import { datedSearchUrl } from '../../flight/search-url';
import { FlightArea, ParsedQuery } from '../ai/query.types';
import { DatedPriceRow, DestMonthPriceRow, MonthPriceRow, V2FlightsRepository } from '../db/flights.repository';
import { addDays, monthOf, resolveDate, resolveMonth } from './dates';
import { AirportRow, FlightCityRow, Meta, RegionRow, nearest, norm, resolveRegion } from './meta.service';
import { LinkSpec } from './link-spec';

/**
 * 받은 지 이만큼 지난 월별 가격은 쓰지 않는다.
 *
 * 수집이 12 일에 한 바퀴라 멀쩡히 돌아도 가장 묵은 달은 11 일 전 값이다. 45 일이면 세
 * 바퀴를 거른 것이라, 그쯤이면 값이 묵은 게 아니라 배치가 멈춘 것으로 본다.
 */
export const MONTH_PRICE_MAX_AGE_MS = 45 * 24 * 3600 * 1000;

/**
 * 받은 지 이만큼 지난 날짜별 가격은 쓰지 않는다.
 *
 * 날짜가 정해진 가격은 그 달 최저가보다 빨리 바뀐다 — 그 자리가 팔리면 끝이다. 월별처럼
 * 45 일을 두면 이미 없는 값을 "이 날짜 가격" 이라고 보여주게 된다. 지나면 월별로 넘어간다.
 */
export const DATED_PRICE_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

/**
 * 카드에 나갈 예상가.
 *
 * `basis` 가 `date` 면 그 일정(가는 날·오는 날)의 가격이고, `month` 면 그 달 왕복 최저가다.
 * `month` 는 어느 쪽이든 채운다 — 날짜별이면 가는 날의 달이다.
 */
export interface ShownPrice {
  basis: 'date' | 'month';
  perAdult: number;
  currency: string;
  month: string;
}

/**
 * 도착지를 안 말했을 때 목록에 올릴 목적지 수.
 *
 * 카카오 listCard 가 다섯 줄이라(`MAX_LIST_ITEMS`) 두 장이면 열 줄이고, 말풍선은 세 개까지라
 * (`MAX_OUTPUTS`) 카드 두 장에 멘션 한 장이 딱 맞는다. 늘리면 멘션 버튼이 조용히 잘린다.
 */
export const BROWSE_DESTS = 10;
/** 그 출발지 노선이 없을 때 권하는 도시 수. textCard 버튼이 세 개까지다. */
export const SUGGESTED_DESTS = 3;

/**
 * "가장 싼 곳" 에 올릴 노선 수. 카드 버튼이 세 개까지라(`MAX_TEXT_CARD_BUTTONS`) 세 곳이다.
 * 버튼을 누르면 그 노선을 그 달로 다시 물어 온다.
 */
export const CHEAPEST_PICKS = 3;

export const MERCHANT_LABEL: Record<string, string> = {
  trip: '트립닷컴',
  skyscanner: '스카이스캐너',
  myrealtrip: '마이리얼트립',
};

export interface FlightEnd {
  city: FlightCityRow;
  /** 사용자가 공항을 말했을 때만. "서울" 이면 null (12장 컬럼 규칙). */
  airport: AirportRow | null;
  /** 링크에 넣을 공항 코드 (말한 공항 → 대표 공항 → 코드순 첫 공항). */
  searchAirport: string | null;
  label: string;
}

/** 둘러보기 목록의 한 줄. 눌리면 그 도시로 다시 물어 온다. */
export interface BrowseDest {
  city: FlightCityRow;
  label: string;
  /** 가장 가까운 달의 예상가. 없으면 이름만 보여준다. */
  price: { perAdult: number; currency: string; month: string } | null;
}

/** "가장 싼 곳" 의 한 노선. 가격이 없으면(아직 안 모은 노선) 이름만 보여준다. */
export interface CheapestPick {
  city: FlightCityRow;
  label: string;
  price: { perAdult: number; currency: string; month: string } | null;
}

/** 도착지로 말한 나라. `name` 은 사용자가 말한 이름이 아니라 지역 표의 표준 이름이다. */
export interface FlightCountry {
  code: string;
  name: string;
}

export type FlightPlan =
  | { kind: 'unknown-place'; which: 'origin' | 'destination'; name: string }
  | { kind: 'bad-date' }
  /**
   * "1월 비행기 가장 싼 곳" · "일본 항공권" — 그 달(안 말했으면 가까운 달들) 최저가 노선을
   * 싼 순서로 고른다. `country` 가 있으면 그 나라 도시만.
   */
  | {
      kind: 'cheapest';
      origin: FlightEnd;
      /** 말한 달 (`YYYY-MM`). 안 말했으면 null 이고 노선마다 가장 싼 달을 쓴다. */
      month: string | null;
      country: FlightCountry | null;
      /** "해외" · "국내" 를 말했다. 나라를 말했으면 나라가 먼저라 null. */
      area: FlightArea | null;
      picks: CheapestPick[];
      /** 가격 있는 노선이 하나도 없어 우선순위 순으로 채웠다. */
      unpriced: boolean;
    }
  /**
   * 도착지를 안 말했다. 어디로 갈 수 있는지 보여주고 고르게 한다 (18장 둘러보기).
   * `suggested` 면 그 출발지 노선이 하나도 없어 **다른 출발지에서 많이 찾는 도시**를 골랐다.
   */
  | { kind: 'browse'; origin: FlightEnd; dests: BrowseDest[]; suggested: boolean }
  | {
      kind: 'ok';
      /** `v2_flight_searches` 행. 기록하지 않았으면(관리 화면 발화 테스트) null. */
      searchId: number | null;
      origin: FlightEnd;
      dest: FlightEnd;
      /**
       * 나라("칠레")를 말했는데 그 나라 노선을 하나도 안 모아 **대표 도시로 대신** 링크를
       * 만들었다. 아니면 null. `dest.label` 은 이때 나라 이름이다.
       */
      country: FlightCountry | null;
      /** 사용자가 날짜를 말했을 때만. 안 말했으면 null 이고 카드도 날짜를 찍지 않는다. */
      departDate: string | null;
      /** 날짜 없이 **달만** 말했을 때 (`YYYY-MM`). 예상가는 그 달 값만 쓴다. */
      departMonth: string | null;
      returnDate: string | null;
      /**
       * ⚠️ `returnDate` 가 없다고 편도가 아니다. 날짜를 말하지 않은 왕복도 `returnDate` 가
       *    null 이다. 둘을 가르려면 이 칸을 봐야 한다.
       */
      oneWay: boolean;
      adults: number;
      children: number;
      infants: number;
      /** 날짜별(`basis: 'date'`)이 있으면 그것, 없으면 그 달 최저가. 카드가 기준을 같이 찍는다. */
      price: ShownPrice | null;
      /** 예상가를 숨긴 이유. 조건이 붙었으면 예상가가 맞지 않는다 (12장 화면 표시). */
      priceHidden: string[];
      links: LinkSpec[];
    };

export interface FlightContext {
  meta: Meta;
  today: string;
  userId: string | null;
  utterance: string;
  now?: Date;
  /** false 면 `v2_flight_searches` 에 남기지 않는다 (관리 화면 발화 테스트). 기본 true. */
  record?: boolean;
}

/**
 * 항공권 (12장). 예상가와 검색 링크만 준다 — 가격은 DB 에 있는 값만 쓰고, LLM·웹 검색으로
 * 찾지 않는다. 예상가는 수집 배치가 보낸 날짜별·월별 값이다.
 */
@Injectable()
export class V2FlightService {
  constructor(private readonly repo: V2FlightsRepository) {}

  async plan(parsed: ParsedQuery, ctx: FlightContext): Promise<FlightPlan> {
    const f = parsed.flight!;
    // ⚠️ **출발지를 안 말하면 서울에서 떠나는 것으로 본다.** 여기서 공항까지 정하지 않는
    //    것은 일부러다 — 국내선이면 아래 `domesticAirports` 가 김포로 바꾸고, 해외면
    //    서울의 대표 공항(인천)이 그대로 간다. 공항을 여기서 박으면 그 갈림이 사라진다.
    const from = f.origin ? resolveEnd(f.origin, ctx.meta) : seoul(ctx.meta);
    if (!from) return { kind: 'unknown-place', which: 'origin', name: f.origin ?? '서울' };

    // 날짜를 **말했는지**와 그 날짜가 **쓸 만한지**는 다른 문제다. 안 말한 것은 되물을 일이
    // 아니다 — 가장 가까운 달로 답한다. 말했는데 지났거나 없는 날짜면 그때 되묻는다.
    const saidDate = f.departMonth != null && f.departDay != null;
    const departDate = resolveDate(
      { year: f.departYear, month: f.departMonth, day: f.departDay },
      ctx.today,
    );
    if (saidDate && (!departDate || departDate < ctx.today)) return { kind: 'bad-date' };
    // "1월" 처럼 달만 말했으면 그 달. 예상가가 달 단위라 날짜 없이도 그 달 값을 줄 수 있다.
    const departMonth = !saidDate && f.departMonth != null
      ? resolveMonth({ year: f.departYear, month: f.departMonth }, ctx.today)
      : null;
    if (departMonth && departMonth < monthOf(ctx.today)) return { kind: 'bad-date' };
    const wantMonth = departDate ? monthOf(departDate) : departMonth;

    // 도착지가 나라면("일본") 그 나라 도시 중 싼 곳을 고른다. 나라는 항공 도시 하나로
    // 풀리지 않는다 — 도쿄·오사카·후쿠오카 중 어디인지 우리가 정할 수 없다.
    // ⚠️ `parsed.country` 는 보지 않는다. 분석기가 국내 질문마다 "대한민국" 을 채우곤 해서,
    //    그걸 믿으면 "항공권 알려줘" 가 국내선 최저가 목록이 된다. 나라는 도착지로만 받는다.
    const country = countryOf(f.destination, ctx.meta);
    let to: FlightEnd | null;
    if (country) {
      const picked = await this.cheapest(from, wantMonth, country, null, ctx);
      if (picked.kind !== 'cheapest' || picked.picks.length) return picked;
      // ⚠️ 그 출발지에서 그 나라로 가는 노선을 하나도 안 모았다("칠레 항공권"). 고를 게
      //    없다고 끝내지 않고 그 나라 대표 도시로 판매처 링크를 준다 — 가격은 못 찾았다고
      //    밝힌다. 카드에는 도시가 아니라 사용자가 말한 나라 이름을 찍는다.
      to = await this.countryEnd(from, country, ctx);
      if (!to) return picked;
    } else if (!f.destination) {
      // "가장 싼 곳" 이면 값싼 순서로, 아니면 많이 가는 순서로 보여준다. 되물으면 사람이
      // 목적지를 떠올려야 하지만, 목록을 주면 누르기만 하면 된다.
      // "해외 항공권" 처럼 범위를 말했으면 나라를 말했을 때처럼 싼 곳을 고른다.
      return f.cheapest || f.area
        ? this.cheapest(from, wantMonth, null, f.area, ctx)
        : this.browse(from, ctx);
    } else {
      to = resolveEnd(f.destination, ctx.meta);
      if (!to) return { kind: 'unknown-place', which: 'destination', name: f.destination };
    }
    const [origin, dest] = domesticAirports(from, to, ctx.meta);

    const returnDate = departDate && !f.oneWay ? addDays(departDate, parsed.nights ?? 0) : null;

    // ⚠️ **편도에는 예상가를 붙이지 않는다.** 모으는 건 왕복 가격뿐이라, 그 값을 편도에
    //    보여주면 두 배 가까이 틀린 숫자를 주게 된다.
    const priceHidden = [...f.extraConditions];
    const found = f.oneWay
      ? undefined
      : await this.findPrice(origin.city.code, dest.city.code, departDate, returnDate, wantMonth, ctx.today, ctx.now);
    const price: ShownPrice | null =
      found && !priceHidden.length
        ? {
            basis: found.basis,
            perAdult: Number(found.row.price_per_adult),
            currency: found.row.currency,
            month: found.basis === 'date' ? monthOf(found.row.depart_date) : found.row.depart_month,
          }
        : null;

    const searchId = ctx.record === false ? null : await this.repo.insertSearch({
      userId: ctx.userId,
      userQuery: ctx.utterance,
      originCity: origin.city.code,
      destCity: dest.city.code,
      originAirport: origin.airport?.code ?? null,
      destAirport: dest.airport?.code ?? null,
      departDate,
      returnDate,
      adults: f.adults,
      children: f.children,
      infants: f.infants,
      priceId: price && found!.basis === 'date' ? Number(found!.row.id) : null,
      monthPriceId: price && found!.basis === 'month' ? Number(found!.row.id) : null,
      shownPrice: price?.perAdult ?? null,
      shownCurrency: price?.currency ?? null,
    });

    const links: LinkSpec[] = [];
    for (const merchant of LINK_MERCHANTS) {
      const url = datedSearchUrl(
        {
          originCode: origin.searchAirport ?? '',
          destCode: dest.searchAirport ?? '',
          tripType: f.oneWay ? 'oneway' : 'round',
          merchant,
          originName: origin.label,
          destName: dest.label,
        },
        ctx.now,
        { departDate, returnDate, nights: parsed.nights, adults: f.adults, used: [] },
      );
      if (!url) continue;
      links.push({
        kind: 'FLIGHT',
        placeId: null,
        flightSearchId: searchId,
        merchant,
        sourceUrl: url,
        identityUrl: null,
        label: `${MERCHANT_LABEL[merchant] ?? merchant}에서 보기`,
      });
    }

    return {
      kind: 'ok',
      searchId,
      origin,
      dest,
      country,
      departDate,
      departMonth,
      returnDate,
      oneWay: f.oneWay,
      adults: f.adults,
      children: f.children,
      infants: f.infants,
      price,
      priceHidden,
      links,
    };
  }

  /**
   * 보여줄 예상가를 고른다. **날짜별이 먼저, 없으면 월별.**
   *
   * 날짜별은 가는 날·오는 날을 둘 다 말했을 때만 본다(박수를 말해야 오는 날이 정해진다).
   * 그 일정이 정확히 있어야 쓰고, 하루라도 다르면 월별로 넘어간다.
   */
  private async findPrice(
    originCity: string,
    destCity: string,
    departDate: string | null,
    returnDate: string | null,
    month: string | null,
    today: string,
    now?: Date,
  ): Promise<
    { basis: 'date'; row: DatedPriceRow } | { basis: 'month'; row: MonthPriceRow } | undefined
  > {
    if (departDate && returnDate) {
      const row = await this.repo.datedPrice({
        originCity, destCity, departDate, returnDate, maxAgeMs: DATED_PRICE_MAX_AGE_MS, now,
      });
      if (row) return { basis: 'date', row };
    }
    const row = await this.monthPrice(originCity, destCity, month, today, now);
    return row ? { basis: 'month', row } : undefined;
  }

  /**
   * 어느 달 값을 쓸지 고른다.
   *
   * 날짜나 달을 말했으면 **그 달만** 본다. 1 월을 물었는데 2 월 가격을 보여주면 숫자는 맞지만
   * 그 사람이 살 수 없는 값이다. 없으면 예상가 없이 링크만 나간다.
   *
   * 안 말했으면 이번 달부터 세어 **처음 있는 달**을 쓴다. 이번 달은 남은 날이 적어 비어
   * 있기도 하고, 12 일에 한 바퀴 도는 수집이라 아직 안 받은 달도 있다.
   */
  private monthPrice(
    originCity: string,
    destCity: string,
    month: string | null,
    today: string,
    now?: Date,
  ) {
    const common = { originCity, destCity, maxAgeMs: MONTH_PRICE_MAX_AGE_MS, now };
    return month
      ? this.repo.monthPrice({ ...common, month })
      : this.repo.nearestMonthPrice({ ...common, fromMonth: monthOf(today) });
  }

  /**
   * 도착지를 안 말했을 때 보여줄 목록 (18장 둘러보기).
   *
   * 목적지는 수집이 도는 노선에서만 고른다 — 그래야 눌렀을 때 예상가가 나온다. 가격은
   * 도시마다 따로 묻지 않고 한 번에 받아 **도시별 첫 줄**만 집는다 (가장 가까운 달).
   *
   * ⚠️ **가격이 없는 도시도 목록에 남긴다.** 수집이 아직 안 돈 노선을 목록에서 빼면,
   *    사람 눈에는 그 도시행 항공권이 아예 없는 것처럼 보인다. 값 없이 이름만 보여주고
   *    누르면 링크는 정상으로 나가는 쪽이 맞다.
   */
  private async browse(origin: FlightEnd, ctx: FlightContext): Promise<FlightPlan> {
    let rows = await this.repo.popularDests({
      originCity: origin.city.code,
      limit: BROWSE_DESTS,
    });
    // ⚠️ 그 출발지 노선이 하나도 없으면("원주에서 출발하는 항공권") "모으지 못했어요" 로
    //    끝내지 않고 다른 출발지에서 많이 찾는 도시 셋을 권한다. 누르면 그 노선을 물어
    //    판매처 링크가 나온다. 노선 표가 통째로 비었을 때만 빈 목록이다.
    const suggested = !rows.length;
    if (suggested) {
      rows = await this.repo.popularDestsAnywhere({ excludeCity: origin.city.code, limit: SUGGESTED_DESTS });
    }
    const codes = rows.map((r) => r.dest_city);
    const prices = await this.repo.destMonthPrices({
      originCity: origin.city.code,
      destCities: codes,
      fromMonth: monthOf(ctx.today),
      maxAgeMs: MONTH_PRICE_MAX_AGE_MS,
      now: ctx.now,
    });
    const nearest = new Map<string, DestMonthPriceRow>();
    for (const row of prices) if (!nearest.has(row.dest_city)) nearest.set(row.dest_city, row);

    const dests = codes.flatMap<BrowseDest>((code) => {
      const city = ctx.meta.flightCities.find((c) => c.code === code);
      if (!city) return [];
      const row = nearest.get(code);
      return [
        {
          city,
          label: city.name,
          price: row
            ? {
                perAdult: Number(row.price_per_adult),
                currency: row.currency,
                month: row.depart_month,
              }
            : null,
        },
      ];
    });
    return { kind: 'browse', origin, dests, suggested };
  }

  /**
   * 노선을 안 모은 나라의 대표 도시. 다른 출발지에서 많이 모으는 도시가 먼저, 아무 데서도
   * 안 모으면 코드순 첫 도시다. 라벨은 나라 이름이다 — 사용자는 도시를 말하지 않았다.
   */
  private async countryEnd(origin: FlightEnd, country: FlightCountry, ctx: FlightContext): Promise<FlightEnd | null> {
    const cities = ctx.meta.flightCities.filter((c) => c.country_code === country.code && c.code !== origin.city.code);
    if (!cities.length) return null;
    const [popular] = await this.repo.popularDestsAnywhere({
      excludeCity: origin.city.code,
      limit: 1,
      destCities: cities.map((c) => c.code),
    });
    const city = cities.find((c) => c.code === popular?.dest_city) ?? cities[0];
    return { city, airport: null, searchAirport: defaultAirport(city, ctx.meta), label: country.name };
  }

  /**
   * "가장 싼 곳" — 그 출발지에서 싼 노선 `CHEAPEST_PICKS` 개 (DESIGN.md 12장 "최저가 노선").
   *
   * 달을 말했으면 그 달 값끼리, 안 말했으면 노선마다 가장 싼 달끼리 견준다. 나라를 말했으면
   * 그 나라 도시만 본다.
   *
   * ⚠️ **가격이 하나도 없으면 우선순위 순으로 채운다.** "모으지 못했어요" 로 끝내면 누를
   *    것이 없어 대화가 끊긴다. 그 나라에 노선이 없을 때만 빈 목록이고, 그때는 `plan` 이
   *    그 나라 대표 도시로 판매처 링크를 준다 (`countryEnd`).
   * ⚠️ 범위를 안 말하면 국내선도 같이 견준다. 서울에서 제주가 가장 싸면 그게 답이다.
   *    "해외" 면 **출발지와 다른 나라**, "국내" 면 같은 나라 도시만 본다 — 도쿄에서 "해외" 는
   *    일본 밖이다. 나라를 모르는 도시는 어느 쪽에도 넣지 않는다.
   */
  private async cheapest(
    origin: FlightEnd,
    month: string | null,
    country: FlightCountry | null,
    area: FlightArea | null,
    ctx: FlightContext,
  ): Promise<FlightPlan> {
    const home = origin.city.country_code;
    const inScope = (c: FlightCityRow): boolean => {
      if (c.code === origin.city.code) return false;
      if (country) return c.country_code === country.code;
      if (!c.country_code || !home) return false;
      return area === 'DOMESTIC' ? c.country_code === home : c.country_code !== home;
    };
    const destCities = country || area
      ? ctx.meta.flightCities.filter(inScope).map((c) => c.code)
      : null;
    const rows = await this.repo.cheapestDests({
      originCity: origin.city.code,
      month,
      fromMonth: monthOf(ctx.today),
      destCities,
      limit: CHEAPEST_PICKS,
      maxAgeMs: MONTH_PRICE_MAX_AGE_MS,
      now: ctx.now,
    });
    const cityOf = (code: string) => ctx.meta.flightCities.find((c) => c.code === code);
    let picks: CheapestPick[] = rows.flatMap((r) => {
      const city = cityOf(r.dest_city);
      return city
        ? [{ city, label: city.name, price: { perAdult: Number(r.price_per_adult), currency: r.currency, month: r.depart_month } }]
        : [];
    });
    const unpriced = !picks.length;
    if (unpriced) {
      const popular = await this.repo.popularDests({
        originCity: origin.city.code,
        limit: CHEAPEST_PICKS,
        ...(destCities ? { destCities } : {}),
      });
      picks = popular.flatMap((r) => {
        const city = cityOf(r.dest_city);
        return city ? [{ city, label: city.name, price: null }] : [];
      });
    }
    return { kind: 'cheapest', origin, month, country, area, picks, unpriced };
  }
}

/**
 * 이름 → 나라. **지역 표의 나라(COUNTRY) 이름·별칭과 정확히 같을 때만.**
 *
 * ⚠️ 오타 교정은 하지 않는다. 도시 이름이 나라로 잘못 풀리면 "오사카" 가 일본 전체 목록이 된다.
 * ⚠️ 싱가포르·홍콩처럼 **나라에 항공 도시가 바로 붙어 있으면 나라가 아니다** — 그 도시 하나로
 *    가면 된다. 항공 도시가 하나도 없는 나라도 고를 게 없으니 null 이다.
 */
export function countryOf(name: string | null | undefined, meta: Meta): FlightCountry | null {
  if (!name?.trim()) return null;
  const wanted = norm(name);
  const region = meta.regions.find(
    (r) => r.level === 'COUNTRY' && [r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])].map(norm).includes(wanted),
  );
  if (!region) return null;
  if (meta.flightCities.some((c) => c.region_id === region.id)) return null;
  if (!meta.flightCities.some((c) => c.country_code === region.country_code)) return null;
  return { code: region.country_code, name: region.name };
}

/**
 * 출발지를 안 말했을 때 쓰는 서울.
 *
 * 공항은 대표 공항(인천)으로 두되, `airport` 는 비워 둔다. 그 칸은 "사용자가 공항을 콕
 * 집어 말했다" 는 뜻이라(12장 컬럼 규칙), 말하지 않은 것을 말한 것으로 적으면 안 된다.
 * 국내선이면 `domesticAirports` 가 이 비어 있음을 보고 김포로 바꾼다.
 */
function seoul(meta: Meta): FlightEnd | null {
  const city = meta.flightCities.find((c) => c.code === SEOUL);
  if (!city) return null;
  return { city, airport: null, searchAirport: defaultAirport(city, meta), label: city.name };
}

/**
 * 이름 → 출발·도착 도시. 공항 이름("인천", "간사이")을 먼저 보고, 다음이 도시 이름,
 * 다음이 v2 지역(강릉 → 지역에 연결된 항공 도시, 없으면 상위 지역의 것),
 * **마지막이 오타 교정**이다.
 *
 * ⚠️ 오타 교정을 맨 뒤에 둔다. 앞의 세 단계는 전부 "맞다고 등록된 이름" 이고
 *    교정은 짐작이다. 짐작이 등록된 이름을 이기면 안 된다.
 * ⚠️ **교정 후보에서 코드(IATA 3자)는 뺀다.** SEL·SEA, PUS·BUS 처럼 한 글자 차이가
 *    수두룩해서, 코드를 넣으면 거의 아무 말이나 어딘가에 걸린다.
 */
export function resolveEnd(name: string, meta: Meta): FlightEnd | null {
  const wanted = norm(name);
  const names = (row: { code: string; name: string; aliases: string[] | null }) =>
    [row.code, ...spoken(row)].map(norm);
  const endOfAirport = (airport: AirportRow): FlightEnd | null => {
    const city = meta.flightCities.find((c) => c.code === airport.city_code);
    return city ? { city, airport, searchAirport: airport.code, label: airport.name } : null;
  };
  const endOfCity = (city: FlightCityRow): FlightEnd => ({
    city,
    airport: null,
    searchAirport: defaultAirport(city, meta),
    label: city.name,
  });

  const airport = meta.airports.find((a) => names(a).includes(wanted));
  if (airport) {
    const end = endOfAirport(airport);
    if (end) return end;
  }
  const city = meta.flightCities.find((c) => names(c).includes(wanted));
  if (city) return endOfCity(city);

  const region = resolveRegion(name, meta.regions);
  const viaRegion = region ? cityOfRegion(region, meta) : undefined;
  if (viaRegion) return endOfCity(viaRegion);

  const typoAirport = nearest(wanted, meta.airports, spokenNames);
  if (typoAirport) {
    const end = endOfAirport(typoAirport);
    if (end) return end;
  }
  const typoCity = nearest(wanted, meta.flightCities, spokenNames);
  return typoCity ? endOfCity(typoCity) : null;
}

/** 사람이 입으로 말하는 이름들. 코드는 빼고 이름과 별칭만. */
const spoken = (row: { name: string; aliases: string[] | null }): string[] =>
  [row.name, ...(Array.isArray(row.aliases) ? row.aliases : [])];
const spokenNames = (row: { name: string; aliases: string[] | null }): string[] => spoken(row).map(norm);

function cityOfRegion(region: RegionRow, meta: Meta): FlightCityRow | undefined {
  const byId = new Map(meta.regions.map((r) => [r.id, r]));
  for (let r: RegionRow | undefined = region; r; r = r.parent_id ? byId.get(r.parent_id) : undefined) {
    const found = meta.flightCities.find((c) => c.region_id === r.id);
    if (found) return found;
  }
  return undefined;
}

/** 김포공항. 국내선은 여기가 서울이다. */
const GIMPO = 'GMP';
/** 서울. 공항이 둘로 갈리는 유일한 도시다. */
const SEOUL = 'SEL';

/**
 * **국내선이면 서울 쪽 끝을 김포로 바꾼다.** (v1 [airports.ts](../../flight/airports.ts) 에서 옮겼다)
 *
 * 서울의 대표 공항은 인천이다. 국제선 관문이니 맞는 값인데, **국내선은 거의 전부
 * 김포에서 뜬다.** v1 에서 이걸 안 하는 동안 "제주 항공권" 이 ICN → CJU 로 나갔고,
 * 편수가 몇 배인 김포 노선을 통째로 못 보여줬다.
 *
 * 바꾸는 건 **링크에 넣을 공항 코드뿐**이다. 도시는 서울 그대로고, 카드 제목과
 * `v2_flight_searches.origin_airport`(사용자가 공항을 말했을 때만 채우는 칸)도 건드리지
 * 않는다. 가격 조회도 `airport` 를 보므로 영향이 없다.
 *
 * ⚠️ **"인천" 이라고 콕 집어 말한 사람은 건드리지 않는다.** 그건 도시가 아니라 공항을
 *    고른 발화다 — 시드에서 인천을 ICN 공항의 이름으로 둔 이유가 그것이다.
 * ⚠️ **모르면 해외로 친다.** `country_code` 가 비면 KR 이 아니다. 국내인 줄 몰라
 *    인천으로 나가면 "노선이 적다" 지만, 해외인데 김포로 나가면 도쿄·오사카 말고는
 *    아예 노선이 없는 공항으로 검색이 나간다.
 */
export function domesticAirports(origin: FlightEnd, dest: FlightEnd, meta: Meta): [FlightEnd, FlightEnd] {
  if (origin.city.country_code !== 'KR' || dest.city.country_code !== 'KR') return [origin, dest];
  return [gimpo(origin, meta), gimpo(dest, meta)];
}

function gimpo(end: FlightEnd, meta: Meta): FlightEnd {
  if (end.airport || end.city.code !== SEOUL) return end;
  const has = meta.airports.some((a) => a.code === GIMPO && a.city_code === end.city.code);
  return has ? { ...end, searchAirport: GIMPO } : end;
}

/**
 * 대표 공항: provider_codes.defaultAirport → 도시 코드와 같은 공항 → 코드순 첫 공항
 * → **도시 코드 그대로.**
 *
 * ⚠️ 마지막 단계는 관리 화면에서 도시만 넣고 공항을 빠뜨렸을 때다. null 을 주면 판매처
 *    셋이 한꺼번에 빠져(셋이 같은 코드를 쓴다) 값만 있고 예약할 길이 없는 카드가 된다.
 *    도시 코드는 IATA 도시 코드라 공항 하나짜리 도시(다낭 DAD)는 공항 코드와 같고,
 *    트립닷컴은 원래 도시 코드로 검색한다.
 */
export function defaultAirport(city: FlightCityRow, meta: Meta): string | null {
  const preset = city.provider_codes?.defaultAirport;
  if (typeof preset === 'string' && /^[A-Za-z]{3}$/.test(preset)) return preset.toUpperCase();
  const own = meta.airports.filter((a) => a.city_code === city.code);
  const airport = (own.find((a) => a.code === city.code) ?? own[0])?.code;
  if (airport) return airport;
  return /^[A-Za-z]{3}$/.test(city.code) ? city.code.toUpperCase() : null;
}
