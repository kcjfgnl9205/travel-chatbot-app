import {
  MESSAGE_CATALOG,
  checkMessage,
  currentText,
  messageDef,
  previewOf,
  say,
  setMessageOverrides,
} from '../src/modules/bot-messages/catalog';
import * as cards from '../src/modules/kakao/cards';
import { SearchMeta } from '../src/modules/search/search.types';

/**
 * 관리 화면에서 고치는 봇 문구. 기본 문구는 코드에, 고친 것만 DB 에 있다.
 */
const meta = (over: Partial<SearchMeta> = {}): SearchMeta => ({
  kind: 'hotel',
  placeName: '오사카',
  placeSlug: 'osaka',
  placeKind: 'city',
  ...over,
});
const textOf = (json: any): string => json.template.outputs[0].simpleText.text;
const def = (key: string) => messageDef(key)!;

afterEach(() => setMessageOverrides([]));

describe('문구 목록', () => {
  it('키가 겹치지 않고, 기본 문구는 모두 자기 검사를 통과한다', () => {
    const keys = MESSAGE_CATALOG.map((m) => m.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const m of MESSAGE_CATALOG) {
      expect({ key: m.key, problems: checkMessage(m, m.defaultText) }).toEqual({ key: m.key, problems: [] });
    }
  });

  it('A(사용 안내·도움말)와 B(되묻기·검색 상황)만 있다 — 조건으로 조립하는 문구는 없다', () => {
    expect([...new Set(MESSAGE_CATALOG.map((m) => m.group))]).toEqual(['사용 안내', '도움말 카드', '되묻기', '검색 상황']);
    expect(MESSAGE_CATALOG).toHaveLength(29);
  });

  /** 기본 문구가 옮기기 전 코드의 문장과 글자 하나 다르지 않아야 한다. */
  it('기본 문구로 만든 카드는 예전과 같다', () => {
    expect(textOf(cards.searchStartedText(meta(), '가자고'))).toBe(
      '오사카 호텔을 찾고 있어요.\n정리가 끝나면 바로 보여드릴게요. 잠시 뒤 다시 말씀해 주세요.',
    );
    expect(textOf(cards.busyText(meta({ kind: 'attraction' }), null))).toBe(
      '오사카 관광지 정보를 이미 찾고 있어요.\n잠시 후 ‘오사카 관광지 추천해줘’라고 다시 말씀해 주세요.',
    );
    expect(textOf(cards.emptyText(meta(), null))).toBe(
      '지금은 오사카 호텔 정보를 정리하지 못했어요.\n도시나 지역 이름을 확인해 다시 말씀해 주세요. 동네 이름을 붙여 말해도 좋아요 (예: 도쿄 신주쿠).',
    );
    // 힌트가 빠지면 줄 끝 공백도 없다.
    expect(textOf(cards.emptyText(meta({ kind: 'flight', fromName: '서울' }), null))).toBe(
      '지금은 서울→오사카 항공권 정보를 정리하지 못했어요.\n도시나 지역 이름을 확인해 다시 말씀해 주세요.',
    );
    expect(textOf(cards.failedText(meta({ kind: 'flight', fromName: '부산' }), null))).toBe(
      '부산→오사카 항공권을 불러오지 못했어요.\n잠시 뒤 다시 시도해 주세요.',
    );
    const guide: any = cards.usageGuideCard('가자고 TST');
    expect(guide.template.outputs[0].textCard.title).toBe('🧳 가자고 사용 가이드');
    expect(guide.template.outputs[0].textCard.description).toContain('🏨 @가자고 TST 도쿄 호텔 찾아줘');
    expect(cards.CITY_QUESTION.flight('베트남')).toBe('베트남의 어느 도시로 가시나요?');
  });
});

describe('고친 문구 검사', () => {
  it('빈 문구·없는 빈칸·빠진 필수 빈칸·글자 수 초과를 거부한다', () => {
    expect(checkMessage(def('slow'), '   ')).toEqual(['문구가 비었다']);
    expect(checkMessage(def('slow'), '{대상} 늦어요')).toEqual(['쓸 수 없는 빈칸: {대상} (이 문구에는 빈칸이 없다)']);
    expect(checkMessage(def('search.started'), '{장소} 찾는 중')).toEqual([
      '쓸 수 없는 빈칸: {장소} (쓸 수 있는 것: {대상}, {대상을})',
      '꼭 들어가야 하는 빈칸이 빠졌다: {대상} 또는 {대상을}',
    ]);
    expect(checkMessage(def('search.busy'), '{대상} 찾는 중이에요')).toEqual(['꼭 들어가야 하는 빈칸이 빠졌다: {예문}']);
    expect(checkMessage(def('help.header'), '가'.repeat(41))).toEqual(['목록 카드 제목은 40자까지다 (예시 값으로 채우면 41자)']);
    // 빈칸은 예시 값으로 채워서 센다 — 빈칸 이름 길이로 세면 헐겁다.
    // {나라}(4자)의 예시 값은 '보스니아 헤르체고비나'(11자): 11 + 30 = 41.
    expect(checkMessage(def('ask.city.hotel'), '{나라}' + '가'.repeat(29))).toEqual([]);
    expect(checkMessage(def('ask.city.hotel'), '{나라}' + '가'.repeat(30))).toEqual([
      '목록 카드 제목은 40자까지다 (예시 값으로 채우면 41자)',
    ]);
  });

  it('{대상} 대신 {대상을} 만 써도 된다. 줄바꿈 \\r\\n 은 \\n 으로', () => {
    expect(checkMessage(def('search.started'), '{대상을}\r\n찾는 중!')).toEqual([]);
    expect(previewOf(def('search.started'), '{대상을}\r\n찾는 중!')).toBe('서울→오사카 항공권을\n찾는 중!');
  });
});

describe('고친 문구 끼우기', () => {
  it('고친 문구가 카드에 바로 쓰이고, 비우면 기본 문구로 돌아온다', () => {
    setMessageOverrides([{ key: 'search.started', text: '잠깐만요! {대상을} 찾는 중 🔎' }]);
    expect(textOf(cards.searchStartedText(meta(), null))).toBe('잠깐만요! 오사카 호텔을 찾는 중 🔎');
    setMessageOverrides([]);
    expect(textOf(cards.searchStartedText(meta(), null))).toContain('찾고 있어요');
  });

  it('도움말 카드의 예문은 줄 설명이자 누르면 보내지는 문장이다', () => {
    setMessageOverrides([{ key: 'help.hotel.example', text: '도쿄 호텔 추천해줘' }]);
    const card: any = cards.helpCard(null);
    const hotel = card.template.outputs[0].listCard.items[0];
    expect([hotel.title, hotel.description, hotel.messageText]).toEqual(['🏨 호텔 찾기', '도쿄 호텔 추천해줘', '도쿄 호텔 추천해줘']);
  });

  it('목록에 없는 키, 이제는 틀린 문구는 버리고 기본 문구를 쓴다', () => {
    const dropped = setMessageOverrides([
      { key: 'gone.key', text: '아무거나' },
      { key: 'search.failed', text: '실패했어요' }, // {대상} 이 빠졌다
      { key: 'slow', text: '조금만 기다려 주세요' },
    ]);
    expect(dropped).toEqual(['gone.key', 'search.failed']);
    expect(currentText('search.failed')).toBe(def('search.failed').defaultText);
    expect(say('slow')).toBe('조금만 기다려 주세요');
  });
});
