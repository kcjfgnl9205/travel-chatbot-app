import { Test } from '@nestjs/testing';

import { AppConfigModule } from '../src/config/config.module';
import { DatabaseModule } from '../src/modules/database/database.module';
import { IntentModule } from '../src/modules/intent/intent.module';
import { IntentService, fromKeywords } from '../src/modules/intent/intent.service';
import {
  TRAVEL_HINT,
  fromCommand,
  ignoredConditions,
  intentFromKeywords,
  mergeIgnored,
  tripTypeOf,
  usableIgnored,
} from '../src/modules/intent/intent.types';
import { withObjectParticle } from '../src/modules/kakao/cards';
import { OpenAiService } from '../src/modules/openai/openai.service';
import { FakeOpenAiService } from './fake-openai';

describe('1차 필터 (TRAVEL_HINT)', () => {
  it.each([
    '오사카 호텔 추천해줘',
    '도쿄 항공권 얼마야',
    '후쿠오카 맛집 알려줘',
    '오사카 가볼만한 곳',
    // 운영 로그에서 이 꼴로 물었다가 전부 가이드 카드로 떨어졌다.
    '서울 갈곳 추천해줘',
    '1월에 갈만한 곳',
    '썸녀랑 갈 만한 코스 추천해줘',
  ])('여행 발화를 통과시킨다: %s', (utterance) => {
    expect(TRAVEL_HINT.test(utterance)).toBe(true);
  });

  it.each(['안녕하세요', '다들 뭐해?', 'ㅋㅋㅋ 진짜?', '오늘 회의 몇시야'])(
    '잡담은 여기서 끊는다 (모델 호출 0회): %s',
    (utterance) => {
      expect(TRAVEL_HINT.test(utterance)).toBe(false);
    },
  );
});

describe('키워드 해석', () => {
  it('의도를 키워드로 가른다', () => {
    expect(intentFromKeywords('오사카 호텔')).toBe('hotel');
    expect(intentFromKeywords('오사카 항공권')).toBe('flight');
    expect(intentFromKeywords('오사카 관광지')).toBe('attraction');
    expect(intentFromKeywords('오사카 날씨')).toBe('unknown');
  });

  it('기본은 왕복이다 — 항공권 질문의 대부분이 왕복이다', () => {
    expect(tripTypeOf('오사카 항공권')).toBe('rt');
    expect(tripTypeOf('오사카 왕복 항공권')).toBe('rt');
    expect(tripTypeOf('오사카 편도 항공권')).toBe('ow');
    expect(tripTypeOf('오사카 가는 편만')).toBe('ow');
  });

  it('사전에 있는 도시 + 키워드면 모델 없이 끝난다', () => {
    const parsed = fromKeywords('오사카 호텔 4명 추천해줘');

    expect(parsed).toMatchObject({ intent: 'hotel', place: '오사카', from: null });
    expect(parsed?.ignored).toContain('4명');
  });

  it('지명이 둘이어도 항공권이 아니면 모델에 넘긴다 — 순서가 뜻하는 바가 없다', () => {
    expect(fromKeywords('부산 하노이 호텔')).toBeNull();
  });

  /**
   * ⚠️ **항공권을 묻는 가장 흔한 말투가 여기 걸렸다.**
   *
   * 예전에는 "에서"·"출발" 이 보이면 무조건 모델에 넘겼다. 그 결과 가장 자연스럽게
   * 물은 사람만 파서 모델(최대 4초)을 타고, 애드픽 변환(2초)까지 겹치면 카카오
   * 5초 예산을 넘겨 **말풍선이 통째로 안 나갔다.** 같은 뜻인 "인천 오사카 항공권"
   * 은 0ms 로 멀쩡히 답했다.
   */
  describe('출발지를 말한 항공권', () => {
    it('"인천에서 오사카" 를 모델 없이 가른다', () => {
      expect(fromKeywords('인천에서 오사카 가는 항공권 찾아줘')).toMatchObject({
        intent: 'flight',
        place: '오사카',
        from: '인천',
      });
      expect(fromKeywords('부산에서 오사카 항공권')).toMatchObject({
        place: '오사카',
        from: '부산',
      });
    });

    it('⚠️ 순서가 아니라 조사를 믿는다 — "오사카 갈건데 인천에서 출발"', () => {
      // 순서로 읽으면 이 사람은 오사카에서 인천 가는 항공권을 받는다.
      expect(fromKeywords('오사카 갈건데 인천에서 출발하는 항공권')).toMatchObject({
        place: '오사카',
        from: '인천',
      });
    });

    it('공항이라고 말해도 같다 — 사전은 도시만 들고 있다', () => {
      expect(fromKeywords('인천공항에서 오사카 항공권')).toMatchObject({
        place: '오사카',
        from: '인천',
      });
    });

    it('편도·무시 조건은 그대로 딸려 온다', () => {
      expect(fromKeywords('부산에서 다낭 편도 항공권 2명')).toMatchObject({
        place: '다낭',
        from: '부산',
        tripType: 'ow',
      });
      expect(fromKeywords('부산에서 다낭 편도 항공권 2명')?.ignored).toContain('2명');
    });

    it('단서가 모자라면 모델에 넘긴다', () => {
      // 목적지가 없다 — 도시가 하나뿐이다.
      expect(fromKeywords('서울에서 출발하는 항공권')).toBeNull();
      // "에서" 가 도시에 안 붙었다. 어느 쪽이 출발지인지 모른다.
      expect(fromKeywords('여기에서 오사카 도쿄 항공권')).toBeNull();
      // 호텔의 "에서" 는 출발지가 아니라 목적지다.
      expect(fromKeywords('제주에서 묵을 호텔')).toBeNull();
      expect(fromKeywords('오사카에서 가장 좋은 호텔')).toBeNull();
    });
  });

  it('⚠️ 항공권은 도시가 둘이면 앞이 출발지다 — "부산 하노이 항공권"', () => {
    // 실제로 이렇게 들어왔다. 긴 쪽(하노이)만 남기고 부산을 버려서 부산 사람에게
    // 서울 출발 항공권이 나갔고, 추측했다는 고지조차 안 붙었다.
    expect(fromKeywords('부산 하노이 항공권 추천해줘')).toMatchObject({
      intent: 'flight',
      place: '하노이',
      from: '부산',
    });
    expect(fromKeywords('대구 다낭 편도 항공권')).toMatchObject({
      place: '다낭',
      from: '대구',
      tripType: 'ow',
    });
  });

  it('⚠️ 항공사 이름은 출발지가 아니다 — "제주항공 타고 오사카"', () => {
    // 앞 도시를 출발지로 읽기 때문에, 안 지우면 오사카 가는 사람이 제주 출발이 된다.
    expect(fromKeywords('제주항공 타고 오사카 항공권')).toMatchObject({
      place: '오사카',
      from: null,
    });
    expect(fromKeywords('에어부산 다낭 항공권')).toMatchObject({ place: '다낭', from: null });
  });

  /**
   * ⚠️ **"도쿄 신주쿠 호텔" 이 도쿄 호텔로 검색되고 있었다.**
   *
   * 사전은 도시까지만 안다. 아는 도시 하나를 찾으면 거기서 확정하고 나머지를
   * 버렸으므로, 신주쿠는 **모델에 갈 기회조차 없었다** — 그리고 사용자는 자기가
   * 물은 것과 다른 결과를 받은 줄 모른다. 조용히 틀리는 게 가장 나쁜 실패다.
   *
   * 도시 없이 세부 지역만 말하면("신주쿠 호텔") 원래 멀쩡했다. 도시를 같이 붙여
   * 말한 사람만 손해를 봤다.
   */
  describe('도시 뒤에 붙은 세부 지역', () => {
    /**
     * **사전에 있는 동네는 모델을 안 탄다.**
     *
     * 모델에 넘기는 것만으로는 모자랐다 — 그 경로가 카카오 응답 예산을 넘겨
     * "어떤 여행을 찾으시나요?" 로 떨어졌고, 사용자는 **도움말에 적힌 예시를 그대로
     * 쳤는데도** 이해 못 한다는 답을 받았다. 자주 나오는 동네는 사전이 받는다
     * ([area-table.ts](../src/modules/places/area-table.ts)).
     */
    it('아는 동네는 사전에서 끝낸다 — 부모 도시까지 같이 들고 나온다', () => {
      expect(fromKeywords('도쿄 신주쿠 호텔 찾아줘')).toMatchObject({
        intent: 'hotel',
        place: '신주쿠',
        placeHint: { kind: 'area', parentName: '도쿄' },
      });
      expect(fromKeywords('오사카 도톤보리 호텔')).toMatchObject({ place: '도톤보리' });
      expect(fromKeywords('부산 해운대 호텔')).toMatchObject({
        place: '해운대',
        placeHint: { kind: 'area', parentName: '부산' },
      });
    });

    it('도시 없이 동네만 말해도 된다 — "해운대 호텔"', () => {
      expect(fromKeywords('해운대 호텔')).toMatchObject({
        place: '해운대',
        placeHint: { parentName: '부산' },
      });
    });

    /**
     * ⚠️ **항공권은 동네가 아니라 도시로 간다.** 동네에는 공항이 없어서 노선을
     *    못 만들고 카드가 빈다. "도쿄 신주쿠 항공권" 이 원하는 건 도쿄행이다.
     */
    it('항공권은 부모 도시로 올려 잡는다', () => {
      expect(fromKeywords('도쿄 신주쿠 항공권')).toMatchObject({
        intent: 'flight',
        place: '도쿄',
      });
    });

    it('사전에 없는 동네는 여전히 모델에 넘긴다', () => {
      expect(fromKeywords('도쿄 기타센주 호텔')).toBeNull();
    });

    /** 말한 도시에 속한 동네만 받는다. 아니면 말하지도 않은 지역으로 검색하게 된다. */
    it('도시와 동네가 안 맞으면 사전에서 끝내지 않는다', () => {
      expect(fromKeywords('도쿄 해운대 호텔')).toBeNull();
    });

    it('도메인 말·서술어는 지명이 아니다 — 평범한 문장은 그대로 0원이다', () => {
      for (const plain of [
        '오사카 호텔 추천해줘',
        '오사카 가는 항공권',
        '도쿄 맛집 알려줘',
        '오사카 근처 호텔',
        '도쿄 시내 호텔',
        '오사카 조용한 호텔',
        '오사카 호텔 싼 곳 추천',
      ]) {
        expect(fromKeywords(plain)?.place).toBeTruthy();
      }
    });

    it('날짜·인원은 지명이 아니다', () => {
      expect(fromKeywords('오사카 4명 9월 22일 호텔')).toMatchObject({ place: '오사카' });
      expect(fromKeywords('오사카 2박3일 호텔')).toMatchObject({ place: '오사카' });
    });

    it('나라 + 도시는 그대로 도시다 — "일본 오사카 호텔"', () => {
      // 뒤에 오는 말이 도메인 말이면 세부 지역이 아니다. 0원 경로가 살아 있어야 한다.
      expect(fromKeywords('일본 오사카 호텔')).toMatchObject({ place: '오사카' });
    });

    it('아는 도시가 뒤에 와도 세부 지역으로 치지 않는다', () => {
      // "부산 하노이 항공권" 은 노선이다 — 하노이는 사전에 있으므로 여기 안 걸린다.
      expect(fromKeywords('부산 하노이 항공권')).toMatchObject({
        from: '부산',
        place: '하노이',
      });
    });
  });

  it('사전에 없는 지명도 모델에 넘긴다', () => {
    expect(fromKeywords('기타센주 호텔')).toBeNull();
  });

  it('붙여 쓴 나라도 알아본다 — "중국호텔"', () => {
    // ⚠️ 실제로 이게 들어왔다. 나라를 못 찾아 모델로 넘어갔고, 모델이 "중국호텔" 을
    //    통째로 지명으로 줘서 "중국호텔 호텔 정보를 …" 이 나갔다.
    expect(fromKeywords('중국호텔')).toMatchObject({ intent: 'hotel', place: '중국' });
    expect(fromKeywords('일본여행지 추천')).toMatchObject({ intent: 'attraction', place: '일본' });
    expect(fromKeywords('태국항공권')).toMatchObject({ intent: 'flight', place: '태국' });
  });

  it('⚠️ 나라 이름이 들어간 흔한 말은 나라로 보지 않는다', () => {
    // "미국식" 에서 '식' 을 떼면 브런치 이야기가 미국 여행이 된다. 도메인 말만 뗀다.
    expect(fromKeywords('미국식 브런치 맛집')).toBeNull();
    expect(fromKeywords('한국인이 좋아하는 호텔')?.place).not.toBe('한국');
  });

  it('리조트도 숙소로 본다', () => {
    expect(intentFromKeywords('오사카 리조트')).toBe('hotel');
    expect(TRAVEL_HINT.test('오사카 리조트 추천')).toBe(true);
  });
});

describe('대표 명령어 (/호텔 · /항공권 · /여행지)', () => {
  it('명령어 뒤의 한 단어는 지명이다 — 사전에 없어도 모델을 안 부른다', () => {
    expect(fromCommand('여행지 도톤보리')).toMatchObject({
      intent: 'attraction',
      place: '도톤보리',
    });
    expect(fromCommand('호텔 오사카')).toMatchObject({ intent: 'hotel', place: '오사카' });
    expect(fromCommand('항공권 후쿠오카')).toMatchObject({ intent: 'flight', place: '후쿠오카' });
  });

  it('슬래시를 붙여 쳐도 같다 — 메뉴에서 고르면 슬래시가 없지만 직접 치기도 한다', () => {
    expect(fromCommand('/여행지 오사카')).toMatchObject({ intent: 'attraction', place: '오사카' });
    expect(fromCommand('/호텔 오사카')).toMatchObject({ intent: 'hotel', place: '오사카' });
    expect(fromCommand('/항공권 오사카')).toMatchObject({ intent: 'flight', place: '오사카' });
    expect(fromCommand('/여행지 도톤보리')).toMatchObject({
      intent: 'attraction',
      place: '도톤보리',
    });
  });

  it('⚠️ 서술어를 지명으로 등록하지 않는다', () => {
    // 이걸 통과시키면 places 테이블에 "추천해줘" 가 지역으로 박힌다.
    expect(fromCommand('호텔 추천해줘')).toBeNull();
    expect(fromCommand('항공권 알려줘')).toBeNull();
    expect(fromCommand('여행지 어디')).toBeNull();
  });

  it('여러 단어면 모델에 넘긴다 — 지명인지 문장인지 여기선 못 가린다', () => {
    expect(fromCommand('호텔 예약 어떻게 해?')).toBeNull();
    expect(fromCommand('여행지 오사카 추천해줘')).toBeNull();
  });

  it('명령어만 보내면 지명이 없다 → 되묻기로 간다', () => {
    expect(fromCommand('여행지')).toBeNull();
  });
});

describe('무시한 조건 추출', () => {
  it('날짜·인원·예산을 사용자가 쓴 그대로 담는다', () => {
    const found = ignoredConditions('오사카 호텔 4명 9월 22일~24일 2박 30만원대');

    expect(found).toEqual(expect.arrayContaining(['4명', '2박', '30만원대']));
    expect(found.some((c) => c.includes('9월'))).toBe(true);
  });

  it('"인천" 을 인원으로 읽지 않는다', () => {
    expect(ignoredConditions('인천에서 오사카 항공권')).toEqual([]);
  });

  it('같은 조건은 한 번만 남는다', () => {
    expect(mergeIgnored(['4명', '4 명'], ['4명', '2박'])).toEqual(['4명', '2박']);
  });

  /**
   * ⚠️ **테마도 반영하지 않는다.** 관광지는 지역만 보고 추천하고, 호텔·항공권도
   *    테마로 거르지 않는다. 날짜·인원은 고지하면서 테마만 침묵하면 사용자는
   *    **그것만 반영된 줄 안다** — 고지 누락이 가장 나쁜 실패다.
   */
  describe('테마', () => {
    it.each([
      ['오사카 아이랑 갈 만한 관광지 추천해줘', '아이랑'],
      ['후쿠오카 가족이랑 갈 관광지', '가족이랑'],
      ['친구들이랑 갈 오사카 관광지', '친구들이랑'],
      ['다낭 커플 여행 관광지', '커플'],
      ['오사카 혼자 갈 만한 곳', '혼자'],
      ['교토 야경 좋은 곳 추천해줘', '야경'],
      ['오사카 조용한 호텔', '조용한'],
    ])('%s → %s', (utterance, expected) => {
      expect(ignoredConditions(utterance)).toContain(expected);
    });

    it('테마가 없는 평범한 발화는 건드리지 않는다', () => {
      for (const plain of [
        '도쿄 관광지 추천해줘',
        '오사카 호텔 추천해줘',
        '부산에서 오사카 항공권 찾아줘',
        '인천공항 근처 호텔',
      ]) {
        expect(ignoredConditions(plain)).toEqual([]);
      }
    });
  });
});

/**
 * **모델이 준 "반영하지 않은 조건" 은 걸러서 쓴다.**
 *
 * 운영에서 "도쿄 신주쿠 호텔 찾아줘" 가 `["호텔","찾아줘","도쿄","신주쿠"]` 로 돌아왔고,
 * 사용자는 **"일부 조건(호텔, 찾아줘, 도쿄, 신주쿠)은 반영되지 않았어요"** 를 받았다 —
 * 지역도 도메인도 멀쩡히 반영했는데 안 했다고 말한 꼴이다. 게다가 그 값이 발화 해시로
 * 7일간 굳는다(INTENT_CACHE_TTL_MINUTES).
 */
describe('모델이 준 조건 거르기', () => {
  it('발화를 통째로 담아 보내면 전부 버린다', () => {
    expect(usableIgnored(['호텔', '찾아줘', '도쿄', '신주쿠'], '도쿄 신주쿠 호텔 찾아줘')).toEqual(
      [],
    );
  });

  it('진짜 조건은 남긴다 — 날짜·인원·예산·테마', () => {
    const utterance = '오사카 호텔 4명 아이랑 11월 20일 10만원 이하';
    expect(usableIgnored(['4명', '아이랑', '11월 20일', '10만원', '오사카', '호텔'], utterance)).toEqual(
      ['4명', '아이랑', '11월 20일', '10만원'],
    );
  });

  /** ⚠️ 말하지도 않은 조건을 "반영 안 했다" 고 하면 사용자는 멀쩡한 결과를 의심한다. */
  it('발화에 없던 말은 버린다 — 모델이 지어낸 값', () => {
    expect(usableIgnored(['4명'], '오사카 호텔 추천해줘')).toEqual([]);
  });

  it('빈 값·공백은 조용히 버린다', () => {
    expect(usableIgnored(['', '   '], '오사카 호텔')).toEqual([]);
  });
});

describe('IntentService', () => {
  let service: IntentService;
  let openai: FakeOpenAiService;

  beforeEach(async () => {
    openai = new FakeOpenAiService();
    const moduleRef = await Test.createTestingModule({
      imports: [AppConfigModule, DatabaseModule, IntentModule],
    })
      .overrideProvider(OpenAiService)
      .useValue(openai)
      .compile();

    service = moduleRef.get(IntentService);
    service.clearMemory();
  });

  it('사전으로 끝나는 발화에는 모델을 부르지 않는다', async () => {
    const parsed = await service.extract('오사카 호텔 추천해줘');

    expect(parsed).toMatchObject({ intent: 'hotel', place: '오사카' });
    expect(openai.calls).toHaveLength(0);
  });

  it('대표 명령어는 사전에 없는 지명도 모델 없이 끝낸다', async () => {
    const parsed = await service.extract('여행지 도톤보리');

    expect(parsed).toMatchObject({ intent: 'attraction', place: '도톤보리' });
    expect(openai.calls).toHaveLength(0);
  });

  it('노선을 말한 항공권도 사전으로 끝난다 — 모델을 부르지 않는다', async () => {
    const parsed = await service.extract('부산에서 오사카 가는 항공권');

    expect(parsed).toMatchObject({ intent: 'flight', place: '오사카', from: '부산' });
    expect(openai.calls).toHaveLength(0);
  });

  it('호텔의 "에서" 는 여전히 모델이 가른다 — 그건 출발지가 아니다', async () => {
    const parsed = await service.extract('도톤보리에서 가까운 호텔');

    expect(parsed).toMatchObject({ intent: 'hotel', place: '도톤보리' });
    expect(openai.calls).toHaveLength(1);
  });

  it('"도쿄 신주쿠" 는 사전이 신주쿠로 끝낸다 — 도쿄로 검색되면 안 된다', async () => {
    const parsed = await service.extract('도쿄 신주쿠 호텔 찾아줘');

    expect(parsed).toMatchObject({ intent: 'hotel', place: '신주쿠' });
    // 사전에 있으므로 모델을 안 탄다. 예산을 넘길 일 자체가 없다.
    expect(openai.calls).toHaveLength(0);
  });

  it('사전에 없는 동네는 모델이 뽑는다 — 도시로 뭉개면 안 된다', async () => {
    const parsed = await service.extract('도쿄 기타센주 호텔 찾아줘');

    expect(parsed).toMatchObject({ intent: 'hotel', place: '기타센주' });
    expect(openai.calls).toHaveLength(1);
  });

  /**
   * ⚠️ **같은 모델에게 같은 지명을 두 번 묻고 있었다.**
   *
   * 발화에서 "신주쿠" 를 뽑는 데 한 번(parsed_intent), 그 신주쿠가 어디인지 묻는 데
   * 또 한 번(place_lookup). 둘 다 최대 4초인데 **직렬**이라 카카오 5초 예산을 넘겼고,
   * 그때 사용자는 아무 말풍선도 못 받았다. 첫 호출이 이미 그 지명을 읽고 있으므로
   * 거기서 같이 받아온다.
   */
  describe('지역 정보를 발화 해석과 한 번에 받는다', () => {
    it('모델이 준 지역 정보를 placeHint 로 들고 나온다', async () => {
      const parsed = await service.extract('도쿄 기타센주 호텔 찾아줘');

      expect(parsed).toMatchObject({ intent: 'hotel', place: '기타센주' });
      expect(parsed.placeHint).toMatchObject({
        canonicalName: '기타센주',
        kind: 'area',
        parentName: '도쿄',
      });
      expect(openai.calls).toHaveLength(1);
    });

    it('사전으로 끝난 발화에는 힌트가 없다 — 모델을 안 탔으니 당연하다', async () => {
      const parsed = await service.extract('오사카 호텔 추천해줘');

      expect(parsed.placeHint).toBeNull();
      expect(openai.calls).toHaveLength(0);
    });

    /**
     * ⚠️ **캐시에도 같이 넣어야 한다.** 안 넣으면 캐시를 맞은 발화만 지역 정보를
     *    잃고 places 가 모델을 한 번 더 부른다 — 캐시가 느려지는 거꾸로 된 상황이다.
     */
    it('캐시를 맞아도 힌트가 살아 있다', async () => {
      await service.extract('도쿄 기타센주 호텔 찾아줘');
      const again = await service.extract('도쿄 기타센주 호텔 찾아줘!');

      expect(again.placeHint?.canonicalName).toBe('기타센주');
      expect(openai.calls).toHaveLength(1);
    });
  });

  it('같은 문장을 두 번 파싱하지 않는다 — 단톡방은 같은 말이 반복된다', async () => {
    await service.extract('도톤보리에서 가까운 호텔');
    await service.extract('도톤보리에서  가까운 호텔!');

    expect(openai.calls).toHaveLength(1);
  });

  it('모델이 뻗어도 의도가 분명하면 지역만 되묻는다', async () => {
    openai.failNext = true;

    // 사전이 모르는 지명이라 모델이 유일한 길이다 — 그 모델이 뻗었다.
    const parsed = await service.extract('기타센주 호텔 알려줘');

    // 도움말 카드를 주면 "나는 호텔을 물었는데 왜 메뉴가 나오지?" 가 된다.
    expect(parsed).toMatchObject({ intent: 'hotel', place: null });
  });

  it('사전에 있는 동네는 모델이 뻗어도 멀쩡하다', async () => {
    openai.failNext = true;

    const parsed = await service.extract('시부야 호텔 알려줘');

    // 모델을 아예 안 타므로 모델 장애와 무관하다. 사전을 둔 보람이 여기 있다.
    expect(parsed).toMatchObject({ intent: 'hotel', place: '시부야' });
    expect(openai.calls).toHaveLength(0);
  });

  it('의도도 못 잡으면 unknown 이다 — 5초를 넘기는 것보다 낫다', async () => {
    openai.failNext = true;

    const parsed = await service.extract('오사카 여행 어때');

    expect(parsed.intent).toBe('unknown');
  });

  it('unknown 은 캐싱하지 않는다 — 모델이 한 번 헛돈 걸 일주일씩 굳히면 안 된다', async () => {
    openai.failNext = true;
    await service.extract('도톤보리 호텔 추천해줘');

    const retry = await service.extract('도톤보리 호텔 추천해줘');

    expect(retry.intent).toBe('hotel');
    expect(retry.place).toBe('도톤보리');
  });

  it('모델이 날짜를 빠뜨려도 고지는 나간다 — 정규식으로 한 번 더 훑는다', async () => {
    const parsed = await service.extract('부산에서 오사카 항공권 3박4일');

    expect(parsed.ignored).toContain('3박4일'.match(/\d+\s*박(?:\s*\d+\s*일)?/)![0]);
  });
});

describe('조사', () => {
  it('받침에 따라 을/를 을 고른다', () => {
    // ⚠️ "관광지을 찾으세요?" 가 실제로 나갔다. 문구에 조사를 박아두면 안 된다.
    expect(withObjectParticle('관광지')).toBe('관광지를');
    expect(withObjectParticle('호텔')).toBe('호텔을');
    expect(withObjectParticle('항공권')).toBe('항공권을');
    expect(withObjectParticle('오사카 호텔')).toBe('오사카 호텔을');
    expect(withObjectParticle('도톤보리 관광지')).toBe('도톤보리 관광지를');
    // 한글이 아니면 받침 없는 것으로 본다
    expect(withObjectParticle('Osaka Hotel')).toBe('Osaka Hotel를');
  });
});
