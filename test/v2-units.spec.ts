import { BadRequestException } from '@nestjs/common';

import { resolveStay } from '../src/modules/hotel/search-url';
import { cleanTags, sourceTextOf } from '../src/modules/v2/ai/place-enrich.service';
import { dot, normalize, toBuffer, toVector } from '../src/modules/v2/ai/embedding.service';
import { missingOf, normalizeQuery } from '../src/modules/v2/ai/query-analyzer.service';
import { ParsedQuery } from '../src/modules/v2/ai/query.types';
import { parseFacilities, parseHours, parseTags } from '../src/modules/v2/admin/places-admin.controller';
import { PLACE_COLUMNS } from '../src/modules/v2/admin/resources';
import { parseBody, toApi } from '../src/modules/v2/admin/resource';
import { categoryLabel, flightCard, placesNotice, stayLine } from '../src/modules/v2/kakao/cards';
import { IssuedLink } from '../src/modules/v2/links/outbound-link.service';
import { addDays, resolveDate, shortDate } from '../src/modules/v2/recommend/dates';
import { defaultAirport, resolveEnd } from '../src/modules/v2/recommend/flight.service';
import { Meta, RegionRow, resolveRegion, subtreeIds } from '../src/modules/v2/recommend/meta.service';
import { categoriesOf, linkOf, pickTop, stayOfQuery } from '../src/modules/v2/recommend/place-search.service';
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
    { code: 'SEL', name: '서울', aliases: ['인천'], region_id: null, provider_codes: { defaultAirport: 'ICN' } },
    { code: 'OSA', name: '오사카', aliases: null, region_id: null, provider_codes: null },
    { code: 'YNY', name: '양양', aliases: null, region_id: 2, provider_codes: null },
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
      new Map(),
    );
    expect(ranked.map((r) => r.id)).toEqual([2, 3, 1]);
    expect(ranked[0].score).toBeCloseTo(0.5 * AUTO_PENALTY);
    expect(ranked.find((r) => r.id === 1)!.similarity).toBe(0);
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
    expect(flight.missing).toEqual(['flight.destination', 'flight.nights']);
    expect(missingOf({ ...flight, flight: { ...flight.flight!, destination: '오사카', oneWay: true } })).toEqual([]);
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

  it('검수 전·시설 미확인·제휴 링크를 안내한다', () => {
    const notice = placesNotice(
      {
        kind: 'ok',
        region: META.regions[2],
        center: null,
        radiusM: null,
        categories: ['STAY'],
        stay: null,
        places: [{ auto: true, unconfirmed: ['수영장'] } as never],
      },
      [link('trip')],
    );
    expect(notice).toContain('확인 필요');
    expect(notice).toContain('검수 전');
    expect(notice).toContain('제휴링크');
    expect(placesNotice({ kind: 'ok', region: null, center: null, radiusM: null, categories: [], stay: null, places: [] }, [link(null)])).toBe('');
  });

  it('항공권은 판매처 버튼 3개까지, 예상가가 없으면 판매처에서 확인', () => {
    const card = flightCard(
      {
        kind: 'ok',
        searchId: 1,
        origin: { label: '서울' } as never,
        dest: { label: '오사카' } as never,
        departDate: '2027-01-12',
        returnDate: '2027-01-15',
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
    expect(text).toBe('강릉 숙소 파도호텔. 바다 앞 호텔 오션뷰, 연인. 시설: 수영장.');
  });
});

// 타입만 쓰는 import 가 지워지지 않게.
export type _Parsed = ParsedQuery;
