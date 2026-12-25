import { AFFILIATE_NOTICE, cardReply } from './shared'

import type { KakaoBubble, ScenarioGroup } from '../types'

/** 가격이 있는 노선만 골랐을 때 카드 끝줄 (`flightCheapestCard`). */
export const CHEAPEST_NOTE = '왕복 1인 기준 예상 최저가예요. 누르면 판매처 링크를 드려요.'

interface Pick {
  name: string
  /** `68,000원` — 없으면 아직 안 모은 노선이라 이름만 나간다. */
  won?: string
  /** 달을 안 말했을 때만 줄마다 그 노선의 가장 싼 달을 적는다. */
  month?: string
}

/** 단추 글자 한도 (`MAX_BUTTON_LABEL`). */
const MAX_BUTTON_LABEL = 14

/**
 * 단추 글자 — 예상가라 "부터" 뜻으로 `~` 를 붙인다 ("제주 68,000원~").
 * 14자를 넘으면 `~` 를 떼고, 그래도 넘으면 이름만 (서버 `flightCheapestCard`).
 */
function cheapestLabel(p: Pick): string {
  if (!p.won) return p.name
  const priced = `${p.name} ${p.won}`
  return [`${priced}~`, priced].find((l) => l.length <= MAX_BUTTON_LABEL) ?? p.name
}

interface CheapestInput {
  title: string
  picks: Pick[]
  note?: string
}

/**
 * 최저가 카드 — textCard 한 장에 노선 셋, 버튼도 셋(`CHEAPEST_PICKS`).
 * 버튼을 누르면 "서울에서 후쿠오카 2027년 1월 항공권" 이 발화로 다시 들어온다(`pressed-button`).
 */
export function cheapestReply({
  title,
  picks,
  note = CHEAPEST_NOTE,
}: CheapestInput): KakaoBubble[] {
  const lines = picks.map((p, i) => {
    if (!p.won) return `${i + 1}. ${p.name}`
    return `${i + 1}. ${p.name} ${p.won}${p.month ? ` (${p.month})` : ''}`
  })
  const buttons = picks.map((p) => ({ label: cheapestLabel(p), kind: 'message' as const }))
  return cardReply({ title, lines: [...lines, note], buttons })
}

export const CHEAPEST: ScenarioGroup = {
  id: 'flight-cheapest',
  label: '어디가 싼지 물을 때 — 최저가 노선',
  description:
    '노선이 아니라 "어디가 싼지"를 물으면 도착지를 되묻지 않고 싼 노선 셋을 버튼으로 준다. 출발지를 안 말하면 서울이다. 버튼을 누르면 그 노선을 그 달로 묻는 문장이 발화로 들어와 판매처 링크가 나온다.',
  cases: [
    {
      id: 'cheapest-month',
      title: '달 + 가장 싼 곳',
      utterance: '1월 비행기 가장 싼 곳',
      why: '그 달 값끼리 견준다. "해외"·"국내"를 안 말하면 국내선도 같이 견주므로 제주가 가장 싸면 제주가 1등이다. 버튼 글자는 "제주 68,000원~" — 예상가라 "부터" 뜻으로 ~ 를 붙이고, 14자를 넘으면 ~ 를 뗀다. 버튼은 "서울에서 제주 2027년 1월 항공권"을 보낸다 — 연도까지 적어 해가 바뀌는 무렵에 다른 해로 풀리지 않게 한다.',
      reply: cheapestReply({
        title: '2027년 1월 서울 출발 최저가',
        picks: [
          { name: '제주', won: '68,000원' },
          { name: '후쿠오카', won: '192,500원' },
          { name: '타이베이', won: '243,000원' },
        ],
      }),
    },
    {
      id: 'cheapest-country',
      title: '달 + 나라 + 저렴한 곳',
      utterance: '1월 일본 비행기 저렴한곳',
      why: '"저렴한"도 "가장 싼"과 같이 읽는다. 나라를 말하면 그 나라 항공 도시만 본다. 나라는 지역 표의 나라 이름·별칭과 정확히 같을 때만 — 오타 교정으로 도시가 나라로 풀리면 "오사카"가 일본 전체 목록이 되기 때문이다.',
      reply: cheapestReply({
        title: '2027년 1월 서울 출발 일본 최저가',
        picks: [
          { name: '후쿠오카', won: '192,500원' },
          { name: '도쿄', won: '287,000원' },
          { name: '오사카', won: '318,400원' },
        ],
      }),
    },
    {
      id: 'cheapest-any-month',
      title: '달 없이 가장 싼 곳',
      utterance: '최저가 어디야',
      why: '달을 안 말하면 이번 달부터 노선마다 가장 싼 달 하나를 골라 견준다. 달을 고정하면 더 싼 달을 놓친다. 그래서 줄마다 그 달을 적고 버튼도 그 달로 묻는다.',
      reply: cheapestReply({
        title: '서울 출발 최저가',
        picks: [
          { name: '제주', won: '59,000원', month: '2027년 3월' },
          { name: '후쿠오카', won: '165,000원', month: '2027년 3월' },
          { name: '오사카', won: '279,000원', month: '2027년 2월' },
        ],
      }),
    },
    {
      id: 'country-only',
      title: '나라만 말했다',
      utterance: '일본 항공권',
      why: '"가장 싼"을 안 붙여도 같은 길이다 — 나라는 항공 도시 하나로 풀리지 않아, 도쿄·오사카·후쿠오카 중 어디인지 봇이 정할 수 없다.',
      reply: cheapestReply({
        title: '서울 출발 일본 최저가',
        picks: [
          { name: '후쿠오카', won: '165,000원', month: '2027년 3월' },
          { name: '도쿄', won: '251,000원', month: '2027년 2월' },
          { name: '오사카', won: '279,000원', month: '2027년 2월' },
        ],
      }),
    },
    {
      id: 'cheapest-origin',
      title: '출발지를 말했다',
      utterance: '부산에서 1월 가장 싼 곳',
      why: '출발지를 말하면 그 도시에서 떠나는 노선끼리 견준다. 제목에도 그 출발지가 찍힌다.',
      reply: cheapestReply({
        title: '2027년 1월 부산 출발 최저가',
        picks: [
          { name: '제주', won: '52,000원' },
          { name: '후쿠오카', won: '89,000원' },
          { name: '오사카', won: '145,000원' },
        ],
      }),
    },
    {
      id: 'overseas',
      title: '"해외"라고 했다',
      utterance: '최저가 해외 여행지',
      why: '분석기가 "해외"·"외국"을 flight.area = OVERSEAS 로 준다. 출발지와 다른 나라 도시만 견주므로 제주가 빠진다 — 도쿄에서 "해외"는 일본 밖이다. 분석기가 도착지 칸에 "해외"를 적어 와도 서버가 area 로 옮긴다. "해외 항공권"처럼 "가장 싼"이 없어도 같은 길이다.',
      reply: cheapestReply({
        title: '서울 출발 해외 최저가',
        picks: [
          { name: '후쿠오카', won: '165,000원', month: '2027년 3월' },
          { name: '타이베이', won: '221,000원', month: '2027년 2월' },
          { name: '오사카', won: '279,000원', month: '2027년 2월' },
        ],
      }),
    },
    {
      id: 'cheapest-domestic',
      title: '"국내"라고 했다',
      utterance: '1월 국내 비행기 가장 싼 곳',
      why: '"국내"는 flight.area = DOMESTIC — 출발지와 같은 나라 도시만 견준다.',
      reply: cheapestReply({
        title: '2027년 1월 서울 출발 국내 최저가',
        picks: [
          { name: '제주', won: '68,000원' },
          { name: '부산', won: '79,000원' },
          { name: '여수', won: '98,000원' },
        ],
      }),
    },
    {
      id: 'pressed-button',
      title: '최저가 버튼을 눌렀다',
      utterance: '서울에서 후쿠오카 2027년 1월 항공권',
      why: '버튼이 보내는 문장이다. 달만 말한 질문이라 그 달 예상가와 판매처 링크가 나온다. 날짜를 지어내지 않고 "중 왕복"으로 찍는다.',
      reply: cardReply({
        title: '서울 → 후쿠오카',
        lines: [
          '2027년 1월 중 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 192,500원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'city-country',
      title: '나라 이름이 곧 도시다',
      utterance: '싱가포르 항공권',
      why: '싱가포르·홍콩은 나라 행에 항공 도시가 바로 붙어 있어 나라로 치지 않는다. 목록 대신 그 도시 한 곳으로 바로 답한다.',
      reply: cardReply({
        title: '서울 → 싱가포르',
        lines: [
          '날짜 미정 왕복 · 성인 1명',
          '2027년 2월 왕복 기준 1인 예상 최저가 512,000원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
  ],
}
