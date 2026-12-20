import { BadRequestException } from '@nestjs/common';

import { text } from '../../common/parse';
import { COUNTRY_TABLE, lookupCountry } from './country-table';

/**
 * 관리 화면의 나라 이름표와 나라 입력값 해석.
 *
 * 나라 자체는 DB(`places.country_code`)에 코드로 있다. 여기는 그 코드를 사람이 읽는
 * 이름으로 바꾸고, 사람이 친 이름을 코드로 되돌리는 일만 한다. **카톡 검색은 이 파일을
 * 쓰지 않는다** — 검색은 나라 사전(country-table.ts)만 본다.
 */

/**
 * `?country=` → 저장소 조건. 비면 undefined(안 거름), `none` 이면 null(나라 모름).
 *
 * 코드(`JP`)·한국어(`일본`·`북한`)·영문(`japan`)을 다 받는다 — 화면 이름표에 보인 이름은 다 된다.
 * 사전에 없는 나라라도 두 글자 코드면 그대로 쓴다(모델이 판정한 나라).
 * ⚠️ 알아볼 수 없는 값은 400 이다. 조용히 빈 목록을 주면 "그 나라엔 없다" 로 읽힌다.
 */
export function countryFilter(raw: string | undefined): string | null | undefined {
  const value = text(raw);
  if (!value) return undefined;
  if (value.toLowerCase() === 'none') return null;
  if (/^[a-z]{2}$/i.test(value)) return value.toUpperCase();
  const code = lookupCountry(value)?.code ?? NAME_TO_CODE.get(value.replace(/\s+/g, ''));
  if (!code) throw new BadRequestException(`나라를 알아볼 수 없다: ${raw} (JP·일본·japan·none)`);
  return code;
}

/**
 * 나라 코드 → 한국어 이름 (관리 화면 이름표).
 *
 * 순서가 셋이다.
 *   1. 나라 사전(COUNTRY_TABLE) — 카톡 검색이 쓰는 이름과 같게.
 *   2. 짧은 이름 — Intl 은 홍콩을 "홍콩(중국 특별행정구)" 로 길게 준다.
 *   3. Intl.DisplayNames — 그 밖의 모든 ISO 코드. 사전 밖의 도시는 모델이 나라 코드만
 *      붙여 넣어서(KP·PK·UA·SS …), 이게 없으면 화면에 코드가 그대로 보인다.
 *
 * ⚠️ 나라 사전에 이름을 더 넣어 해결하지 않는다. 거기 있으면 카톡 검색이 그 말을 **나라**로
 *    읽어 동작이 바뀐다(홍콩·싱가포르·몰타처럼 도시로 있는 곳은 그 도시 행이 죽는다).
 */
const SHORT_NAMES: Record<string, string> = { HK: '홍콩', MO: '마카오' };
const REGION_NAMES = new Intl.DisplayNames(['ko'], { type: 'region', fallback: 'code' });

function intlName(code: string): string | null {
  try {
    const name = REGION_NAMES.of(code);
    // 'ZZ' 는 "알려지지 않은 지역", 모르는 코드는 코드 그대로 돌아온다.
    return name && name !== code && code !== 'ZZ' ? name : null;
  } catch {
    return null; // 두 글자가 아니면 RangeError
  }
}

/** 나라 코드 → 한국어 이름. 끝내 모르면 코드 그대로, 코드가 없으면 '나라 미상'. */
export function countryName(code: string | null | undefined): string {
  if (!code) return '나라 미상';
  return COUNTRY_TABLE.find((c) => c.code === code)?.nameKo ?? SHORT_NAMES[code] ?? intlName(code) ?? code;
}

/**
 * 도시의 나라를 **고칠 때** 받는 값. `countryFilter` 보다 엄격하다 — 이름표가 있는 나라만.
 *
 * `null`·`none`·빈 값은 "나라 미상으로 되돌림" 이다. 두 글자라도 이름이 없는 코드(XX)는
 * 400 이다 — 필터에서는 모델이 붙인 코드를 찾을 수 있어야 하지만, 사람이 새로 넣는 값은
 * 실제로 있는 나라여야 한다.
 */
export function parseCountry(raw: string | null | undefined): string | null {
  const value = text(raw);
  if (!value || value.toLowerCase() === 'none') return null;
  const upper = value.toUpperCase();
  const code = /^[A-Z]{2}$/.test(upper)
    ? upper
    : (lookupCountry(value)?.code ?? NAME_TO_CODE.get(value.replace(/\s+/g, '')));
  if (!code || countryName(code) === code) {
    throw new BadRequestException(`실제 나라 코드나 이름이어야 한다: ${raw} (VN·베트남·vietnam, 비우려면 null)`);
  }
  return code;
}

/** 화면에 보이는 이름 → 코드. 이름표에 보인 대로 쳐도 찾히게 ("북한" → KP). */
const NAME_TO_CODE: ReadonlyMap<string, string> = (() => {
  const map = new Map<string, string>();
  const A = 'A'.charCodeAt(0);
  for (let i = 0; i < 26 * 26; i++) {
    const code = String.fromCharCode(A + Math.floor(i / 26), A + (i % 26));
    const name = countryName(code);
    if (name !== code) map.set(name.replace(/\s+/g, ''), code);
  }
  return map;
})();
