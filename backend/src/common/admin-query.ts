import { BadRequestException, ServiceUnavailableException, applyDecorators } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';

/**
 * 관리 API 가 같이 쓰는 입력·출력 규칙 — 기간(서울 날짜), 열거값 검사, 비율, DB 실패.
 *
 * 통계(analytics)와 관광지(attractions/stats)가 **같은 규칙**이어야 화면이 같은 날짜
 * 선택기를 두 탭에 쓸 수 있다.
 */

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 한 번에 고를 수 있는 가장 긴 기간. 넘기면 집계가 테이블을 통째로 훑는다. */
const MAX_DAYS = 366;

/** 기간을 받는 경로마다 붙는 스웨거 설명. */
export const Period = () =>
  applyDecorators(
    ApiQuery({ name: 'from', required: false, description: '서울 날짜 (포함). 기본: to 의 6일 전', example: '2026-12-13' }),
    ApiQuery({ name: 'to', required: false, description: '서울 날짜 (포함). 기본: 오늘', example: '2026-12-19' }),
  );

/**
 * 서울 날짜 두 개 → UTC 반열린 구간 + 그 사이의 날짜 목록.
 *
 * ⚠️ `to` 는 **포함**이다. 관리 화면에서 "12월 19일까지" 를 고르면 19일 밤까지 들어가야
 *    한다 — 그래서 UTC 끝은 to 다음 날 서울 자정이다.
 *
 * - `utc`   : DATETIME(UTC) 칸을 자를 때 (`created_at >= from AND < to`)
 * - `label` : 서울 날짜 문자열. DATE(서울 날짜) 칸을 자를 때도 이걸 쓴다 (`day BETWEEN`)
 * - `days`  : 그 사이의 모든 날 — 빈 날을 0 으로 채울 때
 */
export function rangeOf(from?: string, to?: string, now = new Date()) {
  const today = kstDay(now);
  const end = to ? parseDay(to, 'to') : today;
  const start = from ? parseDay(from, 'from') : end - 6 * DAY_MS;
  if (start > end) throw new BadRequestException('from 이 to 보다 늦다');
  const count = (end - start) / DAY_MS + 1;
  if (count > MAX_DAYS) throw new BadRequestException(`기간은 ${MAX_DAYS}일까지다`);

  const days = Array.from({ length: count }, (_, i) => isoDay(start + i * DAY_MS));
  const utc = {
    from: new Date(start - KST_OFFSET_MS),
    to: new Date(end + DAY_MS - KST_OFFSET_MS),
  };
  return { utc, days, label: { from: days[0], to: days[days.length - 1] } };
}

/** 서울 날짜의 자정을 "UTC 자정인 척" 한 ms. 날짜 산수만 하려고 쓴다. */
function kstDay(at: Date): number {
  const shifted = at.getTime() + KST_OFFSET_MS;
  return shifted - (shifted % DAY_MS);
}

function parseDay(raw: string, name: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  const ms = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  // Date.UTC 는 2월 30일을 3월 2일로 넘겨버린다. 되돌려 보아 같은지로 거른다.
  if (!m || isoDay(ms) !== raw.trim()) {
    throw new BadRequestException(`${name} 는 YYYY-MM-DD 여야 한다: ${raw}`);
  }
  return ms;
}

function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** 정해진 값 중 하나. 비면 undefined, 모르는 값은 400 — 빈 결과로 조용히 넘기지 않는다. */
export function oneOf<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  name: string,
): T | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new BadRequestException(`${name} 는 ${allowed.join(' | ')} 중 하나다: ${raw}`);
  }
  return value as T;
}

/** 퍼센트, 소수 첫째 자리. 분모가 0 이면 0. 화면마다 반올림이 갈리지 않게 서버에서 한다. */
export function ratio(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 1000) / 10 : 0;
}

/**
 * 레포지토리의 null 은 **DB 를 못 쓴다**는 뜻이다(꺼져 있거나 쿼리 실패).
 * 빈 결과는 빈 배열로 온다 — 0 으로 그려서 "아무도 안 썼다" 로 오해하게 두지 않는다.
 */
export function need<T>(value: T | null): T {
  if (value === null) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
  return value;
}
