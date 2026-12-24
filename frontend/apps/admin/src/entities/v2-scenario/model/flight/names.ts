import { AFFILIATE_NOTICE, cardReply, textReply } from './shared'

import type { ScenarioGroup } from '../types'

const OSAKA_LINES = [
  '날짜 미정 왕복 · 성인 1명',
  '2027년 1월 왕복 3박 기준 1인 예상 최저가 318,400원',
  AFFILIATE_NOTICE,
]

export const NAMES: ScenarioGroup = {
  id: 'flight-names',
  label: '이름이 이상할 때',
  description:
    '공항 이름 → 항공 도시 이름 → 지역 → 오타 교정 차례로 찾는다. 교정이 맨 뒤인 것은, 앞의 셋은 등록된 이름이고 교정은 짐작이라 짐작이 등록된 이름을 이기면 안 되기 때문이다.',
  cases: [
    {
      id: 'typo-ok',
      title: '오타지만 고쳐 읽는다',
      utterance: '오사까 항공권',
      why: '자모로 재서 거리 1 이다(ㅋ↔ㄲ). "싱가폴"·"블라디보스톡크"·"서올"도 같은 길로 걸린다.',
      reply: cardReply({ title: '서울 → 오사카', lines: OSAKA_LINES }),
    },
    {
      id: 'typo-give-up',
      title: '오타인데 고치기를 포기한다',
      utterance: '하오이 항공권',
      why: '"하노이"와도 "하와이"와도 자모 1 이라 둘 중 하나로 찍으면 엉뚱한 나라로 가는 링크를 준다. 가까운 이름이 둘이면 포기한다.',
      reply: textReply(
        '도착지(하오이)에 맞는 도시나 공항을 찾지 못했어요. 도시나 공항 이름으로 다시 알려주세요.',
      ),
    },
    {
      id: 'not-a-flight-city',
      title: '비행기로 가는 곳이 아니다',
      utterance: '서울에서 거제도 항공권',
      why: '거제도는 시드에서 뺐다. 지역 표에는 있어도 항공 도시가 아니면 못 찾는다.',
      reply: textReply(
        '도착지(거제도)에 맞는 도시나 공항을 찾지 못했어요. 도시나 공항 이름으로 다시 알려주세요.',
      ),
    },
    {
      id: 'region-not-linked',
      title: '지역은 있는데 항공 도시와 안 이어져 있다',
      utterance: '강릉에서 오사카 항공권',
      why: '강릉은 지역 표에 있지만 항공 도시가 아니다. 둘을 잇는 칸이 항공 도시의 "연결할 지역"인데, 비어 있으면 지역 이름으로는 못 찾는다.',
      reply: textReply(
        '출발지(강릉)에 맞는 도시나 공항을 찾지 못했어요. 도시나 공항 이름으로 다시 알려주세요.',
      ),
    },
  ],
}
