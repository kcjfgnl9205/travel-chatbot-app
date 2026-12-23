import { Injectable } from '@nestjs/common';

import { LINK_MERCHANTS } from '../../flight/link-offers';
import { datedSearchUrl } from '../../flight/search-url';
import { ParsedQuery } from '../ai/query.types';
import { V2FlightsRepository } from '../db/flights.repository';
import { addDays, resolveDate } from './dates';
import { AirportRow, FlightCityRow, Meta, RegionRow, norm, resolveRegion } from './meta.service';
import { LinkSpec } from './link-spec';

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

export type FlightPlan =
  | { kind: 'unknown-place'; which: 'origin' | 'destination'; name: string }
  | { kind: 'bad-date' }
  | {
      kind: 'ok';
      /** `v2_flight_searches` 행. 기록하지 않았으면(관리 화면 발화 테스트) null. */
      searchId: number | null;
      origin: FlightEnd;
      dest: FlightEnd;
      departDate: string;
      returnDate: string | null;
      adults: number;
      children: number;
      infants: number;
      price: { perAdult: number; currency: string; fetchedAt: string } | null;
      /** 예상가를 숨긴 이유. 조건이 붙었으면 예상가가 맞지 않는다 (12장 화면 표시). */
      priceHidden: string[];
      links: LinkSpec[];
    };

/**
 * 항공권 (12장). 예상가와 검색 링크만 준다 — 가격은 DB 에 있는 값만 쓰고, LLM·웹 검색으로
 * 찾지 않는다. 가격 API·배치는 아직 없어서 지금은 대부분 링크만 나간다.
 */
@Injectable()
export class V2FlightService {
  constructor(private readonly repo: V2FlightsRepository) {}

  async plan(
    parsed: ParsedQuery,
    ctx: {
      meta: Meta;
      today: string;
      userId: string | null;
      utterance: string;
      now?: Date;
      /** false 면 `v2_flight_searches` 에 남기지 않는다 (관리 화면 발화 테스트). 기본 true. */
      record?: boolean;
    },
  ): Promise<FlightPlan> {
    const f = parsed.flight!;
    const origin = resolveEnd(f.origin!, ctx.meta);
    if (!origin) return { kind: 'unknown-place', which: 'origin', name: f.origin! };
    const dest = resolveEnd(f.destination!, ctx.meta);
    if (!dest) return { kind: 'unknown-place', which: 'destination', name: f.destination! };

    const departDate = resolveDate(
      { year: f.departYear, month: f.departMonth, day: f.departDay },
      ctx.today,
    );
    if (!departDate || departDate < ctx.today) return { kind: 'bad-date' };
    const returnDate = f.oneWay ? null : addDays(departDate, parsed.nights ?? 0);

    const priceHidden = [...f.extraConditions];
    const priceRow = await this.repo.validPrice({
      originCity: origin.city.code,
      destCity: dest.city.code,
      departDate,
      returnDate,
      originAirport: origin.airport?.code ?? null,
      destAirport: dest.airport?.code ?? null,
    });
    const price =
      priceRow && !priceHidden.length
        ? { perAdult: Number(priceRow.price_per_adult), currency: priceRow.currency, fetchedAt: priceRow.fetched_at }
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
      priceId: price ? Number(priceRow!.id) : null,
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
      departDate,
      returnDate,
      adults: f.adults,
      children: f.children,
      infants: f.infants,
      price,
      priceHidden,
      links,
    };
  }
}

/**
 * 이름 → 출발·도착 도시. 공항 이름("인천", "간사이")을 먼저 보고, 다음이 도시 이름,
 * 마지막이 v2 지역(강릉 → 지역에 연결된 항공 도시, 없으면 상위 지역의 것).
 */
export function resolveEnd(name: string, meta: Meta): FlightEnd | null {
  const wanted = norm(name);
  const names = (row: { code: string; name: string; aliases: string[] | null }) =>
    [row.code, row.name, ...(Array.isArray(row.aliases) ? row.aliases : [])].map(norm);

  const airport = meta.airports.find((a) => names(a).includes(wanted));
  if (airport) {
    const city = meta.flightCities.find((c) => c.code === airport.city_code);
    if (city) return { city, airport, searchAirport: airport.code, label: airport.name };
  }
  let city = meta.flightCities.find((c) => names(c).includes(wanted));
  if (!city) {
    const region = resolveRegion(name, meta.regions);
    if (region) city = cityOfRegion(region, meta);
  }
  if (!city) return null;
  return { city, airport: null, searchAirport: defaultAirport(city, meta), label: city.name };
}

function cityOfRegion(region: RegionRow, meta: Meta): FlightCityRow | undefined {
  const byId = new Map(meta.regions.map((r) => [r.id, r]));
  for (let r: RegionRow | undefined = region; r; r = r.parent_id ? byId.get(r.parent_id) : undefined) {
    const found = meta.flightCities.find((c) => c.region_id === r.id);
    if (found) return found;
  }
  return undefined;
}

/** 대표 공항: provider_codes.defaultAirport → 도시 코드와 같은 공항 → 코드순 첫 공항. */
export function defaultAirport(city: FlightCityRow, meta: Meta): string | null {
  const preset = city.provider_codes?.defaultAirport;
  if (typeof preset === 'string' && /^[A-Za-z]{3}$/.test(preset)) return preset.toUpperCase();
  const own = meta.airports.filter((a) => a.city_code === city.code);
  return (own.find((a) => a.code === city.code) ?? own[0])?.code ?? null;
}
