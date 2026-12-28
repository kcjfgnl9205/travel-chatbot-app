/** 서버가 주는 코드를 화면 글자로. 사전에 없는 값은 키 그대로 보여 준다. */

export const VERIFY_STATUS_LABELS: Record<string, string> = {
  VERIFIED: '확인함',
  AUTO: '검수 전',
  REJECTED: '아님',
}

export const STAY_TYPE_LABELS: Record<string, string> = {
  HOTEL: '호텔',
  RESORT: '리조트',
  PENSION: '펜션',
  GUESTHOUSE: '게스트하우스',
  HANOK: '한옥',
}

export const ATTRACTION_TYPE_LABELS: Record<string, string> = {
  NATURE: '자연',
  HISTORY: '역사',
  MUSEUM: '박물관·미술관',
  THEMEPARK: '테마파크',
  VIEWPOINT: '전망',
  ETC: '그 밖',
}

export const FACILITY_STATUS_LABELS: Record<string, string> = {
  YES: '있음',
  NO: '없음',
  UNKNOWN: '모름',
}

/** 태그를 누가 붙였나. MANUAL 은 AI 로 다시 생성해도 살아남는다. */
export const TAG_SOURCE_LABELS: Record<string, string> = {
  LLM: 'AI',
  MANUAL: '사람',
  API: '출처',
}

/** 0=일 … 6=토. 서버 `dayOfWeek` 와 같은 차례다. */
export const DAY_LABELS = ['일', '월', '화', '수', '목', '금', '토'] as const

/** 검수 전 자료는 추천 점수가 깎이고 카드에 "방문 전 확인" 이 붙는다 — 눈에 띄게 둔다. */
export function verifyTone(status: string): 'neutral' | 'success' | 'warning' | 'danger' {
  if (status === 'VERIFIED') return 'success'
  if (status === 'AUTO') return 'warning'
  if (status === 'REJECTED') return 'danger'
  return 'neutral'
}
