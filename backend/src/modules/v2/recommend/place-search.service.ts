import { Injectable, Logger } from '@nestjs/common';

import { mapsUrl } from '../../../common/maps-url';
import { HotelStay, ResolvedStay, resolveStay, withStay, withoutStay } from '../../hotel/search-url';
import { ParsedQuery } from '../ai/query.types';
import { V2EmbeddingService, dot, toVector } from '../ai/embedding.service';
import { CandidateRow, PlaceLinkRow, V2PlacesRepository } from '../db/places.repository';
import { resolveDate } from './dates';
import { LinkSpec } from './link-spec';
import { Meta, RegionRow, resolveRegion, subtreeIds } from './meta.service';
import { isPlainQuery } from './plain-query';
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
  /** 카드에 적는 지역 ("강릉 죽헌동"). 설명 등 나머지는 DB 와 관리 화면에만 있다. */
  regionLabel: string;
  imageUrl: string | null;
  score: number;
  /** 근처 검색일 때 기준 장소에서의 거리(m). */
  meters: number | null;
  /** 사용자가 말한 시설 중 확인되지 않은 것 (8장 "확인 필요"). */
  unconfirmed: string[];
  link: LinkSpec;
}

/** 관리 화면 "발화 테스트" 가 보여주는 검색 과정. 운영 응답에는 쓰지 않는다. */
export interface PlaceSearchTrace {
  mode: 'region' | 'nearby';
  /** 후보를 찾은 지역 id (하위 지역 포함). 근처 검색이면 빈 배열. */
  regionIds: number[];
  /** 실제로 후보를 찾은 종류. 관광지를 물으면 바다도 들어 있다. */
  categories: string[];
  /** 질의 임베딩: used 비교함 · disabled 키 없음 · failed 호출 실패 · skipped 후보 없음. */
  embedding: 'used' | 'disabled' | 'failed' | 'skipped';
  /** 시설로 거르기 전 후보 수. */
  candidateCount: number;
  /** 사용자가 말한 시설이 없다(NO)고 확인돼 뺀 곳. */
  excludedByFacility: { id: number; name: string; facilities: string[] }[];
  /** 원한 태그와 가중치 (말한 느낌·동행 1.0, 짐작한 느낌 0.3). */
  wantedTags: Record<string, number>;
  /** 지역·종류만 물어 인기도 위주로 줄 세웠는가. */
  plain: boolean;
  /** 점수순 상위 TRACE_SIZE 곳. picked 가 카드에 나간 곳이다. */
  ranked: RankedTrace[];
}

export interface RankedTrace {
  id: number;
  name: string;
  category: string;
  score: number;
  /** 후보 안에서 0~1 로 편 유사도. 임베딩이 없으면 0. */
  similarity: number;
  /** 편기 전 원래 내적. 임베딩이 없으면 null. */
  rawSimilarity: number | null;
  tagScore: number;
  popularity: number;
  auto: boolean;
  meters: number | null;
  unconfirmed: string[];
  /** 원한 태그 중 이 장소에 붙은 것과 점수. */
  matchedTags: Record<string, number>;
  picked: boolean;
}

/** 검색 과정에 남기는 후보 수. */
export const TRACE_SIZE = 20;

export type PlaceSearch =
  | { kind: 'unknown-region'; name: string; trace: PlaceSearchTrace | null }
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
      trace: PlaceSearchTrace;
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
    const searched = searchedCategories(categories, meta);
    const model = this.embeddings.model;

    // 1) 후보 — "거기 근처" 면 기준 장소 주변, 아니면 지역(하위 지역 포함)
    let region: RegionRow | null = null;
    let center: { id: number; name: string; lat: number; lng: number; region_id: number } | null = null;
    let radiusM: number | null = null;
    let rows: CandidateRow[];
    let regionIds: number[] = [];

    const refId = parsed.referencePlaceIds[0];
    const [ref] = refId ? await this.places.basics([refId]) : [];
    if (ref) {
      center = { id: Number(ref.id), name: ref.name, lat: Number(ref.lat), lng: Number(ref.lng), region_id: Number(ref.region_id) };
      region = meta.regions.find((r) => r.id === center!.region_id) ?? null;
      radiusM = NEARBY_RADIUS_M;
      rows = await this.places.nearby(center, searched, radiusM, boundingBox(center.lat, radiusM), model);
      if (rows.length < TOP_N) {
        radiusM = NEARBY_WIDE_RADIUS_M;
        rows = await this.places.nearby(center, searched, radiusM, boundingBox(center.lat, radiusM), model);
      }
    } else {
      region = resolveRegion(parsed.region, meta.regions);
      if (!region) return { kind: 'unknown-region', name: parsed.region ?? '', trace: null };
      regionIds = subtreeIds(region.id, meta.regions);
      rows = await this.places.candidates(regionIds, searched, model);
    }

    // 2) 필수 시설 — NO 는 뺀다. 모두 YES 인 곳을 먼저, 모자라면 확인 안 된 곳으로 채운다
    const required = parsed.requiredFacilities;
    const unconfirmedOf = new Map<number, string[]>();
    const candidateCount = rows.length;
    const excludedByFacility: PlaceSearchTrace['excludedByFacility'] = [];
    if (required.length && rows.length) {
      const facilities = await this.places.facilitiesOf(rows.map((r) => Number(r.id)), required);
      const status = new Map<string, string>();
      for (const f of facilities) status.set(`${f.place_id}:${f.name}`, f.status);
      rows = rows.filter((r) => {
        const states = required.map((name) => status.get(`${r.id}:${name}`) ?? 'UNKNOWN');
        if (states.includes('NO')) {
          excludedByFacility.push({ id: Number(r.id), name: r.name, facilities: required.filter((_, i) => states[i] === 'NO') });
          return false;
        }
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
    const query = rows.length ? await this.queryVector(parsed.rewrittenQuery) : { vector: null, status: 'skipped' as const };
    const inputs = rows.map((r) => ({
      id: Number(r.id),
      similarity: query.vector && r.embedding ? dot(query.vector, toVector(r.embedding)) : null,
      tags: tagsByPlace.get(Number(r.id)) ?? new Map<string, number>(),
      popularity: Number(r.popularity),
      auto: r.verify_status === 'AUTO',
    }));
    // 시설이나 "거기 근처" 를 말했으면 조건이 있는 질문이다.
    const plain = !center && !required.length && isPlainQuery(parsed.rewrittenQuery, region, meta);
    const scored = rank(inputs, wanted, plain);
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
        regionLabel: regionLabel(placeRegion, regionById, r.details?.area),
        imageUrl: r.image_url,
        score: s.score,
        meters: r.meters === undefined || r.meters === null ? null : Number(r.meters),
        unconfirmed: unconfirmedOf.get(s.id) ?? [],
        link: linkOf(r, placeRegion, links.get(s.id), stayInput, now),
      };
    });
    const hasBooking = places.some((p) => p.link.kind === 'BOOKING');

    const inputById = new Map(inputs.map((i) => [i.id, i]));
    const pickedIds = new Set(picked.map((p) => p.id));
    const trace: PlaceSearchTrace = {
      mode: center ? 'nearby' : 'region',
      regionIds,
      categories: searched,
      embedding: query.status,
      candidateCount,
      excludedByFacility,
      wantedTags: Object.fromEntries(wanted),
      plain: plain && !wanted.size,
      // 카드에 나간 곳은 순위가 낮아도(시설 미확인으로 밀려 채워진 곳) 꼭 넣는다.
      ranked: scored
        .filter((s, i) => i < TRACE_SIZE || pickedIds.has(s.id))
        .map((s): RankedTrace => {
          const r = byId.get(s.id)!;
          const input = inputById.get(s.id)!;
          return {
            id: s.id,
            name: r.name,
            category: r.category,
            score: round(s.score),
            similarity: round(s.similarity),
            rawSimilarity: input.similarity === null ? null : round(input.similarity),
            tagScore: round(s.tagScore),
            popularity: input.popularity,
            auto: input.auto,
            meters: r.meters === undefined || r.meters === null ? null : Math.round(Number(r.meters)),
            unconfirmed: unconfirmedOf.get(s.id) ?? [],
            matchedTags: Object.fromEntries(input.tags),
            picked: pickedIds.has(s.id),
          };
        }),
    };

    return {
      kind: 'ok',
      region,
      center: center ? { id: center.id, name: center.name } : null,
      radiusM,
      categories,
      places,
      stay: hasBooking ? resolveStay(stayInput, now) : null,
      trace,
    };
  }

  /** 질의 임베딩. 실패하면 vector 가 null — 태그·인기도만으로도 순위는 나온다. */
  private async queryVector(
    text: string,
  ): Promise<{ vector: Float32Array | null; status: PlaceSearchTrace['embedding'] }> {
    if (!this.embeddings.enabled || !text.trim()) return { vector: null, status: 'disabled' };
    try {
      const [vector] = await this.embeddings.embed([text]);
      return vector ? { vector, status: 'used' } : { vector: null, status: 'failed' };
    } catch (err) {
      this.logger.warn(`질의 임베딩 실패 — 유사도 없이 정렬한다: ${(err as Error).message}`);
      return { vector: null, status: 'failed' };
    }
  }
}

const round = (n: number): number => Math.round(n * 10_000) / 10_000;

/**
 * 카드에 적는 지역. 동네는 위 지역을 붙이고("강릉 안목"), 지역 안 위치를 알면 덧붙인다 —
 * "강릉 관광지" 다섯 줄이 전부 "강릉" 이면 읽을 것이 없다.
 */
export function regionLabel(region: RegionRow | null, byId: Map<number, RegionRow>, area?: unknown): string {
  const parts: string[] = [];
  if (region?.level === 'DISTRICT' && region.parent_id !== null) parts.push(byId.get(region.parent_id)?.name ?? '');
  if (region) parts.push(region.name);
  const label = parts.filter(Boolean).join(' ');
  const extra = typeof area === 'string' ? area.trim() : '';
  if (!extra || label.includes(extra)) return label;
  return extra.includes(label) ? extra : `${label} ${extra}`;
}

/** 종류를 말하지 않았으면 숙소를 뺀 전부 (숙소는 따로 물어보는 경우가 대부분이다). */
export function categoriesOf(parsed: ParsedQuery, meta: Meta): string[] {
  const known = new Set(meta.categories.map((c) => c.code));
  const asked = parsed.categories.filter((c) => known.has(c));
  if (asked.length) return asked;
  return meta.categories.map((c) => c.code).filter((c) => c !== 'STAY');
}

/**
 * 후보를 찾을 종류. **관광지를 물으면 바다도 찾는다** — 강릉 관광지에서 경포해변이 빠지면
 * 이상하다. 반대로 바다를 물은 사람에게 박물관을 섞지는 않는다.
 *
 * ⚠️ 카드 제목과 자동 채우기는 `categoriesOf` 를 쓴다. 여기 것을 쓰면 영월 관광지를 물을
 *    때마다 있지도 않은 영월 바다를 모델로 채우려 든다.
 */
export function searchedCategories(asked: string[], meta: Meta): string[] {
  if (!asked.includes('ATTRACTION') || asked.includes('BEACH')) return asked;
  return meta.categories.some((c) => c.code === 'BEACH') ? [...asked, 'BEACH'] : asked;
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
