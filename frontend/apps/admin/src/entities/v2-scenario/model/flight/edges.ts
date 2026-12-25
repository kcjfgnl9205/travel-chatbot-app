import { cheapestReply } from './cheapest'
import { AFFILIATE_NOTICE, FLIGHT_EXAMPLE, MERCHANT_BUTTONS, cardReply, textReply } from './shared'

import type { ScenarioGroup } from '../types'

export const DATES: ScenarioGroup = {
  id: 'flight-dates',
  label: '날짜가 이상할 때',
  description:
    '연도를 말하지 않으면 오늘 이후 가장 가까운 해로 읽는다. 12월 23일에 "1월 12일"이라 하면 내년이다.',
  cases: [
    {
      id: 'no-such-day',
      title: '없는 날짜',
      utterance: '인천에서 오사카 2월 30일 3박',
      reply: textReply(
        `출발 날짜를 다시 알려주세요. 지난 날짜이거나 없는 날짜예요.\n${FLIGHT_EXAMPLE}`,
      ),
    },
    {
      id: 'past-month',
      title: '지난 달',
      utterance: '오사카 2026년 11월 항공권',
      why: '달만 말해도 연도를 적었으면 그대로 읽고, 이번 달보다 앞이면 되묻는다. 연도를 안 적으면 이번 달부터 12달 안에서 고르므로 이 답이 나오지 않는다.',
      reply: textReply(
        `출발 날짜를 다시 알려주세요. 지난 날짜이거나 없는 날짜예요.\n${FLIGHT_EXAMPLE}`,
      ),
    },
    {
      id: 'past',
      title: '지난 날짜',
      utterance: '인천에서 오사카 작년 3월 3박',
      why: '없는 날짜와 같은 답이다 — 어느 쪽이든 그 날로는 검색할 수 없다.',
      reply: textReply(
        `출발 날짜를 다시 알려주세요. 지난 날짜이거나 없는 날짜예요.\n${FLIGHT_EXAMPLE}`,
      ),
    },
  ],
}

export const HIDDEN: ScenarioGroup = {
  id: 'flight-hidden',
  label: '가격을 일부러 숨길 때',
  description:
    '값이 있어도 안 보여 주는 때가 있다. 틀린 숫자를 주느니 안 주는 편이 낫다. 무엇 때문에 숨겼는지 말해 줘야 사용자가 조건을 뺄지 고를 수 있다.',
  cases: [
    {
      id: 'direct-only',
      title: '직항만',
      utterance: '직항만 인천에서 방콕 2월 10일 3박',
      why: '최저가는 보통 경유편이라 그 값을 직항에 붙이면 틀린다.',
      reply: cardReply({
        title: '인천 → 방콕',
        lines: [
          '2/10(수) ~ 2/13(토) 왕복 · 성인 1명',
          '직항만 조건은 판매처에서 직접 골라 주세요. 예상가는 표시하지 않았어요.',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'business',
      title: '비즈니스석',
      utterance: '비즈니스석으로 인천 파리 3박',
      why: '모으는 값이 이코노미 기준이다.',
      reply: cardReply({
        title: '인천 → 파리',
        lines: [
          '날짜 미정 왕복 · 성인 1명',
          '비즈니스석 조건은 판매처에서 직접 골라 주세요. 예상가는 표시하지 않았어요.',
          AFFILIATE_NOTICE,
        ],
      }),
    },
  ],
}

export const EMPTY_DB: ScenarioGroup = {
  id: 'flight-empty',
  label: '표가 비어 있을 때 — 같은 발화, 다른 답',
  description:
    '여기 있는 것은 아무 데도 오류가 안 찍힌다. 카드는 멀쩡히 나가고 가격 줄만 조용히 바뀐다. "왜 예상가가 안 보이지"는 대개 이 가운데 하나다.',
  cases: [
    {
      id: 'no-month-price',
      title: '그 달 값이 없다 (또는 45일보다 묵었다)',
      utterance: '인천에서 오사카 1월 12일 3박',
      why: '묵은 값은 없는 것과 같이 친다. 링크는 그대로 나가므로 사용자는 아무 이상을 못 느낀다.',
      reply: cardReply({
        title: '인천 → 오사카',
        lines: [
          '1/12(화) ~ 1/15(금) 왕복 · 성인 1명',
          '가격은 판매처에서 확인해 주세요.',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'no-airport-row',
      title: '도시는 넣었는데 공항을 빠뜨렸다',
      utterance: '인천에서 다낭 1월 12일 3박',
      why: '공항이 하나도 없으면 도시 코드(DAD)를 그대로 공항 자리에 쓴다 — 셋이 같은 코드를 쓰므로 null 이면 세 판매처가 한꺼번에 빠졌다. 공항 하나짜리 도시는 도시 코드와 공항 코드가 같고, 트립닷컴은 원래 도시 코드로 검색한다. 공항이 여럿인 도시는 판매처에 따라 어긋날 수 있으니 관리 화면에서 공항을 넣는 게 맞다.',
      reply: cardReply({
        title: '인천 → 다낭',
        lines: [
          '1/12(화) ~ 1/15(금) 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 425,000원',
          AFFILIATE_NOTICE,
        ],
      }),
    },
    {
      id: 'no-batch-route',
      title: '그 출발지의 배치 노선이 하나도 없다',
      utterance: '원주에서 출발하는 항공권',
      why: '그 출발지 노선이 하나도 없으면 다른 출발지에서 많이 찾는 도시 셋(우선순위 높은 순, 같으면 여러 출발지에서 모으는 도시 먼저)을 버튼으로 권한다. 누르면 "원주에서 오사카 항공권"이 발화로 들어와 판매처 링크가 나온다. 직항이 없을 수 있어 우리가 모으는 노선이 아니라고 밝힌다. 노선 표가 통째로 비었을 때만 "원주에서 출발하는 노선을 아직 모으지 못했어요"가 말로 나간다.',
      reply: [
        {
          kind: 'textCard',
          title: '원주 출발 — 이런 곳은 어때요?',
          description:
            '원주 출발 노선은 아직 모으지 못해 많이 찾는 도시를 골랐어요. 누르면 판매처 링크를 드려요.',
          buttons: [
            { label: '오사카', kind: 'message' },
            { label: '도쿄', kind: 'message' },
            { label: '후쿠오카', kind: 'message' },
          ],
        },
        { kind: 'mention' },
      ],
    },
    {
      id: 'no-country-code',
      title: '항공 도시의 나라 코드가 비어 있다',
      utterance: '서울에서 제주 1월 5일 2박',
      why: '비어 있으면 해외로 친다. 국내선인데 링크가 ICN 으로 나가, 편수가 몇 배인 김포 노선을 통째로 못 보여준다. 카드만 보면 멀쩡해서 알아채기 어렵다.',
      reply: cardReply({
        title: '서울 → 제주',
        lines: [
          '1/5(화) ~ 1/7(목) 왕복 · 성인 1명',
          '2027년 1월 왕복 기준 1인 예상 최저가 68,000원',
          AFFILIATE_NOTICE,
        ],
        buttons: MERCHANT_BUTTONS,
      }),
    },
    {
      id: 'cheapest-unpriced',
      title: '최저가를 물었는데 가격이 하나도 없다',
      utterance: '1월 비행기 가장 싼 곳',
      why: '"모으지 못했어요"로 끝내면 누를 것이 없어 대화가 끊긴다. 배치 노선 우선순위 순으로 셋을 채우고, 못 모았다고 카드에 밝힌다.',
      reply: cheapestReply({
        title: '2027년 1월 서울 출발 최저가',
        picks: [{ name: '오사카' }, { name: '도쿄' }, { name: '후쿠오카' }],
        note: '2027년 1월 가격을 아직 모으지 못해 많이 가는 곳을 골랐어요. 누르면 판매처 링크를 드려요.',
      }),
    },
    {
      id: 'country-no-route',
      title: '그 나라로 가는 배치 노선이 없다',
      utterance: '칠레 항공권',
      why: '그 출발지에서 그 나라로 가는 배치 노선이 하나도 없으면 고를 게 없다. 목록 대신 그 나라 대표 도시(다른 출발지에서 많이 모으는 도시, 아무 데서도 안 모으면 코드순 첫 도시 — 칠레면 산티아고)로 판매처 링크 셋을 주고, 가격은 못 찾았다고 밝힌다. 제목에는 도시가 아니라 말한 나라가 찍힌다. 그 나라 항공 도시가 아예 없을 때만 "서울에서 칠레 가는 노선을 아직 모으지 못했어요"가 말로 나간다.',
      reply: cardReply({
        title: '서울 → 칠레',
        lines: [
          '날짜 미정 왕복 · 성인 1명',
          '칠레 가는 노선 가격은 아직 찾지 못했어요. 판매처에서 확인해 주세요.',
          AFFILIATE_NOTICE,
        ],
      }),
    },
  ],
}
