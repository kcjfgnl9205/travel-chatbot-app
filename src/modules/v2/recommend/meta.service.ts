import { Injectable } from '@nestjs/common';

import { V2Db } from '../db/v2-db.service';

export interface CategoryRow {
  code: string;
  name: string;
  sort_order: number;
}
export interface TagRow {
  id: number;
  type: string;
  name: string;
}
export interface FacilityRow {
  id: number;
  name: string;
}
export interface RegionRow {
  id: number;
  parent_id: number | null;
  level: 'COUNTRY' | 'STATE' | 'CITY' | 'DISTRICT';
  name: string;
  aliases: string[] | null;
  country_code: string;
  timezone: string | null;
}
export interface FlightCityRow {
  code: string;
  name: string;
  aliases: string[] | null;
  region_id: number | null;
  provider_codes: Record<string, unknown> | null;
}
export interface AirportRow {
  code: string;
  city_code: string;
  name: string;
  aliases: string[] | null;
}

export interface Meta {
  categories: CategoryRow[];
  tags: TagRow[];
  facilities: FacilityRow[];
  regions: RegionRow[];
  flightCities: FlightCityRow[];
  airports: AirportRow[];
}

/** 관리 화면에서 고친 기준 목록이 봇에 반영되기까지 걸리는 최대 시간. */
export const META_TTL_MS = 30_000;

/**
 * 기준 목록(카테고리·태그·시설·지역·항공 도시)을 짧게 들고 있는다.
 *
 * 발화마다 여섯 번 읽을 만큼 자주 바뀌지 않지만, 관리 화면에서 고친 것이 오래 안
 * 보이면 "저장했는데 봇이 모른다" 가 된다. 서버가 여러 대일 수 있어 무효화 대신
 * 짧은 TTL 을 쓴다.
 */
@Injectable()
export class V2MetaService {
  private cached: { meta: Meta; at: number } | null = null;
  private loading: Promise<Meta> | null = null;

  constructor(private readonly db: V2Db) {}

  /** `fresh` 면 캐시를 건너뛴다 — 관리 API 가 방금 만든 태그 id 를 검사할 때. */
  async get(now = Date.now(), fresh = false): Promise<Meta> {
    if (fresh) this.cached = null;
    if (this.cached && now - this.cached.at < META_TTL_MS) return this.cached.meta;
    // 동시에 들어온 요청이 같은 조회를 여섯 번씩 하지 않게 묶는다.
    this.loading ??= this.load()
      .then((meta) => {
        this.cached = { meta, at: Date.now() };
        return meta;
      })
      .finally(() => {
        this.loading = null;
      });
    return this.loading;
  }

  /** 관리 API 가 쓴 뒤 같은 서버에서는 바로 보이게. */
  invalidate(): void {
    this.cached = null;
  }

  private async load(): Promise<Meta> {
    const [categories, tags, facilities, regions, flightCities, airports] = await Promise.all([
      this.db.select<CategoryRow>('SELECT code, name, sort_order FROM v2_categories ORDER BY sort_order, code'),
      this.db.select<TagRow>('SELECT id, type, name FROM v2_tags ORDER BY type, id'),
      this.db.select<FacilityRow>('SELECT id, name FROM v2_facilities ORDER BY id'),
      this.db.select<RegionRow>(
        'SELECT id, parent_id, level, name, aliases, country_code, timezone FROM v2_regions ORDER BY id',
      ),
      this.db.select<FlightCityRow>(
        'SELECT code, name, aliases, region_id, provider_codes FROM v2_flight_cities ORDER BY code',
      ),
      this.db.select<AirportRow>('SELECT code, city_code, name, aliases FROM v2_flight_airports ORDER BY code'),
    ]);
    return { categories, tags, facilities, regions, flightCities, airports };
  }
}

/** 이름 비교용. 공백을 빼고 영문은 소문자로 (DESIGN.md 4장 공통 규칙). */
export function norm(text: string): string {
  return text.normalize('NFC').replace(/\s+/g, '').toLowerCase();
}

/** 편집거리. 짧은 지명끼리만 비교하므로 단순한 동적 계획법으로 충분하다. */
export function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const up = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = up;
    }
  }
  return prev[b.length];
}

const LEVEL_RANK: Record<RegionRow['level'], number> = { CITY: 0, DISTRICT: 1, STATE: 2, COUNTRY: 3 };

/**
 * 지역 이름 → 지역 행 (7장 "지역명은 name·aliases 와 맞춰보고, 없으면 편집거리").
 *
 * 같은 이름이 여럿이면(구 이름은 도시마다 있다) 도시를 먼저 고른다. 편집거리는
 * 이름 길이가 4자 이하면 1, 그보다 길면 2 까지만 본다 — 더 멀면 다른 지명이다.
 */
export function resolveRegion(name: string | null | undefined, regions: RegionRow[]): RegionRow | null {
  if (!name?.trim()) return null;
  const wanted = norm(name);
  const namesOf = (r: RegionRow) => [r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])].map(norm);
  const byLevel = (a: RegionRow, b: RegionRow) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.id - b.id;

  const exact = regions.filter((r) => namesOf(r).includes(wanted)).sort(byLevel);
  if (exact.length) return exact[0];

  const limit = wanted.length <= 4 ? 1 : 2;
  let best: { region: RegionRow; distance: number } | null = null;
  for (const region of [...regions].sort(byLevel)) {
    for (const candidate of namesOf(region)) {
      // 한 글자 지명은 편집거리 1 이면 아무 글자나 맞는다.
      if (candidate.length < 2) continue;
      const distance = editDistance(wanted, candidate);
      if (distance <= limit && (!best || distance < best.distance)) best = { region, distance };
    }
  }
  return best?.region ?? null;
}

/** 이 지역과 그 아래 지역 전부의 id. */
export function subtreeIds(rootId: number, regions: RegionRow[]): number[] {
  const children = new Map<number, number[]>();
  for (const r of regions) {
    if (r.parent_id === null) continue;
    children.set(r.parent_id, [...(children.get(r.parent_id) ?? []), r.id]);
  }
  const out: number[] = [];
  const stack = [rootId];
  const seen = new Set<number>();
  while (stack.length) {
    const id = stack.pop()!;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    stack.push(...(children.get(id) ?? []));
  }
  return out;
}
