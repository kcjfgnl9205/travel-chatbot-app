/**
 * 화면 표시용 숫자·날짜 포맷. 값이 없을 때(`null`/`undefined`/NaN)는 표 칸이 비지 않게
 * 대시(`—`)를 돌려준다. 로케일·시간대는 기본값만 정하고 호출부가 바꿀 수 있다.
 */

const EMPTY = '—'

function isMissing(value: number | null | undefined): value is null | undefined {
  return value === null || value === undefined || Number.isNaN(value)
}

/** `1234.5` → `1,234.5` */
export function formatNumber(
  value: number | null | undefined,
  options: Intl.NumberFormatOptions = { maximumFractionDigits: 1 },
  locale = 'ko-KR',
): string {
  return isMissing(value) ? EMPTY : new Intl.NumberFormat(locale, options).format(value)
}

/** 이미 백분율인 값(`12.345`)을 `12.3%` 로. 0~1 비율이 아니다. */
export function formatPercent(value: number | null | undefined, digits = 1): string {
  return isMissing(value) ? EMPTY : `${value.toFixed(digits)}%`
}

/** ISO 시각 → `2026. 12. 19. 14:05` (기본 서울 시간) */
export function formatDateTime(
  value: string | null | undefined,
  { locale = 'ko-KR', timeZone = 'Asia/Seoul' }: { locale?: string; timeZone?: string } = {},
): string {
  if (!value) return EMPTY
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return EMPTY
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone,
  }).format(date)
}
