/**
 * **관리 화면에서 고칠 수 있는 봇 문구** 목록과, 고친 값을 끼워 쓰는 곳.
 *
 * 기본 문구는 여기(코드)에 있다. 관리자가 고친 문구만 DB(`bot_messages`)에 있고, 있으면
 * 그걸 쓴다. 고친 값을 지우면 바로 기본 문구로 돌아간다 — 잘못 고쳐도 되돌릴 곳이 늘 있다.
 *
 * 문구 안의 `{이름}` 은 빈칸이다. 보낼 때 그 상황의 값으로 채운다(`{대상}` → "오사카 호텔").
 *
 * ⚠️ **여기 없는 문구는 고칠 수 없다(일부러).** 날짜 되묻기·항공권 노선 안내·조건 고지처럼
 *    조건에 따라 문장을 조립하는 문구는 텍스트 하나로 뺄 수 없어 코드에 남겼다
 *    ([cards.ts](../kakao/cards.ts)).
 *
 * ⚠️ **고친 값은 프로세스 메모리에 든다.** 카드 함수들이 순수 함수라 주입할 자리가 없어서다.
 *    [BotMessagesService](./bot-messages.service.ts) 가 시작할 때와 저장할 때, 그리고 1분마다
 *    DB 에서 다시 읽어 바꿔 끼운다(서버가 둘이어도 1분 안에 맞춰진다).
 */

/** 문구가 들어가는 자리. 자리마다 카카오가 받는 글자 수가 다르다. */
export const MESSAGE_FORMATS = {
  text: { label: '말풍선', max: 1000 },
  cardTitle: { label: '카드 제목', max: 50 },
  cardBody: { label: '카드 본문', max: 400 },
  listHeader: { label: '목록 카드 제목', max: 40 },
  listItem: { label: '목록 줄', max: 40 },
  button: { label: '버튼', max: 14 },
  line: { label: '말풍선의 한 줄', max: 200 },
} as const;
export type MessageFormat = keyof typeof MESSAGE_FORMATS;

export interface Placeholder {
  name: string;
  description: string;
  /** 미리보기·글자 수 검사에 채우는 값. 길이 검사가 헐겁지 않게 **긴 쪽**으로 고른다. */
  sample: string;
}

const PLACEHOLDERS = {
  멘션: { name: '멘션', description: '봇 멘션. 그 방의 봇 이름이 들어간다', sample: '@가자고' },
  대상: {
    name: '대상',
    description: "찾는 것. 예: '오사카 호텔', '서울→오사카 항공권'",
    sample: '서울→오사카 항공권',
  },
  대상을: {
    name: '대상을',
    description: '대상 + 을/를 (받침에 맞춰 붙는다)',
    sample: '서울→오사카 항공권을',
  },
  예문: {
    name: '예문',
    description: "다시 보내면 되는 문장. 예: '오사카 호텔 추천해줘'",
    sample: '서울에서 오사카 항공권',
  },
  좁히기: {
    name: '좁히기',
    description: "'동네 이름을 붙여 말해도 좋아요' 한 줄(search.empty.hint). 이미 동네를 말했거나 항공권이면 빈칸",
    sample: '동네 이름을 붙여 말해도 좋아요 (예: 도쿄 신주쿠).',
  },
  나라: { name: '나라', description: '사용자가 말한 나라', sample: '보스니아 헤르체고비나' },
  지역: {
    name: '지역',
    description: '사용자가 말한 지역. 도시일 수도 나라일 수도 있다',
    // 사전 285곳 중 가장 긴 이름. 이보다 긴 지명(모델이 새로 등록한 나라 등)은
    // 버튼 라벨 14자를 넘기므로 카드가 목록 줄로 떨어진다 (cards.ts askDomainCard).
    sample: '남아프리카공화국',
  },
} satisfies Record<string, Placeholder>;
type PlaceholderName = keyof typeof PLACEHOLDERS;

export interface MessageDef {
  key: string;
  group: string;
  /** 관리 화면에 보일 이름. */
  label: string;
  /** 언제 나가는가. */
  when: string;
  /** 고칠 때 지켜야 할 것. 코드 주석에 적혀 있던 "이 문구가 이렇게 된 이유" 다. */
  caution: string | null;
  format: MessageFormat;
  defaultText: string;
  placeholders: Placeholder[];
  /** 안쪽 배열 하나마다 **그중 하나는** 들어가야 한다. `[['대상', '대상을']]` */
  required: string[][];
}

function def(
  key: string,
  group: string,
  label: string,
  format: MessageFormat,
  defaultText: string,
  opts: { when: string; caution?: string; placeholders?: PlaceholderName[]; required?: PlaceholderName[][] },
): MessageDef {
  return {
    key,
    group,
    label,
    when: opts.when,
    caution: opts.caution ?? null,
    format,
    defaultText,
    placeholders: (opts.placeholders ?? []).map((name) => PLACEHOLDERS[name]),
    required: opts.required ?? [],
  };
}

const GUIDE = '사용 안내';
const HELP = '도움말 카드';
const ASK = '되묻기';
const SEARCH = '검색 상황';

const KIND_NAME = { hotel: '호텔', flight: '항공권', attraction: '관광지' } as const;

const NO_PROMISE =
  '지킬 수 없는 약속을 적지 않는다 — "완료되면 보내드릴게요", "고쳐두는 대로 알려드릴게요", ' +
  '"30초 뒤에" 같은 말. 이 사람에게 따로 결과를 보내는 길이 없고, 시간은 매번 다르다.';

export const MESSAGE_CATALOG: readonly MessageDef[] = [
  // ------------------------------------------------------------ A. 사용 안내
  def('guide.title', GUIDE, '사용 가이드 카드 — 제목', 'cardTitle', '🧳 가자고 사용 가이드', {
    when: '봇을 멘션만 하고 아무 말도 안 했을 때, 그리고 못 알아들었을 때',
  }),
  def(
    'guide.body',
    GUIDE,
    '사용 가이드 카드 — 본문',
    'cardBody',
    [
      'AI 여행 도우미 가자고에게 물어보세요!',
      '',
      '🗺️ {멘션} 오사카 관광지 추천해줘',
      '🏨 {멘션} 도쿄 호텔 찾아줘',
      '✈️ {멘션} 오사카행 항공권 찾아줘',
      '',
      '💡 날짜, 인원, 예산을 함께 알려주면 더 정확하게 찾아드려요!',
    ].join('\n'),
    {
      when: '봇을 멘션만 하고 아무 말도 안 했을 때, 그리고 못 알아들었을 때',
      caution:
        '"잘못된 검색입니다" 같은 오류 문구를 쓰지 않는다 — 서버가 고장 났을 때도 이 카드가 나가서, ' +
        '사용자가 자기 문장을 의심하게 된다. 예문의 봇 이름은 직접 쓰지 말고 {멘션}으로 — 방마다 봇 이름이 다르다.',
      placeholders: ['멘션'],
    },
  ),
  def(
    'slow',
    GUIDE,
    '답이 늦을 때',
    'text',
    '아직 정리 중이에요.\n잠시 뒤 같은 질문을 다시 말씀해 주시면 바로 보여드릴게요.',
    {
      when: '카카오 응답 시간 안에 결과를 못 만들었을 때 (검색은 뒤에서 계속된다)',
      caution: `"못 알아들었다"는 말을 쓰지 않는다 — 제때 못 끝낸 것뿐이다. ${NO_PROMISE}`,
    },
  ),

  // ------------------------------------------------------------ A. 도움말 카드
  def('help.header', HELP, '도움말 카드 — 제목', 'listHeader', '가자고에게 이렇게 물어보세요', {
    when: '저장된 결과가 만료된 뒤 "더 보기"를 눌렀을 때',
  }),
  ...(['hotel', 'flight', 'attraction'] as const).flatMap((kind) => {
    const title = { hotel: '🏨 호텔 찾기', flight: '✈️ 항공권 찾기', attraction: '📍 관광지·맛집' }[kind];
    const example = {
      hotel: '오사카 호텔 추천해줘',
      flight: '오사카 항공권 찾아줘',
      attraction: '오사카 관광지 추천해줘',
    }[kind];
    return [
      def(`help.${kind}.title`, HELP, `도움말 카드 — ${KIND_NAME[kind]} 줄 이름`, 'listItem', title, {
        when: '도움말 카드의 줄',
      }),
      def(`help.${kind}.example`, HELP, `도움말 카드 — ${KIND_NAME[kind]} 예문`, 'listItem', example, {
        when: '도움말 카드의 줄 설명. 줄을 누르면 이 문장이 그대로 전송된다',
        caution: `누르면 그대로 보내지는 문장이다. '${KIND_NAME[kind]}'와 도시 이름이 들어가야 검색으로 이어진다.`,
      }),
    ];
  }),

  // ------------------------------------------------------------ B. 되묻기
  def(
    'ask.domain.header',
    ASK,
    '도메인 되묻기 — 카드 제목',
    'listHeader',
    '{지역} — 무엇을 찾으세요?',
    {
      when: '지역만 말하고 무엇을 찾는지는 말하지 않았을 때 ("제주", "일본", "서울 갈곳 추천해줘")',
      placeholders: ['지역'],
      required: [['지역']],
    },
  ),
  def(
    'ask.domain.body',
    ASK,
    '도메인 되묻기 — 카드 본문',
    'cardBody',
    '버튼을 누르면 바로 찾아드려요.',
    { when: '도메인 되묻기 카드의 설명 줄. 버튼 셋 위에 붙는다' },
  ),
  ...(['attraction', 'hotel', 'flight'] as const).map((kind) =>
    def(
      `ask.domain.${kind}`,
      ASK,
      `도메인 되묻기 — ${KIND_NAME[kind]} 버튼`,
      'button',
      {
        attraction: '{지역} 관광지',
        hotel: '{지역} 호텔',
        flight: '{지역} 항공권',
      }[kind],
      {
        when: '도메인 되묻기 카드의 버튼. 누르면 이 글자가 그대로 전송된다',
        caution:
          '⚠️ **버튼에 보이는 글자가 곧 발화다.** 그룹챗방 버튼은 messageText 를 못 실어 ' +
          '라벨이 그대로 전송된다(paging.ts 의 커서 폴백과 같은 제약). ' +
          `「{지역}」 과 「${{ attraction: '관광지', hotel: '호텔', flight: '항공권' }[kind]}」 가 ` +
          '둘 다 있어야 검색으로 이어진다 — 지역을 빼면 봇이 「어느 도시?」 를 되묻기만 한다.',
        placeholders: ['지역'],
        required: [['지역']],
      },
    ),
  ),

  ...(['hotel', 'flight', 'attraction'] as const).flatMap((kind) => [
    def(
      `ask.place.${kind}`,
      ASK,
      `지역 되묻기 — ${KIND_NAME[kind]}`,
      'line',
      {
        hotel: '어느 도시의 호텔을 찾으세요?',
        flight: '어느 도시로 가는 항공권을 찾으세요?',
        attraction: '어느 도시의 관광지를 찾으세요?',
      }[kind],
      {
        when: `${KIND_NAME[kind]}을 찾는다는 건 알겠는데 지역을 말하지 않았을 때. 아래 줄에 예문 안내가 붙는다`,
        caution:
          kind === 'flight'
            ? '항공권은 "어느 도시의 항공권"이 아니라 어디로 가는지를 묻는다 — 고르는 것은 목적지다.'
            : undefined,
      },
    ),
    def(
      `ask.city.${kind}`,
      ASK,
      `나라 → 도시 되묻기 — ${KIND_NAME[kind]}`,
      'listHeader',
      {
        hotel: '{나라}의 어느 도시에서 머무르시나요?',
        flight: '{나라}의 어느 도시로 가시나요?',
        attraction: '{나라}의 어느 도시를 찾으세요?',
      }[kind],
      {
        when: '나라만 말했을 때 (예: "베트남 호텔"). 그 나라의 도시 목록 카드 제목이 된다',
        caution: '나라 단위로는 검색하지 않는다 — 도시를 고르게 하는 질문이어야 한다.',
        placeholders: ['나라'],
        required: [['나라']],
      },
    ),
    def(
      `ask.city_name.${kind}`,
      ASK,
      `도시 이름 다시 묻기 — ${KIND_NAME[kind]}`,
      'line',
      {
        hotel: '도시 이름을 말씀해 주세요.',
        flight: '도착할 도시 이름을 말씀해 주세요.',
        attraction: '도시 이름을 말씀해 주세요.',
      }[kind],
      {
        when: '되물었는데 또 나라를 말했을 때. 지역 되묻기 문구 아래에 붙는다',
        caution:
          kind === 'flight'
            ? '출발지와 헷갈리지 않게 "도착할" 도시라고 못 박는다.'
            : '같은 안내를 두 번 받은 사람이다 — 예문 없이 짧게 묻는다.',
      },
    ),
  ]),

  // ------------------------------------------------------------ B. 검색 상황
  def(
    'search.started',
    SEARCH,
    '검색 시작',
    'text',
    '{대상을} 찾고 있어요.\n정리가 끝나면 바로 보여드릴게요. 잠시 뒤 다시 말씀해 주세요.',
    {
      when: '처음 묻는 검색이라 결과를 만드는 중일 때',
      caution: `걸리는 시간을 숫자로 약속하지 않는다 — 7초에 끝나기도, 50초를 넘기기도 한다. ${NO_PROMISE}`,
      placeholders: ['대상', '대상을'],
      required: [['대상', '대상을']],
    },
  ),
  def(
    'search.busy',
    SEARCH,
    '이미 찾는 중',
    'text',
    '{대상} 정보를 이미 찾고 있어요.\n잠시 후 ‘{예문}’라고 다시 말씀해 주세요.',
    {
      when: '다른 사람이 같은 검색을 먼저 시작해서 결과를 기다리는 중일 때',
      caution:
        '"완료되면 보내드릴게요"라고 하면 안 된다 — 이 사람에게는 결과가 따로 가지 않는다. ' +
        '다시 말할 문장({예문})을 꼭 적는다.',
      placeholders: ['대상', '대상을', '예문'],
      required: [['대상', '대상을'], ['예문']],
    },
  ),
  def(
    'search.empty',
    SEARCH,
    '결과 없음',
    'text',
    '지금은 {대상} 정보를 정리하지 못했어요.\n도시나 지역 이름을 확인해 다시 말씀해 주세요. {좁히기}',
    {
      when: '검색했는데 결과가 비었을 때',
      caution:
        '"잠시 뒤 다시"만 적으면 막다른 길이다 — 빈 결과는 한동안 굳어서 같은 말을 하면 같은 답만 돌아온다. ' +
        '말을 바꿔 보라고(지역 이름 확인, {좁히기}) 안내한다.',
      placeholders: ['대상', '대상을', '좁히기'],
      required: [['대상', '대상을']],
    },
  ),
  def('search.empty.hint', SEARCH, '결과 없음 — 지역 좁히기 안내', 'line', '동네 이름을 붙여 말해도 좋아요 (예: 도쿄 신주쿠).', {
    when: '결과 없음 문구의 {좁히기} 자리. 도시로 물었을 때만 붙는다 (동네를 이미 말했거나 항공권이면 안 붙는다)',
    caution: '예시에 실제로 있는 동네를 쓴다. 사용자가 말한 도시는 끼워 넣을 수 없다 — "오사카 신주쿠" 같은 없는 조합이 된다.',
  }),
  def(
    'search.unavailable',
    SEARCH,
    '검색할 수 없음',
    'text',
    '지금은 {대상} 정보를 불러올 수 없어요.\n잠시 후 다시 요청해 주세요.',
    {
      when: '검색 자체를 할 수 없는 상태일 때 (외부 서비스 키가 없음 등)',
      caution: NO_PROMISE,
      placeholders: ['대상', '대상을'],
      required: [['대상', '대상을']],
    },
  ),
  def(
    'search.failed',
    SEARCH,
    '검색 실패',
    'text',
    '{대상을} 불러오지 못했어요.\n잠시 뒤 다시 시도해 주세요.',
    {
      when: '검색하다 오류가 났을 때 (모델 오류·시간 초과)',
      caution: NO_PROMISE,
      placeholders: ['대상', '대상을'],
      required: [['대상', '대상을']],
    },
  ),
];

const BY_KEY = new Map(MESSAGE_CATALOG.map((m) => [m.key, m]));

export function messageDef(key: string): MessageDef | undefined {
  return BY_KEY.get(key);
}

// ------------------------------------------------------------ 고친 값
let overrides: ReadonlyMap<string, string> = new Map();

/**
 * 고친 문구를 통째로 바꿔 끼운다. **검사를 통과한 것만 들어간다** — 목록에서 빠진 키나,
 * 목록이 바뀌어 이제는 틀린 문구(필수 빈칸이 생겼다 등)는 버리고 기본 문구를 쓴다.
 *
 * @returns 버린 키들 (로그용)
 */
export function setMessageOverrides(rows: Iterable<{ key: string; text: string }>): string[] {
  const next = new Map<string, string>();
  const dropped: string[] = [];
  for (const row of rows) {
    const found = BY_KEY.get(row.key);
    if (!found || checkMessage(found, row.text).length) {
      dropped.push(row.key);
      continue;
    }
    next.set(row.key, normalize(row.text));
  }
  overrides = next;
  return dropped;
}

/** 지금 쓰는 문구 (고친 값이 없으면 기본 문구). */
export function currentText(key: string): string {
  const found = BY_KEY.get(key);
  if (!found) throw new Error(`unknown bot message: ${key}`);
  return overrides.get(key) ?? found.defaultText;
}

export function isCustomized(key: string): boolean {
  return overrides.has(key);
}

/**
 * 문구를 꺼내 빈칸을 채운다. **카드 함수는 문구를 이걸로만 꺼낸다.**
 *
 * 빈칸에 빈 값이 들어가면 줄 끝 공백이 남는다("주세요. ") — 줄마다 끝을 다듬는다.
 */
export function say(key: string, vars: Partial<Record<PlaceholderName, string>> = {}): string {
  return fill(currentText(key), vars);
}

function fill(template: string, vars: Partial<Record<string, string>>): string {
  const filled = template.replace(PLACEHOLDER_RE, (whole, name: string) => vars[name] ?? whole);
  return filled
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

/** 미리보기 — 예시 값으로 채운 모양. */
export function previewOf(found: MessageDef, text: string): string {
  return fill(normalize(text), sampleVars(found));
}

function sampleVars(found: MessageDef): Record<string, string> {
  return Object.fromEntries(found.placeholders.map((p) => [p.name, p.sample]));
}

const PLACEHOLDER_RE = /\{([^{}\s]+)\}/g;

/** 줄바꿈을 \n 으로 맞추고 앞뒤 공백을 뗀다. 저장도 이 모양으로 한다. */
export function normalize(text: string): string {
  return text.replace(/\r\n?/g, '\n').trim();
}

/**
 * 고친 문구를 검사한다. 틀린 곳마다 한 줄씩, 사람이 읽을 말로. 없으면 빈 배열.
 *
 *   · 비었다
 *   · 그 문구에 없는 빈칸을 썼다 ({대상} 자리에 {장소})
 *   · 꼭 있어야 할 빈칸이 빠졌다 ("찾고 있어요" 만 남으면 무엇을 찾는지 사라진다)
 *   · 예시 값으로 채웠을 때 카카오 글자 수를 넘는다 — 넘기면 잘리거나 카드가 안 나간다
 */
export function checkMessage(found: MessageDef, raw: string): string[] {
  const text = normalize(raw);
  if (!text) return ['문구가 비었다'];

  const problems: string[] = [];
  const allowed = new Set(found.placeholders.map((p) => p.name));
  const used = new Set([...text.matchAll(PLACEHOLDER_RE)].map((m) => m[1]));

  const unknown = [...used].filter((name) => !allowed.has(name));
  if (unknown.length) {
    problems.push(
      `쓸 수 없는 빈칸: ${unknown.map((n) => `{${n}}`).join(', ')}` +
        (allowed.size ? ` (쓸 수 있는 것: ${[...allowed].map((n) => `{${n}}`).join(', ')})` : ' (이 문구에는 빈칸이 없다)'),
    );
  }
  for (const group of found.required) {
    if (!group.some((name) => used.has(name))) {
      problems.push(`꼭 들어가야 하는 빈칸이 빠졌다: ${group.map((n) => `{${n}}`).join(' 또는 ')}`);
    }
  }

  const { label, max } = MESSAGE_FORMATS[found.format];
  // 카드 함수의 자르기(templates.ts cut)와 같은 셈법이다 — 이모지는 2자로 센다.
  const length = fill(text, sampleVars(found)).length;
  if (length > max) problems.push(`${label}은 ${max}자까지다 (예시 값으로 채우면 ${length}자)`);
  return problems;
}
