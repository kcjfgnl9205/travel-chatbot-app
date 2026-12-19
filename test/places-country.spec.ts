import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { countryName } from '../src/modules/attraction/attraction-admin.controller';
import { CITY_TABLE } from '../src/modules/places/city-table';

/**
 * 도시 사전의 나라 ↔ 0006 마이그레이션.
 *
 * 관리 화면의 나라 → 도시 고르기는 `places.country_code` 로 묶는다. 사전 경로로 들어온
 * 옛 행은 그 칸이 비어 있었고 0006 이 사전 값으로 채웠다. 둘이 갈리면 같은 도시가
 * 새로 등록될 때(사전 값)와 옛 행(0006 값)의 나라가 달라진다.
 */
describe('도시 사전의 나라', () => {
  it('사전의 모든 도시에 나라가 있고, 두 글자 대문자다', () => {
    const missing = CITY_TABLE.filter((c) => !c.country || !/^[A-Z]{2}$/.test(c.country));
    expect(missing.map((c) => c.slug)).toEqual([]);
  });

  it('0006 이 사전과 같은 나라를 채운다', () => {
    const sql = readFileSync(join(__dirname, '../db/mysql/0006_places_country_backfill.sql'), 'utf8');
    const filled = new Map<string, string>();
    for (const m of sql.matchAll(/country_code = '(\w+)' where kind = 'city'[^;]*slug in \(([^)]*)\)/g)) {
      for (const slug of m[2].matchAll(/'([^']+)'/g)) {
        expect(filled.has(slug[1])).toBe(false);
        filled.set(slug[1], m[1]);
      }
    }
    expect(Object.fromEntries(filled)).toEqual(
      Object.fromEntries(CITY_TABLE.map((c) => [c.slug, c.country])),
    );
  });

  it('관리 화면에 나갈 나라 이름이 전부 있다 — 코드가 그대로 보이지 않는다', () => {
    const codes = [...new Set(CITY_TABLE.map((c) => c.country!))];
    expect(codes.filter((code) => countryName(code) === code)).toEqual([]);
  });
});
