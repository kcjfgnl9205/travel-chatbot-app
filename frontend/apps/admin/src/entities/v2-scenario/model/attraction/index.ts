import { FACILITY, NEARBY } from './conditions'
import { EMPTY, NOT_YET } from './empty'
import { MISSING, NORMAL } from './normal'

import type { ScenarioGroup } from '../types'

/**
 * 관광지 발화 사례. 설계서 18-2 장과 서버 응답 문구(`v2/kakao/cards.ts`)를 옮긴 것이다.
 *
 * ⚠️ **실제로 돌린 결과가 아니라 문서다.** 장소와 순서는 예시고, 봇의 문구를 고치면
 * 여기도 같이 고쳐야 한다.
 */
export const ATTRACTION_SCENARIOS: ScenarioGroup[] = [
  NORMAL,
  MISSING,
  NEARBY,
  FACILITY,
  EMPTY,
  NOT_YET,
]
