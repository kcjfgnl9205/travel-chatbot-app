import { BadRequestException } from '@nestjs/common';

import { resolveStay } from '../src/modules/hotel/search-url';
import { cleanTags, sourceTextOf } from '../src/modules/v2/ai/place-enrich.service';
import { applyRerank, cityOf, rankInput } from '../src/modules/v2/ai/place-rank.service';
import { dot, normalize, toBuffer, toVector } from '../src/modules/v2/ai/embedding.service';
import { missingOf, normalizeQuery } from '../src/modules/v2/ai/query-analyzer.service';
import { ParsedQuery } from '../src/modules/v2/ai/query.types';
import { parseFacilities, parseHours, parseTags } from '../src/modules/v2/admin/places-admin.controller';
import { PLACE_COLUMNS } from '../src/modules/v2/admin/resources';
import { parseBody, toApi } from '../src/modules/v2/admin/resource';
import { categoryLabel, flightBrowseCard, flightCard, flightCheapestCard, placesNotice, stayLine } from '../src/modules/v2/kakao/cards';
import { V2AnswerService, textOf } from '../src/modules/v2/kakao/answer.service';
import { IssuedLink } from '../src/modules/v2/links/outbound-link.service';
import { addMonths, cycleOffset, monthLabel, monthOf, addDays, resolveDate, resolveMonth, shortDate, seoulMonth } from '../src/modules/v2/recommend/dates';
import { DATED_PRICE_MAX_AGE_MS, MONTH_PRICE_MAX_AGE_MS, V2FlightService, countryOf, defaultAirport, resolveEnd } from '../src/modules/v2/recommend/flight.service';
import { Meta, RegionRow, resolveRegion, subtreeIds } from '../src/modules/v2/recommend/meta.service';
import { categoriesOf, linkOf, pickTop, searchedCategories, stayOfQuery } from '../src/modules/v2/recommend/place-search.service';
import { isPlainQuery } from '../src/modules/v2/recommend/plain-query';
import { AUTO_PENALTY, boundingBox, formatDistance, rank, tagScore, wantedTags } from '../src/modules/v2/recommend/scoring';

const region = (id: number, name: string, level: RegionRow['level'], parent: number | null, aliases: string[] = []): RegionRow => ({
  id,
  parent_id: parent,
  level,
  name,
  aliases,
  country_code: 'KR',
  timezone: 'Asia/Seoul',
});

const META: Meta = {
  categories: [
    { code: 'BEACH', name: '바다', sort_order: 1 },
    { code: 'RESTAURANT', name: '맛집', sort_order: 3 },
    { code: 'CAFE', name: '카페', sort_order: 4 },
    { code: 'STAY', name: '숙소', sort_order: 6 },
  ],
  tags: [
    { id: 1, type: 'COMPANION', name: '연인' },
    { id: 2, type: 'MOOD', name: '로맨틱' },
    { id: 3, type: 'THEME', name: '오션뷰' },
    { id: 4, type: 'MOOD', name: '조용한' },
  ],
  facilities: [
    { id: 1, name: '수영장' },
    { id: 2, name: '주차' },
  ],
  regions: [
    region(1, '대한민국', 'COUNTRY', null),
    region(2, '강원', 'STATE', 1, ['강원도']),
    region(3, '강릉', 'CITY', 2, ['강능', 'gangneung']),
    region(4, '경포', 'DISTRICT', 3),
    region(5, '안목', 'DISTRICT', 3),
    region(6, '속초', 'CITY', 2),
  ],
  flightCities: [
    { code: 'SEL', name: '서울', country_code: 'KR', aliases: ['인천'], region_id: null, provider_codes: { defaultAirport: 'ICN' } },
    { code: 'OSA', name: '오사카', country_code: 'JP', aliases: null, region_id: null, provider_codes: null },
    { code: 'YNY', name: '양양', country_code: 'KR', aliases: null, region_id: 2, provider_codes: null },
  ],
  airports: [
    { code: 'GMP', city_code: 'SEL', name: '김포', aliases: null },
    { code: 'ICN', city_code: 'SEL', name: '인천국제공항', aliases: ['인천공항'] },
    { code: 'KIX', city_code: 'OSA', name: '간사이', aliases: null },
    { code: 'ITM', city_code: 'OSA', name: '이타미', aliases: null },
    { code: 'YNY', city_code: 'YNY', name: '양양', aliases: null },
  ],
};

describe('v2 점수', () => {
  it('말한 느낌·동행은 1.0, 짐작한 느낌은 0.3 — 겹치면 큰 쪽', () => {
    const wanted = wantedTags({ explicitTags: ['오션뷰'], inferredTags: ['로맨틱', '오션뷰'], companion: '연인' });
    expect(Object.fromEntries(wanted)).toEqual({ 오션뷰: 1, 로맨틱: 0.3, 연인: 1 });
  });

  it('태그 점수 = Σ(점수 × 가중치) ÷ Σ가중치', () => {
    const wanted = new Map([['오션뷰', 1], ['로맨틱', 0.3]]);
    expect(tagScore(new Map([['오션뷰', 0.9]]), wanted)).toBeCloseTo(0.9 / 1.3);
    expect(tagScore(new Map(), new Map())).toBe(0);
  });

  it('유사도는 후보 안에서 0~1 로 펴고, AUTO 는 × 0.9', () => {
    const tags = new Map<string, number>();
    const ranked = rank(
      [
        { id: 1, similarity: 0.3, tags, popularity: 0, auto: false },
        { id: 2, similarity: 0.32, tags, popularity: 0, auto: true },
        { id: 3, similarity: null, tags, popularity: 1, auto: false },
      ],
      new Map([['조용한', 1]]),
    );
    expect(ranked.map((r) => r.id)).toEqual([2, 3, 1]);
    expect(ranked[0].score).toBeCloseTo(0.5 * AUTO_PENALTY);
    expect(ranked.find((r) => r.id === 1)!.similarity).toBe(0);
  });

  it('원한 태그가 없으면 태그 몫이 인기도로 간다 — 유명한 곳이 앞선다', () => {
    const tags = new Map<string, number>();
    const inputs = [
      { id: 1, similarity: 0.4, tags, popularity: 0.2, auto: false },
      { id: 2, similarity: 0.34, tags, popularity: 1, auto: false },
      { id: 3, similarity: 0.3, tags, popularity: 0.1, auto: false },
    ];
    const plain = rank(inputs, new Map());
    expect(plain.map((r) => r.id)).toEqual([2, 1, 3]);
    expect(plain[0].score).toBeCloseTo(0.4 * 0.5 + 0.5);
    // 느낌을 말했으면 원래 비율 그대로다.
    expect(rank(inputs, new Map([['조용한', 1]])).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('조건 없는 질문이면 유사도가 꼴찌여도 유명한 곳이 앞선다', () => {
    const tags = new Map<string, number>();
    // 운영에서 "강릉 바다" 를 물었을 때의 값이다. 경포해수욕장이 10위였다.
    const inputs = [
      { id: 1, similarity: 1, tags, popularity: 0.64, auto: true },
      { id: 2, similarity: 0, tags, popularity: 1, auto: true },
    ];
    expect(rank(inputs, new Map()).map((r) => r.id)).toEqual([1, 2]);
    expect(rank(inputs, new Map(), true).map((r) => r.id)).toEqual([2, 1]);
    // 느낌을 말했으면 plain 이어도 원래 비율이다.
    const wanted = new Map([['조용한', 1]]);
    expect(rank(inputs, wanted, true)).toEqual(rank(inputs, wanted));
  });

  it('지역·종류만 물은 질문을 가린다 — 모르는 말이 남으면 아니다', () => {
    const gangneung = META.regions.find((r) => r.name === '강릉')!;
    const plain = (text: string) => isPlainQuery(text, gangneung, META);
    for (const text of ['강릉의 바다를 추천해 주세요.', '강원 강릉 관광지를 추천해줘.', '강릉에서 가볼 만한 곳을 알려주세요', '강릉 유명한 맛집 추천']) {
      expect([text, plain(text)]).toEqual([text, true]);
    }
    for (const text of ['강릉 흑돼지 맛집을 추천해줘.', '강릉에서 일출 보기 좋은 바다', '비 오는 날 강릉 관광지', '속초 바다 추천', '']) {
      expect([text, plain(text)]).toEqual([text, false]);
    }
  });

  it('관광지를 물으면 바다도 찾고, 바다를 물으면 바다만 찾는다', () => {
    const meta = { ...META, categories: [...META.categories, { code: 'ATTRACTION', name: '관광지', sort_order: 9 }] };
    expect(searchedCategories(['ATTRACTION'], meta)).toEqual(['ATTRACTION', 'BEACH']);
    expect(searchedCategories(['ATTRACTION', 'BEACH'], meta)).toEqual(['ATTRACTION', 'BEACH']);
    expect(searchedCategories(['BEACH'], meta)).toEqual(['BEACH']);
    expect(searchedCategories(['CAFE'], meta)).toEqual(['CAFE']);
  });

  it('거리 표시와 위경도 폭', () => {
    expect(formatDistance(340)).toBe('340m');
    expect(formatDistance(1250)).toBe('1.3km');
    const box = boundingBox(37.8, 2000);
    expect(box.dLat).toBeCloseTo(2000 / 111_320);
    expect(box.dLng).toBeGreaterThan(box.dLat);
  });

  it('시설이 확인된 곳을 먼저, 모자라면 확인 안 된 곳으로 채운다', () => {
    const scored = [1, 2, 3, 4].map((id) => ({ id, score: 1 - id / 10, similarity: 0, tagScore: 0 }));
    const unconfirmed = new Map([[1, ['수영장']], [2, []], [3, ['수영장']], [4, []]]);
    expect(pickTop(scored, unconfirmed, 3).map((s) => s.id)).toEqual([2, 4, 1]);
    expect(pickTop(scored, unconfirmed, 2).map((s) => s.id)).toEqual([2, 4]);
  });
});

describe('v2 임베딩 바이트', () => {
  it('Float32 → BLOB → Float32 가 같고, 길이가 다르면 내적 0', () => {
    const v = normalize(Float32Array.from([3, 4]));
    const back = toVector(toBuffer(v));
    expect(Array.from(back)).toEqual(Array.from(v));
    expect(dot(v, back)).toBeCloseTo(1);
    expect(dot(v, Float32Array.from([1, 0, 0]))).toBe(0);
    // Buffer 풀의 어긋난 위치에서 와도 읽힌다.
    const pooled = Buffer.concat([Buffer.from([1]), toBuffer(v)]).subarray(1);
    expect(Array.from(toVector(pooled))).toEqual(Array.from(v));
  });
});

describe('v2 날짜', () => {
  it('연도가 없으면 오늘 이후 가장 가까운 날', () => {
    expect(resolveDate({ month: 1, day: 12 }, '2026-12-23')).toBe('2027-01-12');
    expect(resolveDate({ month: 12, day: 30 }, '2026-12-23')).toBe('2026-12-30');
    expect(resolveDate({ month: 12, day: 23 }, '2026-12-23')).toBe('2026-12-23');
  });

  it('없는 날짜는 고치지 않고 null', () => {
    expect(resolveDate({ month: 2, day: 30 }, '2026-12-23')).toBeNull();
    expect(resolveDate({ month: null, day: 3 }, '2026-12-23')).toBeNull();
  });

  it('더하기와 짧은 표시', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(shortDate('2027-01-12')).toBe('1/12(화)');
  });

  it('달 계산 — 해를 넘어간다', () => {
    expect(addMonths('2026-12', 0)).toBe('2026-12');
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2026-12', 11)).toBe('2027-11');
    expect(addMonths('2026-12', 12)).toBe('2027-12');
    expect(monthOf('2027-01-12')).toBe('2027-01');
    expect(monthLabel('2027-02')).toBe('2027년 2월');
    // UTC 로는 23일 밤이지만 한국은 이미 24일이다.
    expect(seoulMonth(new Date('2026-11-30T16:00:00.000Z'))).toBe('2026-12');
  });

  /**
   * ⚠️ 12 일에 꼭 한 바퀴여야 한다. 한 달이라도 빠지면 그 달은 영영 값이 안 들어오고,
   *    겹치면 다른 달이 그만큼 밀린다.
   */
  it('수집 순번은 12일에 정확히 한 바퀴 돈다', () => {
    const seen = Array.from({ length: 12 }, (_, i) => cycleOffset(new Date(Date.UTC(2026, 11, 24 + i))));
    expect(new Set(seen).size).toBe(12);
    expect(cycleOffset(new Date(Date.UTC(2026, 11, 36)))).toBe(seen[0]);
    // 한국 날짜 기준이다 — UTC 자정 직전과 직후가 같은 날이면 순번도 같다.
    expect(cycleOffset(new Date('2026-12-24T16:00:00.000Z'))).toBe(
      cycleOffset(new Date('2026-12-25T05:00:00.000Z')),
    );
  });
});

describe('v2 항공 예상가 — 어느 달을 쓰나', () => {
  const ROW = { id: 7, depart_month: '2027-02', price_per_adult: 318400, currency: 'KRW', fetched_at: 'x' };
  const DATED = {
    id: 9, depart_date: '2027-02-10', return_date: '2027-02-13', price_per_adult: 289000, currency: 'KRW', fetched_at: 'x',
  };
  const repo = () => ({
    datedPrice: jest.fn().mockResolvedValue(undefined),
    monthPrice: jest.fn().mockResolvedValue(undefined),
    nearestMonthPrice: jest.fn().mockResolvedValue(undefined),
    insertSearch: jest.fn().mockResolvedValue(1),
  });
  const parsed = (flight: Record<string, unknown>, nights: number | null = 3) =>
    ({
      nights,
      flight: {
        origin: '서울', destination: '오사카', departYear: null, departMonth: null, departDay: null,
        oneWay: false, adults: 1, children: 0, infants: 0, extraConditions: [], ...flight,
      },
    }) as never;
  const ctx = { meta: META, today: '2026-12-24', userId: null, utterance: 'x' };

  it('날짜를 말했으면 그 달만 본다 — 없으면 예상가 없이 링크만', async () => {
    const r = repo();
    const plan = await new V2FlightService(r as never).plan(parsed({ departMonth: 2, departDay: 10 }), ctx);
    expect(r.monthPrice).toHaveBeenCalledWith(
      expect.objectContaining({ originCity: 'SEL', destCity: 'OSA', month: '2027-02', maxAgeMs: MONTH_PRICE_MAX_AGE_MS }),
    );
    expect(r.nearestMonthPrice).not.toHaveBeenCalled();
    expect(plan).toMatchObject({ kind: 'ok', departDate: '2027-02-10', price: null });
  });

  /**
   * ⚠️ 날짜를 **안 말한 것**과 **이상한 날짜를 말한 것**은 다르다. 안 말했으면 되물을
   *    일이 아니다 — 가장 가까운 달로 답한다.
   */
  it('날짜를 안 말하면 되묻지 않고 가장 가까운 달을 쓴다', async () => {
    const r = repo();
    r.nearestMonthPrice.mockResolvedValue(ROW);
    const plan = await new V2FlightService(r as never).plan(parsed({}, null), ctx);
    expect(r.nearestMonthPrice).toHaveBeenCalledWith(expect.objectContaining({ fromMonth: '2026-12' }));
    expect(r.monthPrice).not.toHaveBeenCalled();
    expect(plan).toMatchObject({
      kind: 'ok',
      departDate: null,
      returnDate: null,
      price: { perAdult: 318400, month: '2027-02' },
    });
    // 날짜가 없어도 링크는 나간다 — 판매처가 기본 날짜로 연다.
    expect((plan as { links: unknown[] }).links.length).toBeGreaterThan(0);
  });

  /**
   * 날짜를 말했으면 **그 일정의 날짜별 가격이 먼저**다. 가는 날·오는 날이 둘 다 같아야 쓰고,
   * 보여준 행은 `price_id` 로 남긴다 (월별 칸은 비운다).
   */
  it('날짜별 가격이 그 일정에 정확히 있으면 그것을 먼저 쓴다', async () => {
    const r = repo();
    r.datedPrice.mockResolvedValue(DATED);
    r.monthPrice.mockResolvedValue(ROW);
    const plan = await new V2FlightService(r as never).plan(parsed({ departMonth: 2, departDay: 10 }), ctx);
    expect(r.datedPrice).toHaveBeenCalledWith(
      expect.objectContaining({
        originCity: 'SEL', destCity: 'OSA', departDate: '2027-02-10', returnDate: '2027-02-13',
        maxAgeMs: DATED_PRICE_MAX_AGE_MS,
      }),
    );
    expect(r.monthPrice).not.toHaveBeenCalled();
    expect(plan).toMatchObject({ price: { basis: 'date', perAdult: 289000, month: '2027-02' } });
    expect(r.insertSearch).toHaveBeenCalledWith(
      expect.objectContaining({ priceId: 9, monthPriceId: null, shownPrice: 289000 }),
    );
  });

  it('날짜별이 없으면 그 달 최저가로 넘어간다', async () => {
    const r = repo();
    r.monthPrice.mockResolvedValue(ROW);
    const plan = await new V2FlightService(r as never).plan(parsed({ departMonth: 2, departDay: 10 }), ctx);
    expect(r.datedPrice).toHaveBeenCalled();
    expect(plan).toMatchObject({ price: { basis: 'month', perAdult: 318400, month: '2027-02' } });
    expect(r.insertSearch).toHaveBeenCalledWith(expect.objectContaining({ priceId: null, monthPriceId: 7 }));
  });

  /** 오는 날이 정해지지 않으면(날짜 미정) 일정이 없으므로 날짜별을 찾지 않는다. */
  it('날짜를 안 말하면 날짜별은 찾지 않는다', async () => {
    const r = repo();
    await new V2FlightService(r as never).plan(parsed({}, null), ctx);
    expect(r.datedPrice).not.toHaveBeenCalled();
  });

  it('말한 날짜가 지났거나 없는 날이면 그때는 되묻는다', async () => {
    const svc = new V2FlightService(repo() as never);
    expect(await svc.plan(parsed({ departMonth: 2, departDay: 30 }), ctx)).toEqual({ kind: 'bad-date' });
    expect(await svc.plan(parsed({ departYear: 2020, departMonth: 2, departDay: 10 }), ctx)).toEqual({ kind: 'bad-date' });
  });

  it('편도에는 예상가를 붙이지 않는다 — 모으는 건 왕복 최저가뿐이다', async () => {
    const r = repo();
    r.nearestMonthPrice.mockResolvedValue(ROW);
    const plan = await new V2FlightService(r as never).plan(parsed({ oneWay: true }, null), ctx);
    expect(r.datedPrice).not.toHaveBeenCalled();
    expect(r.monthPrice).not.toHaveBeenCalled();
    expect(r.nearestMonthPrice).not.toHaveBeenCalled();
    expect(plan).toMatchObject({ price: null });
  });
});

/**
 * ⚠️ 되묻기를 줄인 두 갈래다. 출발지를 안 말하면 서울로 치고, 도착지를 안 말하면 갈 수
 *    있는 곳을 보여준다. 어느 쪽도 사람에게 다시 묻지 않는다 (DESIGN.md 12장).
 */
describe('v2 항공 — 출발지 기본값과 둘러보기', () => {
  const repo = () => ({
    monthPrice: jest.fn().mockResolvedValue(undefined),
    nearestMonthPrice: jest.fn().mockResolvedValue(undefined),
    insertSearch: jest.fn().mockResolvedValue(1),
    popularDests: jest.fn().mockResolvedValue([]),
    popularDestsAnywhere: jest.fn().mockResolvedValue([]),
    destMonthPrices: jest.fn().mockResolvedValue([]),
  });
  const parsed = (flight: Record<string, unknown>) =>
    ({
      nights: null,
      flight: {
        origin: null, destination: null, departYear: null, departMonth: null, departDay: null,
        oneWay: false, adults: 1, children: 0, infants: 0, extraConditions: [], ...flight,
      },
    }) as never;
  const ctx = { meta: META, today: '2026-12-24', userId: null, utterance: 'x' };

  it('출발지를 안 말하면 서울에서 — 해외면 인천으로 나간다', async () => {
    const plan = await new V2FlightService(repo() as never).plan(parsed({ destination: '오사카' }), ctx);
    expect(plan).toMatchObject({
      kind: 'ok',
      origin: { city: { code: 'SEL' }, searchAirport: 'ICN', label: '서울' },
      dest: { city: { code: 'OSA' } },
    });
    // 말하지 않은 공항을 말한 것으로 적지 않는다 — `airport` 는 그 뜻의 칸이다.
    expect((plan as { origin: { airport: unknown } }).origin.airport).toBeNull();
  });

  it('출발지를 안 말했는데 국내선이면 김포로 바뀐다', async () => {
    const plan = await new V2FlightService(repo() as never).plan(parsed({ destination: '양양' }), ctx);
    expect(plan).toMatchObject({
      kind: 'ok',
      origin: { city: { code: 'SEL' }, searchAirport: 'GMP' },
      dest: { city: { code: 'YNY' } },
    });
  });

  it('도착지를 안 말하면 갈 수 있는 곳을 보여준다', async () => {
    const r = repo();
    r.popularDests.mockResolvedValue([{ dest_city: 'OSA', priority: 100 }, { dest_city: 'YNY', priority: 30 }]);
    r.destMonthPrices.mockResolvedValue([
      { dest_city: 'OSA', depart_month: '2027-01', price_per_adult: 318400, currency: 'KRW' },
      // 같은 도시의 먼 달은 무시한다 — 도시별 첫 줄이 가장 가까운 달이다.
      { dest_city: 'OSA', depart_month: '2027-03', price_per_adult: 210000, currency: 'KRW' },
    ]);
    const plan = await new V2FlightService(r as never).plan(parsed({ origin: '인천공항' }), ctx);
    expect(r.popularDests).toHaveBeenCalledWith({ originCity: 'SEL', limit: 10 });
    expect(r.destMonthPrices).toHaveBeenCalledWith(
      expect.objectContaining({ originCity: 'SEL', destCities: ['OSA', 'YNY'], fromMonth: '2026-12' }),
    );
    expect(plan).toMatchObject({
      kind: 'browse',
      origin: { city: { code: 'SEL' } },
      dests: [
        { label: '오사카', price: { perAdult: 318400, month: '2027-01' } },
        // ⚠️ 값이 없어도 목록에 남긴다. 빼면 그 도시행이 아예 없는 것처럼 보인다.
        { label: '양양', price: null },
      ],
    });
    // 둘러보기는 검색이 아니다 — 기록하지 않는다.
    expect(r.insertSearch).not.toHaveBeenCalled();
  });

  it('그 출발지 노선이 없으면("원주에서 출발하는 항공권") 다른 데서 많이 찾는 도시 셋을 권한다', async () => {
    const r = repo();
    r.popularDestsAnywhere.mockResolvedValue([{ dest_city: 'OSA', priority: 100 }, { dest_city: 'SEL', priority: 90 }]);
    const plan = await new V2FlightService(r as never).plan(parsed({ origin: '양양' }), ctx);
    expect(r.popularDests).toHaveBeenCalledWith({ originCity: 'YNY', limit: 10 });
    expect(r.popularDestsAnywhere).toHaveBeenCalledWith({ excludeCity: 'YNY', limit: 3 });
    expect(plan).toMatchObject({ kind: 'browse', suggested: true, dests: [{ label: '오사카' }, { label: '서울' }] });
    // 노선 표가 통째로 비었으면 빈 목록 — 지금처럼 "모으지 못했어요" 로 안내한다.
    r.popularDestsAnywhere.mockResolvedValue([]);
    expect(await new V2FlightService(r as never).plan(parsed({ origin: '양양' }), ctx))
      .toMatchObject({ kind: 'browse', suggested: true, dests: [] });
  });

  it('그 출발지 노선이 있으면 권하지 않는다', async () => {
    const r = repo();
    r.popularDests.mockResolvedValue([{ dest_city: 'OSA', priority: 100 }]);
    const plan = await new V2FlightService(r as never).plan(parsed({ origin: '서울' }), ctx);
    expect(plan).toMatchObject({ kind: 'browse', suggested: false });
    expect(r.popularDestsAnywhere).not.toHaveBeenCalled();
  });

  it('둘 다 안 말하면 둘러보기도 못 한다 — 그때만 되묻는다', () => {
    expect(missingOf({ ...(parsed({}) as object), intent: 'FLIGHT_SEARCH' } as never))
      .toEqual(['flight.origin', 'flight.destination']);
  });
});

describe('v2 지역', () => {
  it('이름·별칭이 먼저, 공백·대소문자 무시', () => {
    expect(resolveRegion('강능', META.regions)?.id).toBe(3);
    expect(resolveRegion('Gang neung', META.regions)?.id).toBe(3);
    expect(resolveRegion('강원도', META.regions)?.id).toBe(2);
  });

  it('없으면 편집거리로 가까운 이름 (짧은 이름은 1글자까지)', () => {
    expect(resolveRegion('속초시', META.regions)?.id).toBe(6);
    expect(resolveRegion('부산', META.regions)).toBeNull();
    expect(resolveRegion(null, META.regions)).toBeNull();
  });

  it('하위 지역까지', () => {
    expect(subtreeIds(3, META.regions).sort()).toEqual([3, 4, 5]);
    expect(subtreeIds(2, META.regions).sort()).toEqual([2, 3, 4, 5, 6]);
  });
});

describe('v2 질의 분석 다듬기', () => {
  const raw = {
    intent: 'PLACE_RECOMMEND',
    rewrittenQuery: '강릉 바다 보이는 연인 카페',
    country: '대한민국',
    region: '강릉',
    categories: ['CAFE', 'NOPE'],
    companion: '연인',
    requiredFacilities: ['주차', '헬기장'],
    explicitTags: ['오션뷰', '없는태그'],
    inferredTags: ['로맨틱', '오션뷰', '연인'],
    nights: 2,
    days: null,
    startDate: { year: null, month: 1, day: 12 },
    adults: 2,
    referencePlaceIds: [7, 99],
    flight: { origin: 'x' },
    missing: ['region'],
  };

  it('목록 밖 값을 버리고, 말한 느낌은 짐작한 쪽에서 뺀다', () => {
    const q = normalizeQuery(raw, META, [{ id: 7, name: '파도호텔' }], '원문');
    expect(q.categories).toEqual(['CAFE']);
    expect(q.requiredFacilities).toEqual(['주차']);
    expect(q.explicitTags).toEqual(['오션뷰']);
    expect(q.inferredTags).toEqual(['로맨틱']);
    expect(q.referencePlaceIds).toEqual([7]);
    expect(q.days).toBe(3);
    expect(q.flight).toBeNull();
    expect(q.missing).toEqual([]);
  });

  it('missing 은 모델 답이 아니라 코드가 정한다', () => {
    const q = normalizeQuery({ ...raw, region: null, referencePlaceIds: [] }, META, [], '카페 추천');
    expect(q.missing).toEqual(['region']);
    expect(q.rewrittenQuery).toBe('강릉 바다 보이는 연인 카페');
    const flight = normalizeQuery(
      { ...raw, intent: 'FLIGHT_SEARCH', nights: null, flight: { origin: '인천', destination: null, departMonth: 1, departDay: 12 } },
      META,
      [],
      'x',
    );
    // 도착지만 없으면 되묻지 않는다 — 갈 수 있는 곳을 보여준다 (둘러보기).
    // 박수도 묻지 않는다. 아직 어디로 갈지 고르지도 않았다.
    expect(flight.missing).toEqual([]);
    expect(missingOf({ ...flight, flight: { ...flight.flight!, destination: '오사카', oneWay: true } })).toEqual([]);
  });

  /**
   * ⚠️ **날짜는 되묻지 않는다.** 예상가를 달 단위로 모으므로 날짜가 없어도 줄 말이 있다.
   *    박수도 날짜를 말했을 때만 묻는다 — 그때만 돌아오는 날을 링크에 넣어야 한다.
   */
  it('항공권 날짜를 안 말해도 되묻지 않는다', () => {
    const base = normalizeQuery(
      { ...raw, intent: 'FLIGHT_SEARCH', nights: null, flight: { origin: '인천', destination: '오사카', departMonth: null, departDay: null } },
      META,
      [],
      'x',
    );
    expect(base.missing).toEqual([]);
    // 날짜를 말했으면 박수는 묻는다.
    expect(missingOf({ ...base, flight: { ...base.flight!, departMonth: 1, departDay: 12 } })).toEqual(['flight.nights']);
    // 출발지만 없으면 서울로 친다. 도착지만 없으면 목록을 보여준다. 어느 쪽도 안 묻는다.
    expect(missingOf({ ...base, flight: { ...base.flight!, origin: null } })).toEqual([]);
    expect(missingOf({ ...base, flight: { ...base.flight!, destination: null } })).toEqual([]);
    // 둘 다 없을 때만 묻는다. 그때는 보여줄 목록조차 고를 수 없다.
    expect(missingOf({ ...base, flight: { ...base.flight!, origin: null, destination: null } }))
      .toEqual(['flight.origin', 'flight.destination']);
    // 도착지가 없으면 날짜를 말했어도 박수를 묻지 않는다.
    expect(missingOf({ ...base, flight: { ...base.flight!, destination: null, departMonth: 1, departDay: 12 } }))
      .toEqual([]);
    // "1월 비행기 가장 싼 곳" — 싼 노선을 골라 보여주니 묻지 않는다.
    const none = { ...base.flight!, origin: null, destination: null };
    expect(missingOf({ ...base, flight: { ...none, cheapest: true, departMonth: 1 } })).toEqual([]);
    // "해외 항공권" — 범위를 말했으면 그 안에서 싼 곳을 고르니 묻지 않는다.
    expect(missingOf({ ...base, flight: { ...none, area: 'OVERSEAS' } })).toEqual([]);
  });

  it('"해외" · "국내" 는 area — 도착지 칸에 적어 와도 도시로 찾지 않고 area 로 옮긴다', () => {
    const of = (flight: Record<string, unknown>) =>
      normalizeQuery({ ...raw, intent: 'FLIGHT_SEARCH', flight }, META, [], 'x').flight!;
    expect(of({ destination: null, area: 'OVERSEAS' })).toMatchObject({ destination: null, area: 'OVERSEAS' });
    expect(of({ destination: '해외 여행지', area: null })).toMatchObject({ destination: null, area: 'OVERSEAS' });
    expect(of({ destination: '외국' })).toMatchObject({ destination: null, area: 'OVERSEAS' });
    expect(of({ destination: '국내' })).toMatchObject({ destination: null, area: 'DOMESTIC' });
    expect(of({ destination: '오사카', area: 'abroad' })).toMatchObject({ destination: '오사카', area: null });
  });

  it('cheapest 는 true 일 때만 — 모델이 빼먹거나 이상한 값을 주면 false', () => {
    const of = (cheapest: unknown) =>
      normalizeQuery({ ...raw, intent: 'FLIGHT_SEARCH', flight: { destination: null, cheapest } }, META, [], 'x').flight!.cheapest;
    expect(of(true)).toBe(true);
    expect(of('true')).toBe(false);
    expect(of(undefined)).toBe(false);
  });

  it('종류를 말하지 않았으면 숙소를 뺀 전부', () => {
    const q = normalizeQuery({ ...raw, categories: [] }, META, [], 'x');
    expect(categoriesOf(q, META)).toEqual(['BEACH', 'RESTAURANT', 'CAFE']);
    expect(categoryLabel(categoriesOf(q, META), META)).toBe('장소');
    expect(categoryLabel(['CAFE', 'RESTAURANT'], META)).toBe('카페·맛집');
  });
});

describe('v2 숙소 링크 날짜', () => {
  const base = normalizeQuery(
    {
      intent: 'PLACE_RECOMMEND', region: '강릉', categories: ['STAY'], nights: 2,
      startDate: { month: 1, day: 12 }, adults: 3,
    },
    META,
    [],
    'x',
  );
  const now = new Date('2026-12-23T03:00:00Z');

  it('말한 날짜·박수·인원이 예약 주소에 붙고, 추적 주소에서는 빠진다', () => {
    const stay = stayOfQuery(base, '2026-12-23');
    expect(stay).toEqual({ checkIn: '2027-01-12', checkOut: null, nights: 2, adults: 3 });
    const link = linkOf(
      { id: 9, name: '파도호텔', lat: 37.79, lng: 128.91 },
      META.regions[2],
      { id: 1, place_id: 9, merchant: 'trip', url: 'https://kr.trip.com/hotels/detail/?hotelId=123' },
      stay,
      now,
    );
    expect(link.kind).toBe('BOOKING');
    expect(link.merchant).toBe('trip');
    expect(link.identityUrl).toBe('https://kr.trip.com/hotels/detail/?hotelId=123');
    expect(link.sourceUrl).not.toBe(link.identityUrl);
    expect(link.sourceUrl).toContain('2027');
  });

  it('지난 날짜는 버리고 기본값 — 안내에 기본값이라고 적는다', () => {
    const stay = stayOfQuery({ ...base, startDate: { year: 2026, month: 1, day: 1 }, adults: null }, '2026-12-23');
    expect(stay.checkIn).toBeNull();
    const line = stayLine(resolveStay(stay, now));
    expect(line).toContain('2박, 성인 2명');
    expect(line).toContain('(인원을 말하지 않아 기본값이에요)');
    expect(stayLine(resolveStay(stayOfQuery(base, '2026-12-23'), now))).toBe(
      '숙소 링크는 1/12(화) 체크인 2박, 성인 3명 기준으로 열려요.',
    );
  });

  it('예약 링크가 없으면 지도 — 국내는 카카오맵 좌표, 해외는 구글맵', () => {
    const kr = linkOf({ id: 1, name: '안목, 카페', lat: 37.77, lng: 128.95 }, META.regions[2], undefined, {} as never, now);
    expect(kr).toMatchObject({ kind: 'MAP', merchant: null });
    expect(kr.sourceUrl).toBe(`https://map.kakao.com/link/map/${encodeURIComponent('안목  카페')},37.77,128.95`);
    const jp = linkOf(
      { id: 2, name: '도톤보리', lat: 34.67, lng: 135.5 },
      { ...META.regions[2], country_code: 'JP', name: '오사카' },
      undefined,
      {} as never,
      now,
    );
    expect(jp.sourceUrl).toContain('google.com/maps');
  });
});

describe('v2 항공 도시', () => {
  it('공항 → 도시 → 지역 순으로 찾는다', () => {
    expect(resolveEnd('간사이', META)).toMatchObject({ searchAirport: 'KIX', airport: { code: 'KIX' } });
    expect(resolveEnd('인천', META)).toMatchObject({ city: { code: 'SEL' }, airport: null, searchAirport: 'ICN' });
    expect(resolveEnd('강릉', META)).toMatchObject({ city: { code: 'YNY' } });
    expect(resolveEnd('파리', META)).toBeNull();
  });

  it('대표 공항: 설정값 → 도시 코드와 같은 공항 → 첫 공항', () => {
    expect(defaultAirport(META.flightCities[0], META)).toBe('ICN');
    expect(defaultAirport(META.flightCities[1], META)).toBe('KIX');
  });

  it('도시만 넣고 공항을 빠뜨렸으면 도시 코드로 — 판매처 링크가 한꺼번에 빠지지 않게', async () => {
    const meta: Meta = {
      ...META,
      flightCities: [
        ...META.flightCities,
        { code: 'DAD', name: '다낭', country_code: 'VN', aliases: null, region_id: null, provider_codes: null },
      ],
    };
    expect(defaultAirport(meta.flightCities.at(-1)!, meta)).toBe('DAD');
    const repo = {
      datedPrice: jest.fn().mockResolvedValue(undefined),
      monthPrice: jest.fn().mockResolvedValue(undefined),
      nearestMonthPrice: jest.fn().mockResolvedValue(undefined),
      insertSearch: jest.fn().mockResolvedValue(1),
    };
    const plan = await new V2FlightService(repo as never).plan(
      {
        nights: 3,
        flight: {
          origin: '인천', destination: '다낭', departYear: null, departMonth: 1, departDay: 12, oneWay: false,
          adults: 1, children: 0, infants: 0, extraConditions: [], cheapest: false, area: null,
        },
      } as never,
      { meta, today: '2026-12-24', userId: null, utterance: 'x' },
    );
    expect(plan).toMatchObject({ kind: 'ok', dest: { searchAirport: 'DAD' } });
    expect((plan as { links: unknown[] }).links).toHaveLength(3);
  });

  it('한 글자 어긋난 표기도 받는다 — 완전 일치가 다 빗나간 뒤에만', () => {
    expect(resolveEnd('오사까', META)).toMatchObject({ city: { code: 'OSA' }, airport: null });
    expect(resolveEnd('간사히', META)).toMatchObject({ airport: { code: 'KIX' } });
    // 등록된 이름이 교정보다 앞선다. '인천' 은 교정 없이 그대로 SEL 이다.
    expect(resolveEnd('인천', META)).toMatchObject({ city: { code: 'SEL' } });
  });

  it('두 곳이 똑같이 가까우면 포기한다 — 찍어서 보내지 않는다', () => {
    const meta: Meta = {
      ...META,
      regions: [],
      flightCities: [
        { code: 'HAN', name: '하노이', country_code: 'VN', aliases: null, region_id: null, provider_codes: null },
        { code: 'HNL', name: '하와이', country_code: 'US', aliases: null, region_id: null, provider_codes: null },
      ],
      airports: [
        { code: 'HAN', city_code: 'HAN', name: '하노이공항', aliases: null },
        { code: 'HNL', city_code: 'HNL', name: '하와이공항', aliases: null },
      ],
    };
    // '하오이' 는 하노이(ㄴㅗ→ㅇㅗ)와도 하와이(ㅘ→ㅗ)와도 자모 1 이다.
    expect(resolveEnd('하오이', meta)).toBeNull();
    // ⚠️ '하누이' 는 비긴 것이 아니다. 하노이 쪽은 자모 1, 하와이 쪽은 2 다 —
    //    음절로 재던 때는 둘 다 1 로 보여서 이것까지 포기했다.
    expect(resolveEnd('하누이', meta)).toMatchObject({ city: { code: 'HAN' } });
    expect(resolveEnd('하노이', meta)).toMatchObject({ city: { code: 'HAN' } });
  });

  it('짧은 이름과 코드는 교정하지 않는다', () => {
    const meta: Meta = {
      ...META,
      regions: [],
      flightCities: [{ code: 'SEL', name: '서울', country_code: 'KR', aliases: null, region_id: null, provider_codes: { defaultAirport: 'ICN' } }],
      airports: [{ code: 'ICN', city_code: 'SEL', name: '인천', aliases: null }],
    };
    // 'sea' 는 SEL 과 한 글자 차이지만 코드는 후보가 아니다.
    expect(resolveEnd('sea', meta)).toBeNull();
    // 두 글자여도 자모 하나만 어긋났으면 받는다 ('서올' → 서울, ㅜ→ㅗ).
    expect(resolveEnd('서올', meta)).toMatchObject({ city: { code: 'SEL' } });
    // 한 음절은 그래도 보지 않는다 — 자모 셋에서 거리 1 은 아무 데나 맞는다.
    expect(resolveEnd('설', meta)).toBeNull();
  });
});

/**
 * "1월 비행기 가장 싼 곳" · "1월 일본 비행기 가장 싼 곳" — 노선이 아니라 어디가 싼지를 묻는다.
 * 싼 노선 셋을 고르고, 버튼을 누르면 그 노선을 그 달로 다시 물어 온다 (DESIGN.md 12장).
 */
describe('v2 항공 — 최저가 노선', () => {
  const JP_META: Meta = {
    ...META,
    regions: [
      ...META.regions,
      { ...region(7, '일본', 'COUNTRY', null, ['japan']), country_code: 'JP' },
      { ...region(8, '싱가포르', 'COUNTRY', null), country_code: 'SG' },
      { ...region(9, '몽골', 'COUNTRY', null), country_code: 'MN' },
    ],
    flightCities: [
      ...META.flightCities,
      { code: 'FUK', name: '후쿠오카', country_code: 'JP', aliases: null, region_id: null, provider_codes: null },
      // 도시 국가 — 나라 행에 항공 도시가 바로 붙어 있다.
      { code: 'SIN', name: '싱가포르', country_code: 'SG', aliases: null, region_id: 8, provider_codes: null },
    ],
  };
  const repo = () => ({
    datedPrice: jest.fn().mockResolvedValue(undefined),
    monthPrice: jest.fn().mockResolvedValue(undefined),
    nearestMonthPrice: jest.fn().mockResolvedValue(undefined),
    insertSearch: jest.fn().mockResolvedValue(1),
    popularDests: jest.fn().mockResolvedValue([]),
    popularDestsAnywhere: jest.fn().mockResolvedValue([]),
    destMonthPrices: jest.fn().mockResolvedValue([]),
    cheapestDests: jest.fn().mockResolvedValue([]),
  });
  const parsed = (flight: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
    ({
      nights: null,
      country: null,
      ...extra,
      flight: {
        origin: null, destination: null, departYear: null, departMonth: null, departDay: null,
        oneWay: false, adults: 1, children: 0, infants: 0, extraConditions: [], cheapest: false, area: null, ...flight,
      },
    }) as never;
  const ctx = { meta: JP_META, today: '2026-12-24', userId: null, utterance: 'x' };
  const row = (dest: string, month: string, won: number) => ({
    dest_city: dest, depart_month: month, price_per_adult: won, currency: 'KRW',
  });

  it('달만 말하면 이번 달부터 앞으로 — 12월에 "1월" 은 내년, "12월" 은 이번 달', () => {
    expect(resolveMonth({ month: 1 }, '2026-12-24')).toBe('2027-01');
    expect(resolveMonth({ month: 12 }, '2026-12-24')).toBe('2026-12');
    expect(resolveMonth({ year: 2027, month: 3 }, '2026-12-24')).toBe('2027-03');
    expect(resolveMonth({ month: 13 }, '2026-12-24')).toBeNull();
    expect(resolveMonth({ month: null }, '2026-12-24')).toBeNull();
  });

  it('"1월 비행기 가장 싼 곳" — 서울에서, 1월 값끼리 견줘 셋', async () => {
    const r = repo();
    r.cheapestDests.mockResolvedValue([row('FUK', '2027-01', 99000), row('OSA', '2027-01', 129000)]);
    const plan = await new V2FlightService(r as never).plan(parsed({ cheapest: true, departMonth: 1 }), ctx);
    expect(r.cheapestDests).toHaveBeenCalledWith(expect.objectContaining({
      originCity: 'SEL', month: '2027-01', fromMonth: '2026-12', destCities: null, limit: 3,
    }));
    expect(plan).toMatchObject({
      kind: 'cheapest',
      origin: { city: { code: 'SEL' } },
      month: '2027-01',
      country: null,
      unpriced: false,
      picks: [
        { label: '후쿠오카', price: { perAdult: 99000, month: '2027-01' } },
        { label: '오사카', price: { perAdult: 129000, month: '2027-01' } },
      ],
    });
    // 고르는 단계라 검색 기록은 남기지 않는다 — 버튼을 눌러 노선을 물을 때 남는다.
    expect(r.insertSearch).not.toHaveBeenCalled();
  });

  it('달을 안 말하면 노선마다 가장 싼 달끼리 견준다', async () => {
    const r = repo();
    await new V2FlightService(r as never).plan(parsed({ cheapest: true }), ctx);
    expect(r.cheapestDests).toHaveBeenCalledWith(expect.objectContaining({ month: null, fromMonth: '2026-12' }));
  });

  it('"1월 일본 가장 싼 곳" — 그 나라 도시만 (출발 도시는 빼고)', async () => {
    const r = repo();
    r.cheapestDests.mockResolvedValue([row('OSA', '2027-01', 129000)]);
    const plan = await new V2FlightService(r as never).plan(
      parsed({ cheapest: true, destination: '일본', departMonth: 1 }),
      ctx,
    );
    expect(r.cheapestDests).toHaveBeenCalledWith(expect.objectContaining({ destCities: ['OSA', 'FUK'], month: '2027-01' }));
    expect(plan).toMatchObject({ kind: 'cheapest', country: { code: 'JP', name: '일본' } });
  });

  it('"일본 항공권" — "가장 싼" 을 안 붙여도 나라는 도시 하나로 못 푸니 싼 순서로 고르게 한다', async () => {
    const r = repo();
    r.cheapestDests.mockResolvedValue([row('OSA', '2027-01', 129000)]);
    const byDest = await new V2FlightService(r as never).plan(parsed({ destination: 'Japan' }), ctx);
    expect(byDest).toMatchObject({ kind: 'cheapest', country: { code: 'JP' }, month: null });
    // ⚠️ country 칸은 보지 않는다 — 분석기가 국내 질문마다 "대한민국" 을 채우곤 한다.
    const byCountry = await new V2FlightService(r as never).plan(parsed({ origin: '서울' }, { country: '대한민국' }), ctx);
    expect(byCountry).toMatchObject({ kind: 'browse' });
  });

  it('"최저가 해외 여행지" — 출발지와 다른 나라 도시만, "국내" 면 같은 나라만', async () => {
    const r = repo();
    const abroad = await new V2FlightService(r as never).plan(parsed({ cheapest: true, area: 'OVERSEAS' }), ctx);
    expect(r.cheapestDests).toHaveBeenLastCalledWith(expect.objectContaining({ destCities: ['OSA', 'FUK', 'SIN'] }));
    expect(abroad).toMatchObject({ kind: 'cheapest', country: null, area: 'OVERSEAS' });
    await new V2FlightService(r as never).plan(parsed({ cheapest: true, area: 'DOMESTIC' }), ctx);
    expect(r.cheapestDests).toHaveBeenLastCalledWith(expect.objectContaining({ destCities: ['YNY'] }));
    // 도쿄에서 "해외" 는 일본 밖이다.
    await new V2FlightService(r as never).plan(parsed({ origin: '오사카', area: 'OVERSEAS' }), ctx);
    expect(r.cheapestDests).toHaveBeenLastCalledWith(expect.objectContaining({ originCity: 'OSA', destCities: ['SEL', 'YNY', 'SIN'] }));
    // 나라를 말했으면 나라가 먼저다.
    r.cheapestDests.mockResolvedValue([row('OSA', '2027-01', 129000)]);
    const jp = await new V2FlightService(r as never).plan(parsed({ destination: '일본', area: 'OVERSEAS' }), ctx);
    expect(jp).toMatchObject({ country: { code: 'JP' }, area: null });
  });

  it('"칠레 항공권" — 그 나라 노선을 하나도 안 모았으면 대표 도시로 판매처 링크 셋, 카드에는 나라 이름', async () => {
    const meta: Meta = {
      ...JP_META,
      regions: [...JP_META.regions, { ...region(10, '칠레', 'COUNTRY', null, ['chile']), country_code: 'CL' }],
      flightCities: [
        ...JP_META.flightCities,
        { code: 'PUQ', name: '푼타아레나스', country_code: 'CL', aliases: null, region_id: null, provider_codes: null },
        { code: 'SCL', name: '산티아고', country_code: 'CL', aliases: null, region_id: null, provider_codes: null },
      ],
    };
    const r = repo();
    // 다른 출발지에서 산티아고를 모은다 — 코드순으로는 PUQ 가 먼저지만 많이 모으는 쪽이 대표다.
    r.popularDestsAnywhere.mockResolvedValue([{ dest_city: 'SCL', priority: 10 }]);
    const plan = await new V2FlightService(r as never).plan(parsed({ destination: '칠레' }), { ...ctx, meta, now: new Date('2026-12-24T00:00:00Z') });
    expect(r.popularDestsAnywhere).toHaveBeenCalledWith({ excludeCity: 'SEL', limit: 1, destCities: ['PUQ', 'SCL'] });
    expect(plan).toMatchObject({
      kind: 'ok',
      country: { code: 'CL', name: '칠레' },
      origin: { searchAirport: 'ICN' },
      dest: { city: { code: 'SCL' }, searchAirport: 'SCL', label: '칠레' },
      price: null,
    });
    expect((plan as { links: unknown[] }).links).toHaveLength(3);
    // 아무 데서도 안 모으면 코드순 첫 도시.
    r.popularDestsAnywhere.mockResolvedValue([]);
    const first = await new V2FlightService(r as never).plan(parsed({ destination: '칠레' }), { ...ctx, meta });
    expect(first).toMatchObject({ kind: 'ok', dest: { city: { code: 'PUQ' }, label: '칠레' } });
  });

  it('가격이 하나도 없으면 많이 가는 순서로 채운다 — 누를 것이 남는다', async () => {
    const r = repo();
    r.popularDests.mockResolvedValue([{ dest_city: 'OSA', priority: 100 }]);
    const plan = await new V2FlightService(r as never).plan(parsed({ destination: '일본', departMonth: 1 }), ctx);
    expect(r.popularDests).toHaveBeenCalledWith({ originCity: 'SEL', limit: 3, destCities: ['OSA', 'FUK'] });
    expect(plan).toMatchObject({ kind: 'cheapest', unpriced: true, picks: [{ label: '오사카', price: null }] });
  });

  it('나라는 정확한 이름만 — 도시 국가·항공 도시가 없는 나라·오타는 나라가 아니다', () => {
    expect(countryOf('일본', JP_META)).toEqual({ code: 'JP', name: '일본' });
    expect(countryOf(' JAPAN ', JP_META)).toEqual({ code: 'JP', name: '일본' });
    expect(countryOf('싱가포르', JP_META)).toBeNull();
    expect(countryOf('몽골', JP_META)).toBeNull();
    expect(countryOf('일번', JP_META)).toBeNull();
    expect(countryOf('오사카', JP_META)).toBeNull();
    expect(countryOf(null, JP_META)).toBeNull();
  });

  it('버튼을 누른 문장("서울에서 오사카 2027년 1월 항공권") — 그 달 값만 보고, 카드에 그 달을 찍는다', async () => {
    const r = repo();
    r.monthPrice.mockResolvedValue({ id: 7, depart_month: '2027-01', price_per_adult: 129000, currency: 'KRW', fetched_at: 'x' });
    const plan = await new V2FlightService(r as never).plan(
      parsed({ origin: '서울', destination: '오사카', departYear: 2027, departMonth: 1 }),
      ctx,
    );
    expect(r.monthPrice).toHaveBeenCalledWith(expect.objectContaining({ month: '2027-01' }));
    expect(r.nearestMonthPrice).not.toHaveBeenCalled();
    expect(r.datedPrice).not.toHaveBeenCalled();
    expect(plan).toMatchObject({
      kind: 'ok', departDate: null, departMonth: '2027-01', returnDate: null,
      price: { basis: 'month', perAdult: 129000, month: '2027-01' },
    });
    expect((plan as { links: unknown[] }).links.length).toBe(3);
  });

  it('지난 달을 연도까지 말하면 되묻는다', async () => {
    const plan = await new V2FlightService(repo() as never).plan(
      parsed({ destination: '오사카', departYear: 2026, departMonth: 3 }),
      ctx,
    );
    expect(plan).toEqual({ kind: 'bad-date' });
  });
});

describe('v2 카드', () => {
  const link = (merchant: string | null): IssuedLink => ({
    kind: merchant ? 'BOOKING' : 'MAP',
    placeId: 1,
    flightSearchId: null,
    merchant,
    sourceUrl: 'https://x',
    identityUrl: null,
    clickId: 'abc',
    url: 'https://bot.test/v2/r/abc',
  });

  /** 둘러보기 목록. 줄을 누르면 그 문장이 발화로 돌아오므로 카드가 곧 다음 질문이다. */
  describe('둘러보기 목록', () => {
    const dest = (name: string, month: string | null, won = 0) => ({
      city: { code: name, name, country_code: 'JP', aliases: null, region_id: null, provider_codes: null },
      label: name,
      price: month ? { perAdult: won, currency: 'KRW', month } : null,
    });
    const browse = (dests: unknown[], extra: Record<string, unknown> = {}) =>
      ({
        kind: 'browse',
        origin: { city: { code: 'SEL', name: '서울' }, airport: null, searchAirport: 'ICN', label: '인천' },
        dests,
        suggested: false,
        ...extra,
      }) as never;
    const outputs = (card: unknown): any[] => (card as any).template.outputs;

    it('열 줄이면 카드 두 장에 나눠 담고 멘션 자리를 남긴다', () => {
      const card = flightBrowseCard(browse(Array.from({ length: 10 }, (_, i) => dest(`도시${i}`, '2027-01', 100000))), '여행봇');
      const out = outputs(card);
      // ⚠️ 말풍선은 세 개까지다. 카드가 세 장이 되면 멘션이 조용히 잘린다.
      expect(out.length).toBe(3);
      expect(out[0].listCard.items.length).toBe(5);
      expect(out[1].listCard.items.length).toBe(5);
      expect(out[2].textCard).toBeDefined();
    });

    it('누르면 봇이 알아듣는 문장이 발화로 돌아온다', () => {
      const out = outputs(flightBrowseCard(browse([dest('오사카', '2027-01', 318400), dest('방콕', null)]), null));
      expect(out[0].listCard.header.title).toBe('인천에서 어디로 갈까요?');
      expect(out[0].listCard.items[0]).toMatchObject({
        title: '오사카',
        description: '2027년 1월 318,400원~',
        action: 'message',
        messageText: '인천에서 오사카 항공권',
      });
      // 값이 없는 도시도 목록에 남는다 — 값 줄만 빠진다.
      expect(out[0].listCard.items[1]).toMatchObject({ title: '방콕', messageText: '인천에서 방콕 항공권' });
      expect(out[0].listCard.items[1].description).toBeUndefined();
    });

    /**
     * ⚠️ 목록은 listCard 라 `textOf` 가 읽지 못한다. 기록을 그 함수에 맡기면 멘션 카드의
     *    "…에게 이어서 말하기" 가 봇의 답으로 남아, 다음 턴의 "이전 대화" 가 엉뚱해지고
     *    못 찾은 발화 집계도 이 턴을 실패로 센다. 그래서 `reply` 가 글을 직접 만든다.
     */
    it('권한 도시는 버튼 셋으로 — 이 출발지 노선이 아니라고 밝힌다', () => {
      const out = outputs(flightBrowseCard(
        browse([dest('오사카', null), dest('후쿠오카', null), dest('제주', null)], { suggested: true }),
        '여행봇',
      ));
      expect(out[0].textCard.title).toBe('인천 출발 — 이런 곳은 어때요?');
      expect(out[0].textCard.description).toContain('인천 출발 노선은 아직 모으지 못해 많이 찾는 도시를 골랐어요');
      expect(out[0].textCard.buttons).toEqual([
        { label: '오사카', action: 'message', messageText: '인천에서 오사카 항공권' },
        { label: '후쿠오카', action: 'message', messageText: '인천에서 후쿠오카 항공권' },
        { label: '제주', action: 'message', messageText: '인천에서 제주 항공권' },
      ]);
      expect(out[1].textCard.description).toBe('여행봇에게 이어서 말하기');
      // 권할 도시도 없으면 지금처럼 말로 안내한다.
      expect(outputs(flightBrowseCard(browse([], { suggested: true }), null))[0].simpleText.text)
        .toContain('인천에서 출발하는 노선을 아직 모으지 못했어요');
    });

    it('카드만으로는 기록할 글이 안 나온다 — reply 가 직접 만들어야 한다', () => {
      const card = flightBrowseCard(browse([dest('오사카', '2027-01', 318400)]), '여행봇');
      expect(textOf(card)).toBe('여행봇에게 이어서 말하기');
    });

    it('reply 는 보여준 도시를 기록에 남긴다 — 성공한 답으로 센다', async () => {
      const flights = {
        plan: jest.fn().mockResolvedValue(browse([dest('오사카', '2027-01', 318400), dest('도쿄', '2027-01', 287000)])),
      };
      const svc = new V2AnswerService({} as never, {} as never, {} as never, {} as never, flights as never, {} as never);
      const reply = await svc.reply(
        { intent: 'FLIGHT_SEARCH', missing: [], flight: {} } as never,
        { meta: META, today: '2026-12-24', now: new Date(), userId: null, utterance: 'x', botName: '여행봇' } as never,
      );
      // 못 찾은 발화 집계가 `항공권: ` 접두사로 성공을 가른다. 둘러보기는 실패가 아니다.
      expect(reply.text).toBe('항공권: 인천에서 갈 수 있는 곳 — 오사카, 도쿄');
      expect(reply.trace.stage).toBe('flight-browse');
      expect(reply.links).toEqual([]);
    });

    it('보여줄 노선이 없으면 목록 대신 말로 안내한다', () => {
      const out = outputs(flightBrowseCard(browse([]), null));
      expect(out[0].simpleText.text).toContain('인천에서 출발하는 노선을 아직 모으지 못했어요');
    });
  });

  describe('최저가 노선 카드', () => {
    const pick = (name: string, month: string | null, won = 0) => ({
      city: { code: name, name, country_code: 'JP', aliases: null, region_id: null, provider_codes: null },
      label: name,
      price: month ? { perAdult: won, currency: 'KRW', month } : null,
    });
    const cheapest = (picks: unknown[], extra: Record<string, unknown> = {}) =>
      ({
        kind: 'cheapest',
        origin: { city: { code: 'SEL', name: '서울' }, airport: null, searchAirport: 'ICN', label: '서울' },
        month: '2027-01',
        country: null,
        area: null,
        unpriced: false,
        picks,
        ...extra,
      }) as never;
    const outputs = (card: unknown): any[] => (card as any).template.outputs;

    it('세 노선을 버튼으로 — 누르면 그 노선을 그 달로 묻는 문장이 된다', () => {
      const out = outputs(flightCheapestCard(cheapest([
        pick('후쿠오카', '2027-01', 99000), pick('오사카', '2027-01', 129000), pick('블라디보스토크', '2027-01', 329000),
      ]), '여행봇'));
      expect(out[0].textCard.title).toBe('2027년 1월 서울 출발 최저가');
      expect(out[0].textCard.description).toContain('1. 후쿠오카 99,000원');
      expect(out[0].textCard.description).toContain('왕복 1인 기준 예상 최저가예요');
      expect(out[0].textCard.buttons).toEqual([
        { label: '후쿠오카 99,000원~', action: 'message', messageText: '서울에서 후쿠오카 2027년 1월 항공권' },
        { label: '오사카 129,000원~', action: 'message', messageText: '서울에서 오사카 2027년 1월 항공권' },
        // 버튼 글자 수(14)를 넘으면 이름만.
        { label: '블라디보스토크', action: 'message', messageText: '서울에서 블라디보스토크 2027년 1월 항공권' },
      ]);
      expect(out[1].textCard.description).toBe('여행봇에게 이어서 말하기');
    });

    it('"해외" · "국내" 는 제목과 기록에 그 말로', async () => {
      const plan = cheapest([pick('오사카', '2027-01', 129000)], { area: 'OVERSEAS' });
      expect(outputs(flightCheapestCard(plan, null))[0].textCard.title).toBe('2027년 1월 서울 출발 해외 최저가');
      const domestic = cheapest([], { area: 'DOMESTIC' });
      expect(outputs(flightCheapestCard(domestic, null))[0].simpleText.text).toContain('서울에서 국내 가는 노선을');
    });

    it('~ 까지 붙이면 14자를 넘을 때는 ~ 만 뗀다', () => {
      const out = outputs(flightCheapestCard(cheapest([pick('블라디보스토크', '2027-01', 9000)]), null));
      expect(out[0].textCard.buttons[0].label).toBe('블라디보스토크 9,000원');
    });

    it('달을 안 말했으면 노선마다 그 달을 적고, 버튼도 그 달로 묻는다 · 나라는 제목에', () => {
      const out = outputs(flightCheapestCard(
        cheapest([pick('오사카', '2027-02', 119000)], { month: null, country: { code: 'JP', name: '일본' } }),
        null,
      ));
      expect(out[0].textCard.title).toBe('서울 출발 일본 최저가');
      expect(out[0].textCard.description).toContain('1. 오사카 119,000원 (2027년 2월)');
      expect(out[0].textCard.buttons[0].messageText).toBe('서울에서 오사카 2027년 2월 항공권');
    });

    it('가격이 없으면 그렇다고 밝히고, 노선이 없으면 말로 안내한다', () => {
      const unpriced = outputs(flightCheapestCard(cheapest([pick('오사카', null)], { unpriced: true }), null));
      expect(unpriced[0].textCard.description).toContain('2027년 1월 가격을 아직 모으지 못해');
      expect(unpriced[0].textCard.buttons[0]).toMatchObject({ label: '오사카', messageText: '서울에서 오사카 2027년 1월 항공권' });
      const none = outputs(flightCheapestCard(cheapest([], { country: { code: 'JP', name: '일본' } }), null));
      expect(none[0].simpleText.text).toContain('서울에서 일본 가는 노선을 아직 모으지 못했어요');
    });

    it('reply 는 고른 노선을 `항공권: ` 으로 기록한다 — 성공한 답으로 센다', async () => {
      const flights = { plan: jest.fn().mockResolvedValue(cheapest([pick('후쿠오카', '2027-01', 99000)])) };
      const svc = new V2AnswerService({} as never, {} as never, {} as never, {} as never, flights as never, {} as never);
      const reply = await svc.reply(
        { intent: 'FLIGHT_SEARCH', missing: [], flight: {} } as never,
        { meta: META, today: '2026-12-24', now: new Date(), userId: null, utterance: 'x', botName: null } as never,
      );
      expect(reply.text).toBe('항공권: 서울 출발 2027-01 최저가 — 후쿠오카 2027-01 99000원');
      expect(reply.trace.stage).toBe('flight-cheapest');
      expect(reply.trace.flight).toMatchObject({ origin: 'SEL', destination: '후쿠오카' });
      expect(reply.links).toEqual([]);
    });
  });

  it('시설 미확인·제휴 링크를 안내한다', () => {
    const notice = placesNotice(
      {
        center: null,
        radiusM: null,
        stay: null,
        places: [{ unconfirmed: ['수영장'] } as never],
      },
      [link('trip')],
    );
    expect(notice).toContain('확인 필요');
    expect(notice.split('\n')[0]).toContain('제휴링크');
    expect(placesNotice({ center: null, radiusM: null, stay: null, places: [] }, [link(null)])).toBe('');
  });

  it('항공권은 판매처 버튼 3개까지, 예상가가 없으면 판매처에서 확인', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: '2027-01-12',
        departMonth: null,
        country: null,
        returnDate: '2027-01-15',
        oneWay: false,
        adults: 2,
        children: 0,
        infants: 0,
        price: null,
        priceHidden: [],
        links: [],
      },
      ['trip', 'skyscanner', 'myrealtrip', 'extra'].map((m) => ({ ...link(m), kind: 'FLIGHT', label: `${m}에서 보기` })),
      '가자고',
    ) as any;
    const text = card.template.outputs[0].textCard;
    expect(text.title).toBe('서울 → 오사카');
    expect(text.description).toContain('1/12(화) ~ 1/15(금) 왕복 · 성인 2명');
    expect(text.description).toContain('판매처에서 확인');
    expect(text.buttons).toHaveLength(3);
    expect(text.buttons[0]).toEqual({ label: 'trip에서 보기', action: 'webLink', webLinkUrl: 'https://bot.test/v2/r/abc' });
  });

  it('나라 노선을 안 모아 대표 도시로 링크만 줄 때는 그 나라 가격을 못 찾았다고 밝힌다', () => {
    const card = flightCard(
      {
        kind: 'ok', searchId: null, origin: { label: '서울' } as never, dest: { label: '칠레' } as never,
        country: { code: 'CL', name: '칠레' }, departDate: null, departMonth: null, returnDate: null, oneWay: false,
        adults: 1, children: 0, infants: 0, price: null, priceHidden: [], links: [],
      },
      ['trip', 'skyscanner', 'myrealtrip'].map((m) => ({ ...link(m), kind: 'FLIGHT', label: `${m}에서 보기` })),
      null,
    ) as any;
    const text = card.template.outputs[0].textCard;
    expect(text.title).toBe('서울 → 칠레');
    expect(text.description).toContain('칠레 가는 노선 가격은 아직 찾지 못했어요. 판매처에서 확인해 주세요.');
    expect(text.buttons).toHaveLength(3);
  });

  /**
   * 날짜가 아니라 **그 달**을 찍는다. 모으는 값이 "그 달 왕복 최저가" 라서
   * 어느 날의 가격이 아니다.
   */
  it('예상가는 "그 달 왕복 기준" 으로 찍는다 — 박수는 찍지 않는다', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: '2027-02-10',
        departMonth: null,
        country: null,
        returnDate: '2027-02-13',
        oneWay: false,
        adults: 3,
        children: 0,
        infants: 0,
        price: { basis: 'month', perAdult: 318400, currency: 'KRW', month: '2027-02' },
        priceHidden: [],
        links: [],
      },
      [],
      null,
    ) as any;
    expect(card.template.outputs[0].textCard.description).toContain(
      '2027년 2월 왕복 기준 1인 예상 최저가 318,400원',
    );
  });

  /** 날짜별 가격이면 바로 위 줄이 그 일정이다. 달 대신 "이 날짜" 를 기준으로 찍는다. */
  it('날짜별 예상가는 "이 날짜 왕복 기준" 으로 찍는다', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: '2027-02-10',
        departMonth: null,
        country: null,
        returnDate: '2027-02-13',
        oneWay: false,
        adults: 1,
        children: 0,
        infants: 0,
        price: { basis: 'date', perAdult: 289000, currency: 'KRW', month: '2027-02' },
        priceHidden: [],
        links: [],
      },
      [],
      null,
    ) as any;
    const text = card.template.outputs[0].textCard.description;
    expect(text).toContain('2/10(수) ~ 2/13(토) 왕복 · 성인 1명');
    expect(text).toContain('이 날짜 왕복 기준 1인 예상 최저가 289,000원');
    expect(text).not.toContain('2027년 2월');
  });

  /**
   * ⚠️ 날짜를 말하지 않았으면 **날짜를 지어내 찍지 않는다.** 링크는 기본값으로 열리지만,
   *    카드에 박아두면 사용자가 그 날짜로 검색된 줄 안다.
   */
  it('날짜를 안 말하면 "날짜 미정" 으로 두고 가장 가까운 달 예상가를 보여준다', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: null,
        departMonth: null,
        country: null,
        // 날짜를 안 말한 **왕복**이다. `returnDate` 가 null 이어도 편도가 아니다.
        returnDate: null,
        oneWay: false,
        adults: 1,
        children: 0,
        infants: 0,
        price: { basis: 'month', perAdult: 298000, currency: 'KRW', month: '2027-01' },
        priceHidden: [],
        links: [],
      },
      [],
      null,
    ) as any;
    const text = card.template.outputs[0].textCard.description;
    expect(text).toContain('날짜 미정 왕복 · 성인 1명');
    expect(text).toContain('2027년 1월 왕복 기준 1인 예상 최저가 298,000원');
  });

  it('조건이 붙으면 예상가를 숨긴다', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: '2027-02-10',
        departMonth: null,
        country: null,
        returnDate: '2027-02-13',
        oneWay: false,
        adults: 1,
        children: 0,
        infants: 0,
        price: null,
        priceHidden: ['직항만'],
        links: [],
      },
      [],
      null,
    ) as any;
    const text = card.template.outputs[0].textCard.description;
    expect(text).toContain('직항만 조건은 판매처에서 직접 골라 주세요');
    expect(text).not.toContain('예상 최저가');
  });
});

describe('v2 관리 입력 검사', () => {
  it('모르는 칸·읽기 전용 칸은 400', () => {
    expect(() => parseBody(PLACE_COLUMNS, { name: 'x', isActve: false }, 'update')).toThrow(BadRequestException);
    expect(() => parseBody(PLACE_COLUMNS, { verifiedAt: '2026-01-01' }, 'update')).toThrow(BadRequestException);
    expect(() => parseBody(PLACE_COLUMNS, { name: 'x' }, 'create')).toThrow(BadRequestException);
    const values = parseBody(
      PLACE_COLUMNS,
      { regionId: 3, category: 'CAFE', name: ' 안목카페 ', lat: 37.7, lng: 128.9, details: { imageUrl: 'https://x' } },
      'create',
    );
    expect(values).toEqual({
      region_id: 3, category: 'CAFE', name: '안목카페', lat: 37.7, lng: 128.9, details: '{"imageUrl":"https://x"}',
    });
    expect(toApi(PLACE_COLUMNS, { ...values, is_active: 1, details: values.details })).toMatchObject({
      regionId: 3, isActive: true, details: { imageUrl: 'https://x' },
    });
  });

  it('영업시간: 둘 다 null 은 휴무, 24:00 까지, 요일은 한 번씩', () => {
    expect(
      parseHours({ hours: [{ dayOfWeek: 0, open: null, close: null }, { dayOfWeek: 1, open: '00:00', close: '24:00' }] }),
    ).toEqual([
      { day: 0, open: null, close: null },
      { day: 1, open: '00:00:00', close: '24:00:00' },
    ]);
    expect(() => parseHours({ hours: [{ dayOfWeek: 1, open: '09:00', close: null }] })).toThrow(BadRequestException);
    expect(() => parseHours({ hours: [{ dayOfWeek: 7, open: null, close: null }] })).toThrow(BadRequestException);
    expect(() =>
      parseHours({ hours: [{ dayOfWeek: 2, open: null, close: null }, { dayOfWeek: 2, open: null, close: null }] }),
    ).toThrow(BadRequestException);
    expect(() => parseHours({ hours: [{ dayOfWeek: 2, open: '24:30', close: '25:00' }] })).toThrow(BadRequestException);
  });

  it('태그: 0.3 초과, 있는 태그만, 기본 MANUAL', () => {
    expect(parseTags({ tags: [{ tagId: 1, score: 0.9 }] }, new Set([1]))).toEqual([{ tagId: 1, score: 0.9, source: 'MANUAL' }]);
    expect(() => parseTags({ tags: [{ tagId: 1, score: 0.3 }] }, new Set([1]))).toThrow(BadRequestException);
    expect(() => parseTags({ tags: [{ tagId: 2, score: 0.9 }] }, new Set([1]))).toThrow(BadRequestException);
    expect(() => parseTags({ tags: 'x' }, new Set([1]))).toThrow(BadRequestException);
  });

  it('시설: YES·NO·UNKNOWN', () => {
    expect(parseFacilities({ facilities: [{ facilityId: 1, status: 'YES' }] }, new Set([1]))).toEqual([
      { facilityId: 1, status: 'YES' },
    ]);
    expect(() => parseFacilities({ facilities: [{ facilityId: 1, status: 'MAYBE' }] }, new Set([1]))).toThrow();
  });
});

describe('v2 태그 생성 다듬기', () => {
  it('모르는 이름·0.3 이하를 버리고 점수순 10개', () => {
    const tags = cleanTags(
      [
        { name: '오션뷰', score: 0.95 },
        { name: '없는태그', score: 1 },
        { name: '조용한', score: 0.3 },
        { name: '로맨틱', score: 0.7 },
        { name: '오션뷰', score: 0.5 },
        { name: '연인', score: 'x' },
      ],
      META,
    );
    expect(tags).toEqual([
      { tagId: 3, name: '오션뷰', score: 0.95 },
      { tagId: 2, name: '로맨틱', score: 0.7 },
    ]);
  });

  it('임베딩 문장에 지역·종류·태그·확인된 시설이 들어간다', () => {
    const text = sourceTextOf(
      { id: 1, name: '파도호텔', name_local: null, category: 'STAY', region_id: 3, description: '바다 앞 호텔', address: null, details: null },
      META,
      ['오션뷰', '연인'],
      ['수영장'],
    );
    expect(text).toBe('강원 강릉 숙소 파도호텔. 바다 앞 호텔 오션뷰, 연인. 시설: 수영장.');
  });

  it('인기 순위는 시·군 단위다 — 동네를 주면 위로 올려 잡는다', () => {
    const 경포 = META.regions.find((r) => r.name === '경포')!;
    const 강릉 = META.regions.find((r) => r.name === '강릉')!;
    expect(cityOf(경포, META.regions)).toEqual(강릉);
    expect(cityOf(강릉, META.regions)).toEqual(강릉);
    expect(() => cityOf(META.regions.find((r) => r.name === '강원')!, META.regions)).toThrow(/시·군/);
  });

  it('모델이 준 순서로 줄을 세우고, 빠뜨린 곳은 버리지 않고 뒤에 붙인다', () => {
    const rows = [1, 2, 3].map((id) => ({ id, name: `장소${id}`, category: 'ATTRACTION', popularity: 1 - id / 10, region_name: '강릉' }));
    expect(applyRerank(rows, ['3', '1', '2']).map((r) => r.id)).toEqual([3, 1, 2]);
    // 두 번 적힌 번호와 없는 번호는 무시하고, 안 적힌 2 는 원래 순서로 꼴찌에 붙는다.
    expect(applyRerank(rows, ['3', '3', '99', '1']).map((r) => r.id)).toEqual([3, 1, 2]);
    expect(applyRerank(rows, []).map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('순위를 물을 때 번호·이름·동네만 준다 — 설명을 주면 긴 쪽이 유명해 보인다', () => {
    const meta = { ...META, categories: [...META.categories, { code: 'ATTRACTION', name: '관광지', sort_order: 9 }] };
    const text = rankInput(
      META.regions.find((r) => r.name === '강릉')!,
      ['ATTRACTION', 'BEACH'],
      [
        { id: 7, name: '오죽헌', category: 'ATTRACTION', popularity: 1, region_name: '강릉' },
        { id: 9, name: '경포해변', category: 'BEACH', popularity: 1, region_name: '경포' },
      ],
      meta,
    );
    expect(text).toBe(
      '지역: 대한민국 > 강원 > 강릉\n종류: 관광지, 바다\n장소:\n7. 오죽헌 (강릉, 관광지)\n9. 경포해변 (경포, 바다)',
    );
  });

  it('임베딩 문장에 위 지역까지 적는다 — "강릉 바다" 에서 경포가 안 밀리게', () => {
    const beach = { id: 1, name: '경포해수욕장', name_local: null, category: 'BEACH', region_id: 4, description: null, address: null, details: null };
    expect(sourceTextOf(beach, META, [], [])).toBe('강원 강릉 경포 바다 경포해수욕장.');
    // 위 지역 이름을 품은 이름이면 되풀이하지 않는다.
    const regions = [...META.regions, region(7, '제주', 'STATE', 1), region(8, '제주시', 'CITY', 7)];
    expect(sourceTextOf({ ...beach, region_id: 8 }, { ...META, regions }, [], [])).toBe('제주시 바다 경포해수욕장.');
  });
});

// 타입만 쓰는 import 가 지워지지 않게.
export type _Parsed = ParsedQuery;
