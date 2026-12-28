import { textReply } from '../shared'

import { PLACE_EXAMPLE, placesReply, withPhoto } from './shared'

import type { ScenarioGroup } from '../types'

export const NORMAL: ScenarioGroup = {
  id: 'attraction-normal',
  label: '지역을 말했을 때',
  description:
    '카드에는 썸네일·이름·지역만 나간다. 설명·입장료 같은 나머지는 DB 에만 둔다. 한 번에 다섯 곳까지다.',
  cases: [
    {
      id: 'attraction-region',
      title: '지역과 종류를 다 말했다',
      utterance: '강릉 관광지 추천해줘',
      why: '강릉과 그 아래 지역에서 관광지와 바다를 함께 찾는다. 느낌을 말하지 않았으니 인기도가 높은 곳이 앞선다. 줄을 누르면 카카오맵이 열린다. 사진이 없는 곳은 그 줄만 글로 나간다.',
      reply: placesReply('강릉 관광지 추천', [
        withPhoto('경포해변', '강릉 경포'),
        withPhoto('오죽헌', '강릉 죽헌동'),
        withPhoto('안목해변', '강릉 안목'),
        withPhoto('하슬라아트월드', '강릉 강동면'),
        { title: '정동진 모래시계공원', description: '강릉 강동면' },
      ]),
    },
    {
      id: 'attraction-mood',
      title: '분위기와 동행을 말했다',
      utterance: '부모님이랑 가기 좋은 조용한 강릉 관광지',
      why: '"부모님"·"조용한"이 태그가 되어 점수를 가른다. 거르는 것이 아니라 순서를 바꾸는 것이라, 안 맞는 곳도 뒤에 나올 수 있다.',
      reply: placesReply('강릉 관광지 추천', [
        withPhoto('선교장', '강릉 운정동'),
        withPhoto('오죽헌', '강릉 죽헌동'),
        withPhoto('허균·허난설헌 기념공원', '강릉 초당동'),
        withPhoto('경포대', '강릉 저동'),
        { title: '강릉대도호부관아', description: '강릉 용강동' },
      ]),
    },
    {
      id: 'attraction-overseas',
      title: '해외',
      utterance: '오사카 관광지 추천해줘',
      why: '국내와 답하는 길이 같다. 누르면 카카오맵 대신 구글맵에서 이름과 지역으로 찾는다.',
      reply: placesReply('오사카 관광지 추천', [
        withPhoto('오사카성', '오사카 주오구'),
        withPhoto('도톤보리', '오사카 주오구'),
        withPhoto('츠텐카쿠', '오사카 나니와구'),
        withPhoto('시텐노지', '오사카 덴노지구'),
        withPhoto('우메다 스카이 빌딩', '오사카 기타구'),
      ]),
    },
    {
      id: 'attraction-auto',
      title: '검수 전 장소가 섞였다',
      utterance: '속초 관광지 추천해줘',
      why: '자동으로 등록해 아직 사람이 안 본 곳도 나오지만 점수가 10% 깎인다. 카드에는 표시하지 않는다. 검수에서 "아님"으로 둔 곳은 아예 안 나온다.',
      reply: placesReply('속초 관광지 추천', [
        withPhoto('영금정', '속초 동명동'),
        withPhoto('아바이마을', '속초 청호동'),
        withPhoto('속초등대전망대', '속초 영랑동'),
        { title: '외옹치 바다향기로', description: '속초 대포동' },
        { title: '상도문돌담마을', description: '속초 도문동' },
      ]),
    },
  ],
}

export const MISSING: ScenarioGroup = {
  id: 'attraction-missing',
  label: '뭔가 빠졌을 때',
  description: '되묻는 것은 지역 하나뿐이다. 종류를 안 말한 것은 되묻지 않고 넓게 찾는다.',
  cases: [
    {
      id: 'attraction-no-region',
      title: '지역이 없다',
      utterance: '관광지 추천해줘',
      why: '어디인지는 넘겨짚을 수 없어 되묻는다.',
      reply: textReply(`어느 지역을 찾으세요?\n${PLACE_EXAMPLE}`),
    },
    {
      id: 'attraction-no-category',
      title: '종류가 없다',
      utterance: '강릉 추천해줘',
      why: '숙소를 뺀 전부에서 찾고 머리글은 "장소"로 뭉친다. 숙소는 "호텔"·"숙소"라고 말했을 때만 나온다.',
      reply: placesReply('강릉 장소 추천', [
        withPhoto('경포해변', '강릉 안현동'),
        withPhoto('오죽헌', '강릉 죽헌동'),
        { title: '안목 바다 카페', description: '강릉 안목' },
        withPhoto('선교장', '강릉 운정동'),
        { title: '초당 순두부집', description: '강릉 초당동' },
      ]),
    },
  ],
}
