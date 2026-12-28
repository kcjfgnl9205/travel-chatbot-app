import { UNCONFIRMED, WIDENED, placesReply, withPhoto } from './shared'

import type { ScenarioGroup } from '../types'

export const NEARBY: ScenarioGroup = {
  id: 'attraction-nearby',
  label: '"거기 근처"',
  description:
    '직전에 추천한 장소를 기준으로 2km 안에서 찾는다. 다섯 곳이 안 되면 5km 로 한 번 넓힌다. 거리는 이때만 적는다.',
  cases: [
    {
      id: 'attraction-near',
      title: '2km 안에 다섯 곳이 있다',
      utterance: '오죽헌 근처 관광지',
      why: '바로 앞 답에 오죽헌이 있었을 때다. 가까운 순서가 아니라 점수 순서로 줄 세운다.',
      reply: placesReply('오죽헌 근처 관광지', [
        withPhoto('선교장', '1.4km · 강릉 운정동'),
        withPhoto('경포대', '1.9km · 강릉 저동'),
        { title: '강릉시립박물관', description: '120m · 강릉 죽헌동' },
        { title: '강릉예술창작인촌', description: '260m · 강릉 죽헌동' },
        { title: '김시습기념관', description: '1.6km · 강릉 운정동' },
      ]),
    },
    {
      id: 'attraction-near-wide',
      title: '모자라서 5km 로 넓혔다',
      utterance: '거기 근처 관광지',
      why: '직전 답의 첫 장소가 정동진이었을 때다. 넓혔다는 것을 카드 밑에 밝힌다.',
      reply: placesReply(
        '정동진 근처 관광지',
        [
          withPhoto('하슬라아트월드', '3.1km · 강릉 강동면'),
          { title: '정동진 모래시계공원', description: '640m · 강릉 강동면' },
          { title: '정동심곡 바다부채길', description: '2.2km · 강릉 강동면' },
        ],
        [WIDENED],
      ),
    },
  ],
}

export const FACILITY: ScenarioGroup = {
  id: 'attraction-facility',
  label: '시설을 말했을 때',
  description:
    '시설이 "없음"으로 적힌 곳은 뺀다. 아직 확인 안 된 곳은 빼지 않고 뒤로 미룬 다음 그렇다고 적는다.',
  cases: [
    {
      id: 'attraction-parking',
      title: '확인 안 된 곳이 섞였다',
      utterance: '주차 되는 강릉 관광지',
      why: '적지 않으면 다섯 곳 모두 주차가 되는 줄 안다.',
      reply: placesReply(
        '강릉 관광지 추천',
        [
          withPhoto('오죽헌', '강릉 죽헌동'),
          withPhoto('하슬라아트월드', '강릉 강동면'),
          withPhoto('선교장', '강릉 운정동'),
          withPhoto('경포대', '주차 확인 필요 · 강릉 저동'),
          { title: '강릉대도호부관아', description: '주차 확인 필요 · 강릉 용강동' },
        ],
        [UNCONFIRMED],
      ),
    },
  ],
}
