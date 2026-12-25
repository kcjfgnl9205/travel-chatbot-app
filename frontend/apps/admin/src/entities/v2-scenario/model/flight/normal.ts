import { AFFILIATE_NOTICE, cardReply } from './shared'

import type { ScenarioGroup } from '../types'

export const NORMAL: ScenarioGroup = {
  id: 'flight-normal',
  label: '제대로 말했을 때',
  description:
    '출발지·도착지가 다 있고 이름도 찾은 경우. 카드 한 장에 제목·조건·예상가·링크가 담긴다.',
  cases: [
    {
      id: 'full',
      title: '다 말했다',
      utterance: '인천에서 오사카 1월 12일 3박',
      why: '제목의 이름은 사용자가 말한 쪽이다 — "인천"이라 했으니 공항 이름이 찍힌다.',
      reply: cardReply({
        title: '인천 → 오사카',
        lines: [
          '1/12(화) ~ 1/15(금) 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'pax',
      title: '인원까지 말했다',
      utterance: '인천에서 오사카 1월 12일 3박 3명',
      why: '소아·유아가 있어도 1인 성인 가격만 찍고 합계는 내지 않는다.',
      reply: cardReply({
        title: '인천 → 오사카',
        lines: [
          '1/12(화) ~ 1/15(금) 왕복 · 성인 3명',
          '2027년 1월 왕복 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'city-name',
      title: '도시 이름으로 말했다',
      utterance: '서울에서 오사카 1월 12일 3박',
      why: '"서울"은 도시 이름이라 제목도 서울이고, 링크에 들어가는 공항은 대표 공항(ICN)이다.',
      reply: cardReply({
        title: '서울 → 오사카',
        lines: [
          '1/12(화) ~ 1/15(금) 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'no-date',
      title: '날짜를 안 말했다',
      utterance: '오사카 항공권',
      why: '예상가를 달 단위로 모으므로 날짜가 없어도 줄 말이 있다. 가장 가까운 달로 답하고, 날짜를 지어내 찍지 않는다.',
      reply: cardReply({
        title: '서울 → 오사카',
        lines: [
          '날짜 미정 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'month-only',
      title: '달만 말했다',
      utterance: '오사카 1월 항공권',
      why: '그 달 값만 쓴다 — 1월을 물었는데 2월 값을 주면 살 수 없는 숫자다. 연도를 안 말하면 이번 달부터 12달 안에서 고른다(12월에 "1월"이면 내년). 최저가 카드의 버튼도 이 길로 들어온다.',
      reply: cardReply({
        title: '서울 → 오사카',
        lines: [
          '2027년 1월 중 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 318,400원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'one-way',
      title: '편도라고 말했다',
      utterance: '인천에서 오사카 1월 12일 편도',
      why: '모으는 값이 그 달 왕복 최저가뿐이라 편도에 쓰면 두 배 가까이 틀린다. 조회 자체를 하지 않는다.',
      reply: cardReply({
        title: '인천 → 오사카',
        lines: ['1/12(화) 편도 · 성인 1명', '가격은 판매처에서 확인해 주세요.', AFFILIATE_NOTICE],
      }),
    },
    {
      id: 'domestic',
      title: '국내선이다',
      utterance: '서울에서 제주 1월 5일 2박',
      why: '두 도시의 나라 코드가 모두 KR 이면 링크에 넣을 공항만 김포로 바꾼다(GMP → CJU). 카드 제목과 가격 조회는 그대로다. "인천"이라 콕 집어 말한 사람은 ICN 그대로다.',
      reply: cardReply({
        title: '서울 → 제주',
        lines: [
          '1/5(화) ~ 1/7(목) 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 68,000원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
  ],
}
