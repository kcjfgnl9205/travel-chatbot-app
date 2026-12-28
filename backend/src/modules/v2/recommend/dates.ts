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

/** 한국 기준 이번 달 `YYYY-MM`. */
export const seoulMonth = (now: Date = new Date()): string => seoulDate(now).slice(0, 7);

/**
 * 달만 말했을 때 → `YYYY-MM`. 연도를 안 말했으면 **이번 달부터 앞으로 12 달** 안에서 고른다
 * (12 월에 "1 월" 이면 내년 1 월, "12 월" 이면 이번 달). 연도를 말했으면 그대로 — 지난 달인지는
 * 부르는 쪽이 본다.
 */
export function resolveMonth(parts: { year?: number | null; month?: number | null }, today: string): string | null {
  const { month } = parts;
  if (!month || !Number.isInteger(month) || month < 1 || month > 12) return null;
  const mm = String(month).padStart(2, '0');
  if (parts.year) return `${parts.year}-${mm}`;
  const thisYear = Number(today.slice(0, 4));
  const candidate = `${thisYear}-${mm}`;
  return candidate >= today.slice(0, 7) ? candidate : `${thisYear + 1}-${mm}`;
}

/** `2027-01-12` → `2027-01`. */
export const monthOf = (iso: string): string => iso.slice(0, 7);

/** `2027-01` 에 달을 더한다. `addMonths('2026-12', 2)` → `2027-02`. */
export function addMonths(month: string, n: number): string {
  const total = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + n;
  const year = Math.floor(total / 12);
  const m = total - year * 12 + 1;
  return `${String(year).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
}

/** `2027-02` → `2027년 2월`. 카드에 찍는 말이다. */
export function monthLabel(month: string): string {
  return `${Number(month.slice(0, 4))}년 ${Number(month.slice(5, 7))}월`;
}

/**
 * 오늘 훑을 달의 자리(0 = 이번 달). **`span` 일에 한 바퀴 돈다.**
 *
 * 12 개월을 날마다 전부 받으면 노선 225 개 × 12 = 2,700 건이라 지금의 12 배다. 대신 하루에
 * 달 하나씩만 돌면 건수는 그대로고 12 일에 한 바퀴가 된다.
 *
 * 날짜에서 바로 뽑는다 — 어디까지 돌았는지 저장하지 않는다. 저장하면 배치가 하루 걸렀을 때
 * 그 자리에 멈춰 있고, 서버를 옮기거나 DB 를 비우면 순서가 어긋난다.
 *
 * ⚠️ 한 노선의 12 개 달은 **서로 다른 날 조회한 값**이다. 가장 묵은 달은 11 일 전 값이다.
 *    달끼리 견줄 때 그만큼의 오차가 깔린다 — 참고가라서 받아들이는 오차다.
 */
export function cycleOffset(now: Date = new Date(), span = 12): number {
  const day = Math.floor(Date.parse(`${seoulDate(now)}T00:00:00Z`) / 86_400_000);
  return ((day % span) + span) % span;
}

/**
 * 조회 시각(UTC) → `2027.01.06`. **한국 날짜로 바꿔서** 찍는다.
 *
 * `fetched_at` 은 UTC 이고 카드는 한국 사람이 본다. 그냥 자르면 아침 9시 이전에 모은
 * 가격이 하루 전 날짜로 보인다.
 */
export function seoulStamp(fetchedAt: string): string {
  return seoulDate(new Date(fetchedAt)).replace(/-/g, '.');
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** `2027-01-12` → `1/12(화)`. */
export function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${WEEKDAYS[d.getUTCDay()]})`;
}
