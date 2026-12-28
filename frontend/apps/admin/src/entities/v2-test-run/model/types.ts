import type { components, paths } from '@/shared/api'

type Schemas = components['schemas']

/** 발화 테스트 묶음. 같은 세션의 앞 발화가 다음 발화의 "이전 대화" 가 된다. */
export type TestSession = Schemas['V2TestSessionDto']

/** 발화 한 번의 실행 결과. 카카오와 같은 코드를 타고 과정을 남긴다. */
export type TestRun = Schemas['V2TestRunDto']

export type TestRunsQuery = NonNullable<
  paths['/api/v2/admin/test-runs']['get']['parameters']['query']
>
export type TestSessionsQuery = NonNullable<
  paths['/api/v2/admin/test-sessions']['get']['parameters']['query']
>

/**
 * `parsedQuery`·`trace` 는 명세에 "아무 모양이나 되는 객체" 로만 적혀 있다
 * (서버가 `@ApiProperty({ type: 'object' })` 로 연 칸이다). 그래서 **화면이 읽는 칸만**
 * 여기에 적어 둔다 — 설계서 17장 "관리 화면 발화 테스트" 표와 서버
 * `AnswerTrace`·`ParsedQuery` 가 원본이다. 서버가 칸을 늘려도 여기는 깨지지 않는다.
 */
export interface ParsedQuery {
  intent: string
  rewrittenQuery: string
  country: string | null
  region: string | null
  categories: string[]
  companion: string | null
  requiredFacilities: string[]
  explicitTags: string[]
  inferredTags: string[]
  nights: number | null
  days: number | null
  adults: number | null
  referencePlaceIds: number[]
  missing: string[]
}

/** 점수순 후보 한 줄. `picked` 가 카드에 나간 곳이다. */
export interface RankedTrace {
  id: number
  name: string
  category: string
  score: number
  /** 후보 안에서 0~1 로 편 유사도. 임베딩이 없으면 0. */
  similarity: number
  rawSimilarity: number | null
  tagScore: number
  popularity: number
  /** 검수 전 자료 */
  auto: boolean
  meters: number | null
  unconfirmed: string[]
  matchedTags: Record<string, number>
  picked: boolean
}

export interface PlaceSearchTrace {
  mode: 'region' | 'nearby'
  regionIds: number[]
  categories: string[]
  embedding: 'used' | 'disabled' | 'failed' | 'skipped'
  candidateCount: number
  excludedByFacility: { id: number; name: string; facilities: string[] }[]
  wantedTags: Record<string, number>
  ranked: RankedTrace[]
}

export interface TraceLink {
  kind: string
  placeId: number | null
  merchant: string | null
  sourceUrl: string
  label?: string
}

export interface AnswerTrace {
  /** 어디서 끝났나 */
  stage: string
  region: { id: number; name: string; level: string } | null
  center: { id: number; name: string } | null
  radiusM: number | null
  search: PlaceSearchTrace | null
  flight: {
    origin: string
    originAirport: string | null
    destination: string
    destinationAirport: string | null
    departDate: string
    returnDate: string | null
    price: { perAdult: number; currency: string; fetchedAt: string } | null
    priceHidden: string[]
  } | null
  history?: { role: 'USER' | 'ASSISTANT'; content: string }[]
  recentPlaces?: { id: number; name: string }[]
  links?: TraceLink[]
}
