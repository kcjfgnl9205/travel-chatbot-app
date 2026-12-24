import { AFFILIATE_NOTICE, FLIGHT_EXAMPLE, cardReply, textReply } from './shared'

import type { ScenarioGroup } from '../types'

/** 둘러보기 한 장에 다섯 줄까지다(`MAX_LIST_ITEMS`). 두 장이면 열 곳. */
const BROWSE_FIRST = [
  { title: '오사카', description: '2027년 1월 318,400원~', messageText: '인천에서 오사카 항공권' },
  { title: '도쿄', description: '2027년 1월 287,000원~', messageText: '인천에서 도쿄 항공권' },
  {
    title: '후쿠오카',
    description: '2027년 1월 192,500원~',
    messageText: '인천에서 후쿠오카 항공권',
  },
  { title: '다낭', description: '2027년 2월 425,000원~', messageText: '인천에서 다낭 항공권' },
  // 아직 안 모은 노선. 빼면 그 도시행이 아예 없는 것처럼 보여 이름만 남긴다.
  { title: '방콕', messageText: '인천에서 방콕 항공권' },
]

const BROWSE_SECOND = [
  {
    title: '타이베이',
    description: '2027년 1월 243,000원~',
    messageText: '인천에서 타이베이 항공권',
  },
  { title: '홍콩', description: '2027년 2월 398,000원~', messageText: '인천에서 홍콩 항공권' },
  {
    title: '싱가포르',
    description: '2027년 2월 512,000원~',
    messageText: '인천에서 싱가포르 항공권',
  },
  { title: '괌', description: '2027년 3월 605,000원~', messageText: '인천에서 괌 항공권' },
  { title: '세부', messageText: '인천에서 세부 항공권' },
]

export const MISSING: ScenarioGroup = {
  id: 'flight-missing',
  label: '뭔가 빠졌을 때',
  description:
    '되묻는 길이 하나뿐이다 — 출발지는 넘겨짚고, 도착지는 목록으로 받는다. 되물으면 한 번 더 오가야 하고 그 사이에 떠나는 사람이 많다.',
  cases: [
    {
      id: 'no-origin',
      title: '출발지가 없다',
      utterance: '오사카 가는 비행기',
      why: '안 말하면 서울로 친다. 되묻지 않는다 — 어디서 떠나는지는 넘겨짚을 수 있다.',
      reply: cardReply({
        title: '서울 → 오사카',
        lines: [
          '날짜 미정 왕복 · 성인 1명',
          '2027년 1월 왕복 3박 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'no-dest',
      title: '도착지가 없다 — 둘러보기',
      utterance: '인천에서 출발하는 항공권',
      why: '배치 노선에서 그 출발지의 노선을 우선순위 순으로 열 곳 보여 준다. 줄을 누르면 그 문장이 사용자 발화로 다시 들어온다.',
      reply: [
        { kind: 'listCard', header: '인천에서 어디로 갈까요?', items: BROWSE_FIRST },
        { kind: 'listCard', header: '인천 출발 — 이런 곳도 있어요', items: BROWSE_SECOND },
        { kind: 'mention' },
      ],
    },
    {
      id: 'no-both',
      title: '출발지·도착지가 둘 다 없다',
      utterance: '항공권 알아봐줘',
      why: '여기서만 되묻는다. 어디로 갈지까지는 넘겨짚을 수 없어 보여 줄 목록조차 고를 수 없다.',
      reply: textReply(`항공권을 찾으려면 출발지, 도착지를 알려주세요.\n${FLIGHT_EXAMPLE}`),
    },
    {
      id: 'no-nights',
      title: '날짜는 말했는데 박수가 없다',
      utterance: '인천에서 오사카 1월 12일',
      why: '박수는 날짜를 말했을 때만 묻는다 — 그때만 돌아오는 날을 링크에 넣어야 한다.',
      reply: textReply(
        `항공권을 찾으려면 머무는 기간을 알려주세요. 편도면 편도라고 말해 주세요.\n${FLIGHT_EXAMPLE}`,
      ),
    },
  ],
}
