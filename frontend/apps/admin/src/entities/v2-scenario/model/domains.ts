import { ATTRACTION_SCENARIOS } from './attraction'
import { FLIGHT_SCENARIOS } from './flight'

import type { ScenarioGroup } from './types'

/** 발화 사례를 나누는 분야. 봇이 답하는 분야가 늘면 여기에 한 줄 더한다. */
export interface ScenarioDomain {
  /** 주소(`?tab=`)에 남는 값 */
  value: 'flight' | 'hotel' | 'attraction'
  label: string
  description: string
  /** 비어 있으면 화면이 "준비 중" 으로 보여 준다. */
  groups: ScenarioGroup[]
}

export const SCENARIO_DOMAINS: ScenarioDomain[] = [
  {
    value: 'flight',
    label: '항공권',
    description:
      '사용자가 이렇게 말하면 봇이 이렇게 답한다. 설계서 18-1장과 서버 응답 문구를 옮긴 것이라 실제로 돌린 결과는 아니다.',
    groups: FLIGHT_SCENARIOS,
  },
  { value: 'hotel', label: '호텔', description: '', groups: [] },
  {
    value: 'attraction',
    label: '관광지',
    description:
      '사용자가 이렇게 말하면 봇이 이렇게 답한다. 설계서 18-2장과 서버 응답 문구를 옮긴 것이라 실제로 돌린 결과는 아니다. 장소와 순서는 예시다.',
    groups: ATTRACTION_SCENARIOS,
  },
]
