import { CHEAPEST } from './cheapest'
import { DATES, EMPTY_DB, HIDDEN } from './edges'
import { MISSING } from './missing'
import { NAMES } from './names'
import { NORMAL } from './normal'

import type { ScenarioGroup } from '../types'

/**
 * 항공권 발화 사례. 설계서 18-1 장과 서버 응답 문구(`v2/kakao/cards.ts`)를 옮긴 것이다.
 *
 * ⚠️ **실제로 돌린 결과가 아니라 문서다.** 봇을 고치면 여기도 같이 고쳐야 한다.
 * 지금 서버가 정말 이렇게 답하는지는 발화 테스트 화면에서 확인한다.
 */
export const FLIGHT_SCENARIOS: ScenarioGroup[] = [
  NORMAL,
  CHEAPEST,
  MISSING,
  NAMES,
  DATES,
  HIDDEN,
  EMPTY_DB,
]
