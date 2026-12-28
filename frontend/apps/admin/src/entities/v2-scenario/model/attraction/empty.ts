import { textReply } from '../shared'

import { FILLING, PLACE_EXAMPLE, placesReply } from './shared'

import type { ScenarioGroup } from '../types'

export const EMPTY: ScenarioGroup = {
  id: 'attraction-empty',
  label: '자료가 모자랄 때',
  description:
    '다섯 곳이 안 되면 있는 만큼 답하고 뒤에서 채운다. 카카오에는 답을 한 번만 보낼 수 있어 다음 질문부터 나온다. 발화 테스트에서는 채우지 않으므로 "더 찾아보고 있어요"가 안 붙는다.',
  cases: [
    {
      id: 'attraction-few',
      title: '몇 곳만 있다',
      utterance: '영월 관광지 추천해줘',
      reply: placesReply(
        '영월 관광지 추천',
        [
          { title: '청령포', description: '영월 남면' },
          { title: '장릉', description: '영월 영월읍' },
        ],
        [FILLING],
      ),
    },
    {
      id: 'attraction-none-filling',
      title: '하나도 없지만 채울 수 있다',
      utterance: '정선 관광지 추천해줘',
      why: '다른 지역을 권하지 않는다. 잠시 뒤 같은 질문에 답이 나온다.',
      reply: textReply(`정선에서 관광지를 아직 찾지 못했어요. ${FILLING}`),
    },
    {
      id: 'attraction-none',
      title: '하나도 없고 채울 수도 없다',
      utterance: '강원도 바다 추천해줘',
      why: '채우기는 도시·구역에서만 돈다. 도·나라처럼 넓은 지역은 채우지 않는다.',
      reply: textReply('강원에서 바다를 아직 찾지 못했어요. 다른 지역이나 종류로 물어봐 주세요.'),
    },
    {
      id: 'attraction-unknown-region',
      title: '모르는 지역이다',
      utterance: '제주시내 관광지',
      why: '지역 표의 이름과 별칭에 없으면 찾지 않는다. 지역의 "별칭"에 넣으면 알아듣는다.',
      reply: textReply("'제주시내' 지역은 아직 준비되지 않았어요. 다른 지역으로 물어봐 주세요."),
    },
  ],
}

export const NOT_YET: ScenarioGroup = {
  id: 'attraction-not-yet',
  label: '아직 못 하는 것',
  description: '알아듣지만 만들지 않은 기능이다. 못 한다고 말하고 할 수 있는 것을 알려 준다.',
  cases: [
    {
      id: 'attraction-course',
      title: '여행 코스',
      utterance: '강릉 1박 2일 코스 짜줘',
      reply: textReply(
        `여행 코스 추천은 준비 중이에요. 지금은 장소 추천과 항공권 검색을 도와드릴 수 있어요.\n${PLACE_EXAMPLE}`,
      ),
    },
    {
      id: 'attraction-destination',
      title: '여행지 고르기',
      utterance: '겨울에 어디로 여행 가면 좋아?',
      reply: textReply(
        `여행지 추천은 준비 중이에요. 지금은 장소 추천과 항공권 검색을 도와드릴 수 있어요.\n${PLACE_EXAMPLE}`,
      ),
    },
  ],
}
