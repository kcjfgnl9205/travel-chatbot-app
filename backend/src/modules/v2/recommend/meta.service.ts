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
  /** ISO 3166-1 alpha-2. **국내선 판정에만 쓴다.** null 은 모름이고, 모르면 해외로 친다. */
  country_code: string | null;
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
        'SELECT code, name, country_code, aliases, region_id, provider_codes FROM v2_flight_cities ORDER BY code',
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

/** 지역과 그 위 지역 이름 (좁은 쪽부터). 카카오 주소 확인과 프롬프트에 함께 쓴다. */
export function ancestorNames(region: RegionRow, regions: RegionRow[]): string[] {
  const byId = new Map(regions.map((r) => [r.id, r]));
  const names: string[] = [];
  let current: RegionRow | undefined = region;
  const seen = new Set<number>();
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.push(current.name);
    current = current.parent_id === null ? undefined : byId.get(current.parent_id);
  }
  return names;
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

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const JONG = 'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';
const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;

/**
 * 한글 음절을 자모로 푼다. "서울" → "ㅅㅓㅇㅜㄹ". 한글이 아닌 글자는 그대로 둔다.
 *
 * **오타를 사전에 적지 않고 받아주려면 거리를 음절이 아니라 자모로 재야 한다.**
 * 음절로 재면 "하노이"→"하누이" 도 1 이고 "하노이"→"하와이" 도 1 이다 — 한 글자 친
 * 오타와 아예 다른 도시가 같은 거리로 보인다. 그래서 예전에는 한계를 바짝 조이고
 * (두 글자 이하는 아예 보지 않고) 나머지는 `aliases` 에 손으로 적어 메웠다.
 *
 * 자모로 풀면 둘이 갈린다. 노(ㄴㅗ)·누(ㄴㅜ) 는 1, 노(ㄴㅗ)·와(ㅇㅘ) 는 2 다.
 * 받침이나 모음 하나만 어긋난 표기 — "싱가폴/싱가포르"(음절 2, 자모 1),
 * "블라디보스톡/블라디보스토크", "속초시/속초" — 도 자모로 재야 가깝게 나온다.
 *
 * ⚠️ **겹자모(ㄲ·ㅘ·ㅄ)는 더 풀지 않는다.** ㄲ 를 ㄱㄱ 으로 풀면 "오사카/오사까" 가
 *    1 이 아니라 2 가 된다. 한국 사람이 외래 지명을 적을 때 흔들리는 자리가 바로
 *    거기(거센소리↔된소리)라, 그 한 글자를 1 로 세는 것이 이 함수의 목적이다.
 */
export function jamo(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (code < HANGUL_FIRST || code > HANGUL_LAST) {
      out += ch;
      continue;
    }
    const index = code - HANGUL_FIRST;
    const jong = index % 28;
    out += CHO[Math.floor(index / 588)] + JUNG[Math.floor((index % 588) / 28)];
    if (jong) out += JONG[jong - 1];
  }
  return out;
}

/**
 * 자모 네 개 미만(= 받침 없는 한 글자, "괌"·"빈")은 교정하지 않는다. 그 길이에서는
 * 자모 하나가 단어의 삼분의 일이라, 거리 1 이면 아무 데나 맞는다.
 */
const MIN_JAMO = 4;

/**
 * 자모 길이별로 받아줄 거리. **길이에 비례해 늘리되 비율은 조인다.**
 *
 * 한 음절은 자모 두세 개다. 그러니 거리 1 은 "글자 하나가 흔들렸다", 2 는 "음절
 * 하나가 통째로 다르거나 끝이 늘었다 줄었다" 쯤이다. 짧은 이름일수록 그 한 번이
 * 치명적이라 1 로 묶고, 긴 이름은 두세 번 어긋나도 다른 지명이 되기 어려워 푼다
 * ("블라디보스톡"→"블라디보스토크" 는 자모 2 다).
 */
export function jamoLimit(length: number): number {
  if (length <= 6) return 1;
  if (length <= 10) return 2;
  return 3;
}

/**
 * 자모 편집거리로 가장 가까운 행. **답이 하나로 좁혀질 때만 돌려준다.**
 *
 * ⚠️ **두 이름이 똑같이 가까우면 포기한다.** "하오이" 는 "하노이" 와도 "하와이" 와도
 *    자모 1 이고 둘 다 실재한다. 찍어서 고르면 엉뚱한 나라로 가는 링크를 쥐여주게
 *    된다. 못 찾았다고 답하는 쪽이 낫다.
 * ⚠️ **같은 이름이 여러 행에 있는 것은 비긴 것이 아니다.** 구 이름은 도시마다 있다.
 *    그때는 부르는 쪽이 정한 순서(지역은 도시 먼저)의 첫 행을 쓴다.
 */
function closest<T>(wanted: string, rows: T[], namesOf: (row: T) => string[]): T | null {
  const want = jamo(wanted);
  if (want.length < MIN_JAMO) return null;
  let best: { row: T; name: string; distance: number } | null = null;
  let tied = false;
  for (const row of rows) {
    for (const candidate of namesOf(row)) {
      const other = jamo(candidate);
      if (other.length < MIN_JAMO) continue;
      const distance = editDistance(want, other);
      // 한계는 긴 쪽에 맞춘다 — "속초시"→"속초" 처럼 꼬리가 붙고 떨어지는 쪽이
      // 길이를 늘리는데, 짧은 쪽에 맞추면 그 꼬리를 영영 못 받는다.
      if (distance > jamoLimit(Math.max(want.length, other.length))) continue;
      if (!best || distance < best.distance) {
        best = { row, name: other, distance };
        tied = false;
      } else if (distance === best.distance && best.row !== row && other !== best.name) {
        tied = true;
      }
    }
  }
  return best && !tied ? best.row : null;
}

/**
 * 이름이 가장 가까운 행 (항공 도시·공항).
 *
 * 완전 일치가 다 빗나간 뒤의 마지막 수단이다. 항공 도시는 되묻기 말고는 길이 없어서
 * ("도시나 공항 이름으로 다시 알려주세요" → 같은 말을 쳐도 같은 답) 한 자 어긋난
 * 표기를 여기서 받아준다. "오사까"·"후쿠오까" 같은 표기가 실제로 흔하다.
 */
export function nearest<T>(wanted: string, rows: T[], namesOf: (row: T) => string[]): T | null {
  return closest(wanted, rows, namesOf);
}

const LEVEL_RANK: Record<RegionRow['level'], number> = { CITY: 0, DISTRICT: 1, STATE: 2, COUNTRY: 3 };

/**
 * 지역 이름 → 지역 행 (7장 "지역명은 name·aliases 와 맞춰보고, 없으면 편집거리").
 *
 * 같은 이름이 여럿이면(구 이름은 도시마다 있다) 도시를 먼저 고른다. 거리는 자모로
 * 재고, 가까운 이름이 둘이면 고르지 않는다 (`closest`).
 */
export function resolveRegion(name: string | null | undefined, regions: RegionRow[]): RegionRow | null {
  if (!name?.trim()) return null;
  const wanted = norm(name);
  const namesOf = (r: RegionRow) => [r.name, ...(Array.isArray(r.aliases) ? r.aliases : [])].map(norm);
  const byLevel = (a: RegionRow, b: RegionRow) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || a.id - b.id;

  const exact = regions.filter((r) => namesOf(r).includes(wanted)).sort(byLevel);
  if (exact.length) return exact[0];

  return closest(wanted, [...regions].sort(byLevel), namesOf);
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
