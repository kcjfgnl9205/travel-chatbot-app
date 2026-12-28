/** 질의 분석 결과 (DESIGN.md 7장 "출력"). 코드가 다듬은 뒤의 모양이다. */

export const INTENTS = [
  'PLACE_RECOMMEND',
  'COURSE_RECOMMEND',
  'DESTINATION_RECOMMEND',
  'FLIGHT_SEARCH',
  'GENERAL_CHAT',
] as const;
export type Intent = (typeof INTENTS)[number];

export interface DateParts {
  year: number | null;
  month: number | null;
  day: number | null;
}

/** "해외 최저가" · "국내 항공권" — 도착지 대신 말한 범위. 출발지 나라를 기준으로 가른다. */
export const FLIGHT_AREAS = ['OVERSEAS', 'DOMESTIC'] as const;
export type FlightArea = (typeof FLIGHT_AREAS)[number];

export interface FlightQuery {
  origin: string | null;
  destination: string | null;
  departYear: number | null;
  departMonth: number | null;
  departDay: number | null;
  oneWay: boolean;
  adults: number;
  children: number;
  infants: number;
  /** 직항만·비즈니스석·아침 출발 같은 조건. 있으면 예상가를 숨긴다 (12장). */
  extraConditions: string[];
  /**
   * "1월 비행기 가장 싼 곳" — 노선이 아니라 **어디가 싼지**를 물었다. 도착지가 없어도
   * 되묻지 않고 그 달 최저가 노선을 고른다 (DESIGN.md 12장 "최저가 노선").
   */
  cheapest: boolean;
  /** 도착지 대신 "해외" · "국내" 를 말했다. 최저가 노선을 그 범위에서만 고른다. */
  area: FlightArea | null;
}

export interface ParsedQuery {
  intent: Intent;
  rewrittenQuery: string;
  country: string | null;
  region: string | null;
  categories: string[];
  companion: string | null;
  requiredFacilities: string[];
  explicitTags: string[];
  inferredTags: string[];
  nights: number | null;
  days: number | null;
  /**
   * 여행 시작일 (숙소 체크인). 설계서 7장 출력에 더한 칸이다 — 숙소 예약 링크에
   * 날짜를 붙이려면 필요하다. 항공권은 `flight.depart*` 를 쓴다.
   */
  startDate: DateParts;
  /** 인원 (성인). 숙소 예약 링크에 붙인다. 모르면 null. */
  adults: number | null;
  referencePlaceIds: number[];
  flight: FlightQuery | null;
  /** 되물어야 할 것. LLM 답을 믿지 않고 코드가 다시 정한다 (`missingOf`). */
  missing: MissingField[];
}

export type MissingField =
  | 'region'
  | 'flight.origin'
  | 'flight.destination'
  | 'flight.nights';

/** 분석기에 넘기는 직전 추천 장소. "거기 근처" 의 "거기" 후보다. */
export interface RecentPlace {
  id: number;
  name: string;
}

export interface ChatTurn {
  role: 'USER' | 'ASSISTANT';
  content: string;
}
