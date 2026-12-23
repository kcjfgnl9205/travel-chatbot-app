import { Injectable, Logger } from '@nestjs/common';

import { mapsUrl } from '../../../common/maps-url';
import { HotelStay, ResolvedStay, resolveStay, withStay, withoutStay } from '../../hotel/search-url';
import { ParsedQuery } from '../ai/query.types';
import { V2EmbeddingService, dot, toVector } from '../ai/embedding.service';
import { CandidateRow, PlaceLinkRow, V2PlacesRepository } from '../db/places.repository';
import { resolveDate } from './dates';
import { LinkSpec } from './link-spec';
import { Meta, RegionRow, resolveRegion, subtreeIds } from './meta.service';
import { Scored, boundingBox, rank, wantedTags } from './scoring';

/** 한 번에 보여주는 장소 수. 카카오 listCard 는 5줄까지다. */
export const TOP_N = 5;
/** "근처" 의 처음 반경. 결과가 TOP_N 보다 적으면 한 번 넓힌다 (8장). */
export const NEARBY_RADIUS_M = 2000;
export const NEARBY_WIDE_RADIUS_M = 5000;

export interface PlacePick {
  id: number;
  name: string;
  category: string;
  regionId: number;
  lat: number;
  lng: number;
  description: string | null;
  /** 검수 전 자료. 카드에 표시한다. */
  auto: boolean;
  score: number;
  /** 근처 검색일 때 기준 장소에서의 거리(m). */
  meters: number | null;
  /** 사용자가 말한 시설 중 확인되지 않은 것 (8장 "확인 필요"). */
  unconfirmed: string[];
  link: LinkSpec;
}

export type PlaceSearch =
  | { kind: 'unknown-region'; name: string }
  | {
      kind: 'ok';
      /** 지역 검색이면 그 지역, 근처 검색이면 기준 장소의 지역. */
      region: RegionRow | null;
      /** 근처 검색의 기준 장소. */
      center: { id: number; name: string } | null;
      radiusM: number | null;
      categories: string[];
      places: PlacePick[];
      /** 숙소 링크에 붙인 날짜·인원. 숙소가 하나도 없으면 null. */
      stay: ResolvedStay | null;
    };

/**
 * 단일 추천 (DESIGN.md 8장). 후보를 DB 에서 고르고, 필수 시설로 거르고, 점수로 줄 세운다.
 *
 * 링크는 여기서 재료(`LinkSpec`)만 만든다. 행을 남기는 것은 봇 메시지를 저장한 뒤다.
 */
@Injectable()
export class V2PlaceSearchService {
  private readonly logger = new Logger(V2PlaceSearchService.name);

  constructor(
    private readonly places: V2PlacesRepository,
    private readonly embeddings: V2EmbeddingService,
  ) {}

  async search(parsed: ParsedQuery, ctx: { meta: Meta; today: string; now?: Date }): Promise<PlaceSearch> {
    const { meta } = ctx;
    const categories = categoriesOf(parsed, meta);
    const model = this.embeddings.model;

    // 1) 후보 — "거기 근처" 면 기준 장소 주변, 아니면 지역(하위 지역 포함)
    let region: RegionRow | null = null;
    let center: { id: number; name: string; lat: number; lng: number; region_id: number } | null = null;
    let radiusM: number | null = null;
    let rows: CandidateRow[];

    const refId = parsed.referencePlaceIds[0];
    const [ref] = refId ? await this.places.basics([refId]) : [];
    if (ref) {
      center = { id: Number(ref.id), name: ref.name, lat: Number(ref.lat), lng: Number(ref.lng), region_id: Number(ref.region_id) };
      region = meta.regions.find((r) => r.id === center!.region_id) ?? null;
      radiusM = NEARBY_RADIUS_M;
      rows = await this.places.nearby(center, categories, radiusM, boundingBox(center.lat, radiusM), model);
      if (rows.length < TOP_N) {
        radiusM = NEARBY_WIDE_RADIUS_M;
        rows = await this.places.nearby(center, categories, radiusM, boundingBox(center.lat, radiusM), model);
      }
    } else {
      region = resolveRegion(parsed.region, meta.regions);
      if (!region) return { kind: 'unknown-region', name: parsed.region ?? '' };
      rows = await this.places.candidates(subtreeIds(region.id, meta.regions), categories, model);
    }

    // 2) 필수 시설 — NO 는 뺀다. 모두 YES 인 곳을 먼저, 모자라면 확인 안 된 곳으로 채운다
    const required = parsed.requiredFacilities;
    const unconfirmedOf = new Map<number, string[]>();
    if (required.length && rows.length) {
      const facilities = await this.places.facilitiesOf(rows.map((r) => Number(r.id)), required);
      const status = new Map<string, string>();
      for (const f of facilities) status.set(`${f.place_id}:${f.name}`, f.status);
      rows = rows.filter((r) => {
        const states = required.map((name) => status.get(`${r.id}:${name}`) ?? 'UNKNOWN');
        if (states.includes('NO')) return false;
        unconfirmedOf.set(Number(r.id), required.filter((_, i) => states[i] !== 'YES'));
        return true;
      });
    }

    // 3) 점수
    const wanted = wantedTags(parsed);
    const tagRows = rows.length && wanted.size
      ? await this.places.tagsOf(rows.map((r) => Number(r.id)), [...wanted.keys()])
      : [];
    const tagsByPlace = new Map<number, Map<string, number>>();
    for (const t of tagRows) {
      const id = Number(t.place_id);
      if (!tagsByPlace.has(id)) tagsByPlace.set(id, new Map());
      tagsByPlace.get(id)!.set(t.name, Number(t.score));
    }
    const queryVector = rows.length ? await this.queryVector(parsed.rewrittenQuery) : null;
    const scored = rank(
      rows.map((r) => ({
        id: Number(r.id),
        similarity: queryVector && r.embedding ? dot(queryVector, toVector(r.embedding)) : null,
        tags: tagsByPlace.get(Number(r.id)) ?? new Map(),
        popularity: Number(r.popularity),
        auto: r.verify_status === 'AUTO',
      })),
      wanted,
    );
    const picked = pickTop(scored, unconfirmedOf, TOP_N);

    // 4) 링크
    const byId = new Map(rows.map((r) => [Number(r.id), r]));
    const chosen = picked.map((s) => byId.get(s.id)!);
    const stayIds = chosen.filter((r) => r.category === 'STAY').map((r) => Number(r.id));
    const links = groupLinks(await this.places.activeLinksOf(stayIds));
    const stayInput = stayOfQuery(parsed, ctx.today);
    const now = ctx.now ?? new Date();
    const regionById = new Map(meta.regions.map((r) => [r.id, r]));

    const places = picked.map((s): PlacePick => {
      const r = byId.get(s.id)!;
      const placeRegion = regionById.get(Number(r.region_id)) ?? null;
      return {
        id: s.id,
        name: r.name,
        category: r.category,
        regionId: Number(r.region_id),
        lat: Number(r.lat),
        lng: Number(r.lng),
        description: r.description,
        auto: r.verify_status === 'AUTO',
        score: s.score,
        meters: r.meters === undefined || r.meters === null ? null : Number(r.meters),
        unconfirmed: unconfirmedOf.get(s.id) ?? [],
        link: linkOf(r, placeRegion, links.get(s.id), stayInput, now),
      };
    });
    const hasBooking = places.some((p) => p.link.kind === 'BOOKING');

    return {
      kind: 'ok',
      region,
      center: center ? { id: center.id, name: center.name } : null,
      radiusM,
      categories,
      places,
      stay: hasBooking ? resolveStay(stayInput, now) : null,
    };
  }

  /** 질의 임베딩. 실패하면 null — 태그·인기도만으로도 순위는 나온다. */
  private async queryVector(text: string): Promise<Float32Array | null> {
    if (!this.embeddings.enabled || !text.trim()) return null;
    try {
      const [vector] = await this.embeddings.embed([text]);
      return vector ?? null;
    } catch (err) {
      this.logger.warn(`질의 임베딩 실패 — 유사도 없이 정렬한다: ${(err as Error).message}`);
      return null;
    }
  }
}

/** 종류를 말하지 않았으면 숙소를 뺀 전부 (숙소는 따로 물어보는 경우가 대부분이다). */
export function categoriesOf(parsed: ParsedQuery, meta: Meta): string[] {
  const known = new Set(meta.categories.map((c) => c.code));
  const asked = parsed.categories.filter((c) => known.has(c));
  if (asked.length) return asked;
  return meta.categories.map((c) => c.code).filter((c) => c !== 'STAY');
}

/** 시설이 모두 확인된 곳을 먼저, 모자라면 확인 안 된 곳으로 채운다. 각 묶음 안은 점수순. */
export function pickTop(scored: Scored[], unconfirmedOf: Map<number, string[]>, n: number): Scored[] {
  const confirmed = scored.filter((s) => !(unconfirmedOf.get(s.id)?.length));
  if (confirmed.length >= n) return confirmed.slice(0, n);
  const rest = scored.filter((s) => unconfirmedOf.get(s.id)?.length);
  return [...confirmed, ...rest].slice(0, n);
}

export function stayOfQuery(parsed: ParsedQuery, today: string): HotelStay {
  const checkIn = resolveDate(parsed.startDate, today);
  return {
    checkIn: checkIn && checkIn >= today ? checkIn : null,
    checkOut: null,
    nights: parsed.nights,
    adults: parsed.adults,
  };
}

function groupLinks(rows: PlaceLinkRow[]): Map<number, PlaceLinkRow> {
  const first = new Map<number, PlaceLinkRow>();
  for (const row of rows) if (!first.has(Number(row.place_id))) first.set(Number(row.place_id), row);
  return first;
}

/**
 * 장소 한 줄에 거는 링크 하나. 예약 링크가 있는 숙소는 예약(날짜·인원을 붙인다),
 * 나머지는 지도. 좌표는 관리자가 넣은 값이라 믿고 쓴다 (v1 은 LLM 좌표라 이름으로 검색했다).
 */
export function linkOf(
  place: Pick<CandidateRow, 'id' | 'name' | 'lat' | 'lng'>,
  region: RegionRow | null,
  booking: PlaceLinkRow | undefined,
  stay: HotelStay,
  now: Date,
): LinkSpec {
  if (booking) {
    return {
      kind: 'BOOKING',
      placeId: Number(place.id),
      flightSearchId: null,
      merchant: booking.merchant,
      sourceUrl: withStay(booking.url, stay, now),
      identityUrl: withoutStay(booking.url),
    };
  }
  const domestic = region?.country_code === 'KR';
  const sourceUrl = domestic
    ? `https://map.kakao.com/link/map/${encodeURIComponent(place.name.replace(/,/g, ' '))},${Number(place.lat)},${Number(place.lng)}`
    : mapsUrl(place.name, region?.name);
  return {
    kind: 'MAP',
    placeId: Number(place.id),
    flightSearchId: null,
    merchant: null,
    sourceUrl,
    identityUrl: null,
  };
}
