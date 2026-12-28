import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FlightCityRow, Meta, RegionRow, norm, resolveRegion } from '../src/modules/v2/recommend/meta.service';
import { resolveEnd } from '../src/modules/v2/recommend/flight.service';

/**
 * 지역 시드(0018)는 **손으로 고른 데이터**다. 별칭 하나가 두 지역에 들어가거나, 같은 이름
 * 시·군이 둘이 되면 "고성 카페" 가 엉뚱한 도에 가는데, 그걸 알려줄 타입도 컴파일러도 없다.
 * 그래서 파일을 읽어 `resolveRegion` 이 실제로 무엇을 고르는지 맞춰 본다.
 *
 * DB 없이 돈다 — CI 에서도 지킨다. 이미 있는 지역을 다시 쓰는 SQL 동작은
 * mysql-v2.spec.ts 가 본다.
 */
const sql = (name: string): string => readFileSync(join(__dirname, '..', 'db', 'mysql', `${name}.sql`), 'utf8');
const SEED = sql('0018_v2_regions_seed');

interface SeedRow extends RegionRow {
  depth: number;
  flight: string | null;
}

const list = (raw: string | undefined): string[] =>
  raw ? [...raw.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")) : [];

const ROWS: SeedRow[] = [
  ...SEED.matchAll(
    /\((\d+), (\d+), (null|\d+), '(COUNTRY|STATE|CITY|DISTRICT)', '((?:[^']|'')*)', (null|json_array\(([^)]*)\)), '([A-Z]{2})', (null|'([^']*)'), (?:null|'[A-Z]{3}'), (null|'([A-Z]{3})')\)/g,
  ),
].map((m) => ({
  id: Number(m[1]),
  depth: Number(m[2]),
  parent_id: m[3] === 'null' ? null : Number(m[3]),
  level: m[4] as RegionRow['level'],
  name: m[5],
  aliases: list(m[7]),
  country_code: m[8],
  timezone: m[10] ?? null,
  flight: m[12] ?? null,
}));

const byId = new Map(ROWS.map((r) => [r.id, r]));
const pick = (wanted: string): string | null => {
  const r = resolveRegion(wanted, ROWS);
  return r ? `${r.name}(${r.country_code} ${r.level})` : null;
};

/** 0012·0015 의 항공 도시 코드. */
const FLIGHT_CODES = ['0012_v2_flight_seed', '0015_v2_flight_seed_korea_routes'].flatMap((name) => {
  const text = sql(name);
  const start = text.indexOf('insert ignore into v2_flight_cities');
  if (start < 0) return [];
  return [...text.slice(start, text.indexOf(';', start)).matchAll(/\('([A-Z]{3})', '/g)].map((m) => m[1]);
});

describe('v2 지역 시드 (0018)', () => {
  it('파일을 다 읽었다 — 한국은 시·도 17, 해외는 항공 도시가 있는 나라', () => {
    expect(ROWS.length).toBe(Number(/모두 (\d+)행/.exec(SEED)?.[1]));
    const kr = ROWS.filter((r) => r.country_code === 'KR');
    expect(kr.filter((r) => r.level === 'COUNTRY').map((r) => r.name)).toEqual(['대한민국']);
    expect(kr.filter((r) => r.level === 'STATE')).toHaveLength(17);
    expect(kr.filter((r) => r.level === 'CITY').length).toBeGreaterThan(150);
    expect(ROWS.every((r, i) => r.id === i + 1)).toBe(true);
  });

  it('이름·별칭은 나라를 넘어서도 하나뿐이다 — resolveRegion 은 나라를 보지 않는다', () => {
    const owner = new Map<string, string>();
    const clash: string[] = [];
    for (const r of ROWS) {
      for (const n of new Set([r.name, ...(r.aliases ?? [])].map(norm))) {
        const prev = owner.get(n);
        if (prev) clash.push(`${n}: ${prev} / ${r.name}`);
        owner.set(n, r.name);
      }
    }
    expect(clash).toEqual([]);
  });

  it('상위는 앞에 있고 같은 나라, 깊이는 한 칸씩 — SQL 이 깊이 순서로 넣는다', () => {
    for (const r of ROWS) {
      if (r.level === 'COUNTRY') {
        expect({ name: r.name, parent: r.parent_id, depth: r.depth }).toEqual({ name: r.name, parent: null, depth: 0 });
        continue;
      }
      const p = byId.get(r.parent_id ?? -1);
      expect({ name: r.name, ok: !!p && p.id < r.id && p.country_code === r.country_code && p.depth + 1 === r.depth })
        .toEqual({ name: r.name, ok: true });
    }
  });

  it('항공 도시는 전부 지역 하나에 잇는다', () => {
    const linked = ROWS.filter((r) => r.flight).map((r) => r.flight);
    expect(new Set(linked).size).toBe(linked.length);
    expect([...new Set(FLIGHT_CODES)].filter((c) => !linked.includes(c))).toEqual([]);
    // 도시가 곧 나라인 곳은 나라 행에 잇는다.
    expect(ROWS.find((r) => r.flight === 'HKG')).toMatchObject({ level: 'COUNTRY', name: '홍콩' });
  });

  it('주변 여행지는 항공 도시에 묻히지 않고 자기 지역이다', () => {
    expect(pick('교토')).toBe('교토(JP CITY)');
    expect(pick('오사카')).toBe('오사카(JP CITY)');
    expect(pick('호이안')).toBe('호이안(VN CITY)');
    expect(pick('유후인')).toBe('유후인(JP CITY)');
    expect(pick('인터라켄')).toBe('인터라켄(CH CITY)');
    expect(byId.get(ROWS.find((r) => r.name === '오사카')!.id)!.aliases).not.toContain('교토');
  });

  it('같은 이름 시·군은 하나만 그 이름을 받는다', () => {
    expect(pick('광주')).toBe('광주(KR STATE)');
    expect(pick('광주광역시')).toBe('광주(KR STATE)');
    // 넣지 않으면 자모로 "공주시" 와 비겨 아무 데도 못 간다.
    expect(pick('광주시')).toBe('광주(KR STATE)');
    expect(pick('경기 광주')).toBe('경기 광주(KR CITY)');
    expect(pick('경기광주')).toBe('경기 광주(KR CITY)');
    expect(pick('고성')).toBe('고성(KR CITY)');
    expect(byId.get(resolveRegion('고성', ROWS)!.parent_id!)!.name).toBe('강원');
    expect(pick('경남고성')).toBe('경남 고성(KR CITY)');
    // 칭다오·광저우의 한자 독음은 지역 별칭에서 뺐다.
    expect(pick('청도')).toBe('청도(KR CITY)');
  });

  it('도와 도시 이름이 겹치지 않는다 — "제주" 는 섬, "제주시" 는 시', () => {
    expect(pick('제주')).toBe('제주(KR STATE)');
    expect(pick('제주도')).toBe('제주(KR STATE)');
    expect(pick('제주시')).toBe('제주시(KR CITY)');
    expect(pick('서울')).toBe('서울(KR STATE)');
    expect(pick('부산광역시')).toBe('부산(KR STATE)');
  });

  it('행정 꼬리·동네 별칭·오타를 받는다', () => {
    expect(pick('속초시')).toBe('속초(KR CITY)');
    expect(pick('서귀포시')).toBe('서귀포(KR CITY)');
    expect(pick('양평군')).toBe('양평(KR CITY)');
    expect(pick('홍대입구')).toBe('홍대(KR DISTRICT)');
    expect(pick('성수동')).toBe('성수(KR DISTRICT)');
    expect(pick('가로수길')).toBe('신사(KR DISTRICT)');
    expect(pick('전주한옥마을')).toBe('전주 한옥마을(KR DISTRICT)');
    expect(pick('강능')).toBe('강릉(KR CITY)');
    expect(pick('강능시')).toBe('강릉(KR CITY)');
    expect(pick('해운데')).toBe('해운대(KR DISTRICT)');
    expect(pick('오사까')).toBe('오사카(JP CITY)');
    expect(pick('아틀란티스')).toBeNull();
  });

  it('동네 이름으로 항공권을 물으면 위로 올라가 항공 도시를 찾는다', () => {
    const flightCities: FlightCityRow[] = ROWS.filter((r) => r.flight && r.level !== 'COUNTRY').map((r) => ({
      code: r.flight!,
      name: r.name,
      // 항공 도시 쪽 별칭은 0012 그대로다 — 교토는 오사카, 청도는 칭다오.
      aliases: r.flight === 'OSA' ? ['교토'] : r.flight === 'TAO' ? ['청도'] : [],
      country_code: r.country_code,
      region_id: r.id,
      provider_codes: null,
    }));
    const meta: Meta = { categories: [], tags: [], facilities: [], regions: ROWS, flightCities, airports: [] };
    const cityOf = (name: string) => resolveEnd(name, meta)?.city.code ?? null;

    expect(cityOf('해운대')).toBe('PUS');
    expect(cityOf('성수')).toBe('SEL');
    expect(cityOf('애월')).toBe('CJU');
    expect(cityOf('양양')).toBe('YNY');
    // 항공 도시 별칭이 지역보다 먼저다.
    expect(cityOf('교토')).toBe('OSA');
    expect(cityOf('청도')).toBe('TAO');
  });
});
