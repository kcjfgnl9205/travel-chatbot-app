import { seoulDate } from '../../flight/search-url';

/**
 * 날짜는 LLM 이 아니라 코드가 정한다 (DESIGN.md 7장 — "연도와 돌아오는 날짜는 코드가 계산").
 * LLM 은 사용자가 말한 월·일만 옮겨 적는다.
 */

/** 한국 기준 오늘 `YYYY-MM-DD`. */
export const seoulToday = (now: Date = new Date()): string => seoulDate(now);

/**
 * 월·일(·연) → `YYYY-MM-DD`. 연도가 없으면 **오늘 이후 가장 가까운 날**이다.
 *
 * 없는 날짜(2월 30일)면 null — 고쳐 주지 않는다. 사용자가 말한 적 없는 날짜로
 * 검색된 링크가 나가는 것보다 되묻는 편이 낫다 (v1 trip-params 와 같은 판단).
 */
export function resolveDate(
  parts: { year?: number | null; month?: number | null; day?: number | null },
  today: string,
): string | null {
  const { month, day } = parts;
  if (!month || !day) return null;
  if (parts.year) return valid(parts.year, month, day);

  const thisYear = Number(today.slice(0, 4));
  const candidate = valid(thisYear, month, day);
  if (candidate && candidate >= today) return candidate;
  return valid(thisYear + 1, month, day);
}

function valid(year: number, month: number, day: number): string | null {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
  return d.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** `2027-01-12` → `1/12(화)`. */
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}
