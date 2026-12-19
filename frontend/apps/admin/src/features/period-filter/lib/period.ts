/**
 * 통계 API 는 날짜를 **서울 기준 `YYYY-MM-DD`** 로 받는다. 브라우저 시간대와 무관하게
 * 서울 날짜로 계산해야 자정 근처에 하루가 어긋나지 않는다.
 */

const DAY_MS = 24 * 60 * 60 * 1000

// en-CA 로케일이 `YYYY-MM-DD` 모양으로 날짜를 내준다.
const seoulDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

export function seoulToday(now: Date = new Date()): string {
  return seoulDate.format(now)
}

/** `YYYY-MM-DD` 를 `days` 만큼 옮긴다(음수면 과거). 날짜만 다루므로 UTC 로 계산한다. */
export function shiftDays(date: string, days: number): string {
  const shifted = new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
  return shifted.toISOString().slice(0, 10)
}

/** 오늘을 포함한 최근 `days` 일 */
export function recentRange(days: number, today: string): { from: string; to: string } {
  return { from: shiftDays(today, -(days - 1)), to: today }
}
