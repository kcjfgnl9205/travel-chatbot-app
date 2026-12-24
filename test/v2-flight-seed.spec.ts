import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { AirportRow, FlightCityRow, Meta, norm } from '../src/modules/v2/recommend/meta.service';
import { defaultAirport, domesticAirports, resolveEnd } from '../src/modules/v2/recommend/flight.service';

/**
 * 시드(0012·0015)는 **손으로 고른 데이터**다. 코드가 아니라 데이터라서 조용히 어긋난다 —
 * 별칭 하나가 두 도시에 들어가면 사람이 말한 도시가 아닌 곳으로 링크가 나가는데,
 * 그걸 알려줄 타입도 컴파일러도 없다. 그래서 여기서 읽어 직접 맞춰 본다.
 *
 * 0015 는 0012 가 안 담은 지방 출발 공항과 노선용 도시를 채운다. 두 파일을 합쳐서 봐야
 * 겹침과 빠짐이 보이므로, 파일 하나씩이 아니라 **합친 결과**를 검사한다.
 */
const sql = (name: string): string => readFileSync(join(__dirname, '..', 'db', 'mysql', `${name}.sql`), 'utf8');
const SEEDS = [sql('0012_v2_flight_seed'), sql('0015_v2_flight_seed_korea_routes')];
const COUNTRY_SQL = sql('0013_v2_flight_city_country') + sql('0015_v2_flight_seed_korea_routes');

/** `update ... where code in (...)` 과 `where code = '...'` 둘 다 읽어 코드 → 나라로 편다. */
const COUNTRY = new Map<string, string>();
for (const m of COUNTRY_SQL.matchAll(/set country_code = '([A-Z]{2})' where code (?:in \(([^)]*)\)|= '([A-Z]{3})')/g)) {
  for (const code of (m[2] ?? m[3]).match(/[A-Z]{3}/g) ?? []) COUNTRY.set(code, m[1]);
}

/**
 * ⚠️ 공항이 둘이 된 도시(청두·미야코지마)는 0012 에서 `provider_codes` 가 null 이라
 *    0015 가 **UPDATE 로** 대표 공항을 박는다. INSERT 만 읽으면 그 둘이 null 로 보여
 *    "대표 공항 없음" 을 놓친다.
 */
const DEFAULT_AIRPORT = new Map<string, string>();
for (const m of COUNTRY_SQL.matchAll(
  /set provider_codes = json_object\('defaultAirport', '([A-Z]{3})'\)\s*where code = '([A-Z]{3})'/g,
)) {
  DEFAULT_AIRPORT.set(m[2], m[1]);
}

const list = (raw: string | undefined): string[] =>
  raw ? [...raw.matchAll(/'((?:[^']|'')*)'/g)].map((m) => m[1].replace(/''/g, "'")) : [];

/** 두 시드 파일에서 같은 표의 INSERT 를 뽑아 잇는다. */
const section = (table: string): string =>
  SEEDS.map((text) => {
    const start = text.indexOf(`insert ignore into ${table}`);
    expect(start).toBeGreaterThan(-1);
    return text.slice(start, text.indexOf(';', start));
  }).join('\n');

const cities: FlightCityRow[] = [
  ...section('v2_flight_cities').matchAll(
    /\('([A-Z]{3})', '([^']*)', (null|json_array\(([^)]*)\)), (null|json_object\('defaultAirport', '([A-Z]{3})'\))\)/g,
  ),
].map((m) => ({
  code: m[1],
  name: m[2],
  aliases: list(m[4]),
  country_code: COUNTRY.get(m[1]) ?? null,
  region_id: null,
  provider_codes: m[6] ?? DEFAULT_AIRPORT.get(m[1]) ? { defaultAirport: m[6] ?? DEFAULT_AIRPORT.get(m[1])! } : null,
}));

const airports: AirportRow[] = [
  ...section('v2_flight_airports').matchAll(/\('([A-Z]{3})', '([A-Z]{3})', '([^']*)', (null|json_array\(([^)]*)\))\)/g),
].map((m) => ({ code: m[1], city_code: m[2], name: m[3], aliases: list(m[5]) }));

const META: Meta = { categories: [], tags: [], facilities: [], regions: [], flightCities: cities, airports };
const spoken = (row: { name: string; aliases: string[] | null }): string[] => [row.name, ...(row.aliases ?? [])];

describe('v2 항공 시드', () => {
  it('옮긴 양이 맞다 — v1 도시표(0012) + 전국 노선용(0015)', () => {
    expect(cities.length).toBe(226);
    expect(airports.length).toBe(247);
    // 같은 코드를 두 파일이 각각 넣으면 `insert ignore` 가 조용히 삼킨다. 세어서 잡는다.
    expect(new Set(cities.map((c) => c.code)).size).toBe(cities.length);
    expect(new Set(airports.map((a) => a.code)).size).toBe(airports.length);
  });

  it('공항은 모두 실재하는 도시에 붙어 있고, 도시마다 공항이 하나 이상이다', () => {
    const codes = new Set(cities.map((c) => c.code));
    const orphans = airports.filter((a) => !codes.has(a.city_code)).map((a) => `${a.code}→${a.city_code}`);
    expect(orphans).toEqual([]);
    const cityless = cities.filter((c) => !airports.some((a) => a.city_code === c.code)).map((c) => c.code);
    expect(cityless).toEqual([]);
  });

  /**
   * ⚠️ 공항이 여럿인데 `defaultAirport` 가 없으면 `defaultAirport()` 가 **코드순 첫 공항**을
   *    쓴다. 서울이 GMP 로, 도쿄가 HND 로 나가 버린다 — 조용히 틀린다.
   */
  it('공항이 여럿인 도시는 대표 공항이 제 도시의 공항을 가리킨다', () => {
    for (const city of cities) {
      const own = airports.filter((a) => a.city_code === city.code);
      if (own.length < 2) continue;
      const picked = defaultAirport(city, META);
      expect({ city: city.code, picked, mine: own.some((a) => a.code === picked) }).toMatchObject({ mine: true });
    }
  });

  it('같은 말이 두 곳을 가리키지 않는다 — 도시끼리·공항끼리·도시와 공항 사이', () => {
    const owner = new Map<string, string>();
    for (const row of [...cities, ...airports]) {
      const code = 'city_code' in row ? `공항 ${row.code}` : `도시 ${row.code}`;
      for (const word of spoken(row)) {
        const key = norm(word);
        expect({ word, owner: owner.get(key) ?? code }).toMatchObject({ owner: code });
        owner.set(key, code);
      }
    }
  });

  /**
   * ⚠️ 나라가 비면 **해외로 친다.** 국내 도시에 빠지면 "서울 → 제주" 가 인천으로 나가
   *    김포 노선을 통째로 못 보여준다 — v1 이 겪은 그 문제로 그대로 돌아간다.
   */
  it('모든 도시에 나라가 있고, 국내선 도시는 열네 곳이다', () => {
    const missing = cities.filter((c) => !c.country_code).map((c) => c.code);
    expect(missing).toEqual([]);
    expect(cities.filter((c) => c.country_code === 'KR').map((c) => c.code).sort()).toEqual([
      'CJJ', 'CJU', 'HIN', 'KPO', 'KUV', 'KWJ', 'MWX', 'PUS', 'RSU', 'SEL', 'TAE', 'USN', 'WJU', 'YNY',
    ]);
  });

  it('국내선은 서울 쪽이 김포로, 국제선과 콕 집어 말한 공항은 그대로', () => {
    const end = (name: string) => resolveEnd(name, META)!;
    const route = (a: string, b: string) => domesticAirports(end(a), end(b), META).map((e) => e.searchAirport);
    expect(route('서울', '제주')).toEqual(['GMP', 'CJU']);
    expect(route('부산', '서울')).toEqual(['PUS', 'GMP']);
    // "인천" 은 공항을 고른 발화다.
    expect(route('인천', '제주')).toEqual(['ICN', 'CJU']);
    // 국제선은 인천 그대로.
    expect(route('서울', '오사카')).toEqual(['ICN', 'KIX']);
    expect(route('서울', '도쿄')).toEqual(['ICN', 'NRT']);
    // 0015 로 들어온 지방 공항도 국내선으로 잡힌다 — 서울이 안 끼면 바꿀 것도 없다.
    expect(route('청주', '제주')).toEqual(['CJJ', 'CJU']);
    expect(route('서울', '양양')).toEqual(['GMP', 'YNY']);
  });

  /**
   * 노선 표가 비어 있거나 없는 도시를 가리키면 `GET /flight-prices/routes` 가 빈 목록이거나
   * 외래키에서 터진다. 둘 다 "수집은 도는데 가격이 안 쌓인다" 로만 보여서 찾기 어렵다.
   */
  it('배치 노선은 모두 등록된 도시를 가리키고 겹치지 않는다', () => {
    const text = sql('0014_v2_flight_batch_routes') + sql('0016_v2_flight_routes_nationwide');
    const routes = [...text.matchAll(/^ {4}\('([A-Z]{3})', '([A-Z]{3})', (\d+)\)/gm)].map((m) => ({
      origin: m[1],
      dest: m[2],
    }));
    expect(routes.length).toBe(225);
    const codes = new Set(cities.map((c) => c.code));
    expect(routes.filter((r) => !codes.has(r.origin) || !codes.has(r.dest))).toEqual([]);
    expect(routes.filter((r) => r.origin === r.dest)).toEqual([]);
    expect(new Set(routes.map((r) => `${r.origin}-${r.dest}`)).size).toBe(routes.length);
  });

  /**
   * 둘러보기 목록의 **왕복 계약** (DESIGN.md 12장).
   *
   * 도착지를 안 말하면 갈 수 있는 곳을 목록으로 보여주고, 줄을 누르면 `"{출발지}에서
   * {도시} 항공권"` 이 발화로 되돌아온다. 그 문장에 들어가는 이름은 시드의 `name` 그대로다.
   *
   * ⚠️ **봇이 제 손으로 쓴 이름을 제가 못 알아듣는 일이 실제로 가능하다.** 별칭이 다른
   *    도시의 이름과 겹치면 `resolveEnd` 가 엉뚱한 곳을 집는다. 그러면 사용자는 누르기만
   *    했는데 "찾지 못했어요" 나 엉뚱한 노선을 받는다 — 목록 자체가 쓸모없어진다.
   */
  it('둘러보기가 만든 발화를 봇이 그대로 알아듣는다', () => {
    const text = sql('0014_v2_flight_batch_routes') + sql('0016_v2_flight_routes_nationwide');
    const routes = [...text.matchAll(/^ {4}\('([A-Z]{3})', '([A-Z]{3})', (\d+)\)/gm)].map((m) => ({
      origin: m[1],
      dest: m[2],
    }));
    const cityOf = (code: string) => cities.find((c) => c.code === code)!;

    // 목록에 오르는 쪽: 도시 이름이 그 도시로 되돌아와야 한다.
    const destMiss = [...new Set(routes.map((r) => r.dest))].flatMap((code) => {
      const back = resolveEnd(cityOf(code).name, META);
      return back?.city.code === code ? [] : [`${code} "${cityOf(code).name}" → ${back?.city.code ?? '못 찾음'}`];
    });
    expect(destMiss).toEqual([]);

    // 문장 앞에 붙는 쪽: 출발지는 도시 이름일 수도 공항 이름일 수도 있다 ("서울"·"인천").
    const originMiss = [...new Set(routes.map((r) => r.origin))].flatMap((code) =>
      [cityOf(code).name, ...airports.filter((a) => a.city_code === code).map((a) => a.name)].flatMap((label) => {
        const back = resolveEnd(label, META);
        return back?.city.code === code ? [] : [`"${label}" → ${back?.city.code ?? '못 찾음'} (기대 ${code})`];
      }),
    );
    expect(originMiss).toEqual([]);
  });

  it('실제 시드로 대표 발화가 풀린다', () => {
    expect(resolveEnd('인천', META)).toMatchObject({ city: { code: 'SEL' }, airport: { code: 'ICN' }, label: '인천' });
    expect(resolveEnd('서울', META)).toMatchObject({ city: { code: 'SEL' }, airport: null, searchAirport: 'ICN' });
    expect(resolveEnd('김포', META)).toMatchObject({ airport: { code: 'GMP' }, searchAirport: 'GMP' });
    expect(resolveEnd('오사카', META)).toMatchObject({ city: { code: 'OSA' }, searchAirport: 'KIX' });
    expect(resolveEnd('도쿄', META)).toMatchObject({ city: { code: 'TYO' }, searchAirport: 'NRT' });
    // v1 이 같은 공항으로 묶어둔 곳은 별칭이 됐다.
    expect(resolveEnd('교토', META)).toMatchObject({ city: { code: 'OSA' } });
    expect(resolveEnd('호이안', META)).toMatchObject({ city: { code: 'DAD' } });
    // v1 에 공항이 없던 곳 중 분명한 곳은 가까운 도시로 간다.
    expect(resolveEnd('하코네', META)).toMatchObject({ city: { code: 'TYO' } });
    expect(resolveEnd('인터라켄', META)).toMatchObject({ city: { code: 'ZRH' } });
    // 오타 교정.
    expect(resolveEnd('오사까', META)).toMatchObject({ city: { code: 'OSA' } });
    expect(resolveEnd('후쿠오까', META)).toMatchObject({ city: { code: 'FUK' } });
    // 0015 가 채운 지방 공항과 노선 도시.
    expect(resolveEnd('청주', META)).toMatchObject({ city: { code: 'CJJ' }, searchAirport: 'CJJ' });
    expect(resolveEnd('무안', META)).toMatchObject({ city: { code: 'MWX' } });
    expect(resolveEnd('사천', META)).toMatchObject({ city: { code: 'HIN' } });
    // 청두는 공항이 둘이 됐다 — 국제선이 간 톈푸로 나가야 한다.
    expect(resolveEnd('청두', META)).toMatchObject({ city: { code: 'CTU' }, searchAirport: 'TFU' });
    expect(resolveEnd('샤먼', META)).toMatchObject({ city: { code: 'XMN' } });
    expect(resolveEnd('디트로이트', META)).toMatchObject({ city: { code: 'DTT' }, searchAirport: 'DTW' });
  });
});
