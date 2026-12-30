import { BadRequestException } from '@nestjs/common';

import { fillArgs, fillCategory, importArgs, importCategory } from '../src/modules/v2/admin/places-admin.controller';
import { nameMatches, pick, pickFood } from '../src/modules/v2/ai/kakao-local.service';
import {
  ancestorNames,
  distanceKm,
  FillUnavailableError,
  localNames,
  locateOverseas,
  popularityOf,
  toProposals,
  V2PlaceFillService,
} from '../src/modules/v2/ai/place-fill.service';
import { V2PlaceRankService } from '../src/modules/v2/ai/place-rank.service';
import { Meta, RegionRow } from '../src/modules/v2/recommend/meta.service';
import { FakeOpenAiService } from './fake-openai';
import { FakeV2EmbeddingService } from './fake-v2-embedding';

/**
 * 장소 채우기 (DESIGN.md 11장).
 *
 * 여기서 지키는 것은 **역할 분리**다 — 모델은 이름만 내고, 국내 좌표는 카카오가
 * 정하고, 순위는 코드가 매긴다. 하나라도 섞이면 틀린 좌표나 없는 장소가 조용히
 * 들어오는데, 그건 카드가 멀쩡히 나가므로 아무도 알아채지 못한다.
 */

const region = (
  id: number,
  name: string,
  level: RegionRow['level'],
  parent: number | null,
  countryCode = 'KR',
): RegionRow => ({ id, parent_id: parent, level, name, aliases: null, country_code: countryCode, timezone: null });

const KR = region(1, '대한민국', 'COUNTRY', null);
const GANGWON = region(2, '강원', 'STATE', 1);
const GANGNEUNG = region(3, '강릉', 'CITY', 2);
const JP = region(10, '일본', 'COUNTRY', null, 'JP');
const OSAKA = region(11, '오사카', 'CITY', 10, 'JP');

/** 사진 찾기는 여기서 안 돈다. 무엇을 맡겼는지만 본다. */
const images = { enqueue: jest.fn() };

const META: Meta = {
  categories: [
    { code: 'ATTRACTION', name: '관광지', sort_order: 2 },
    { code: 'BEACH', name: '바다', sort_order: 1 },
  ],
  tags: [
    { id: 1, type: 'COMPANION', name: '연인' },
    { id: 2, type: 'MOOD', name: '조용한' },
    { id: 3, type: 'THEME', name: '오션뷰' },
  ],
  facilities: [],
  regions: [KR, GANGWON, GANGNEUNG, JP, OSAKA],
  flightCities: [],
  airports: [],
};

describe('카카오 로컬 — 국내 장소가 실제로 있는지', () => {
  const doc = (over: Record<string, unknown> = {}) => ({
    id: '1',
    place_name: '오죽헌',
    address_name: '강원특별자치도 강릉시 죽헌동 201',
    road_address_name: '강원특별자치도 강릉시 율곡로3139번길 24',
    x: '128.8784',
    y: '37.7796',
    category_group_code: 'AT4',
    ...over,
  });

  it('이름이 한쪽을 품고 있으면 같은 곳으로 본다 — 카카오는 "강릉 오죽헌" 으로 들고 있다', () => {
    expect(nameMatches('강릉 오죽헌', '오죽헌')).toBe(true);
    expect(nameMatches('경포해변', '경포해수욕장')).toBe(false); // 품지도, 가깝지도 않다
    expect(nameMatches('안목해변', '안목해안')).toBe(true); // 자모 하나 차이
    expect(nameMatches('강릉중앙시장', '주문진수산시장')).toBe(false);
  });

  it('⚠️ 지역이 다르면 버린다 — "중앙시장" 은 전국에 있다', () => {
    const other = doc({ place_name: '중앙시장', address_name: '충북 제천시 중앙로 1', road_address_name: '' });
    expect(pick([other], '중앙시장', ['강릉', '강원', '대한민국'])).toBeNull();
    expect(pick([other], '중앙시장', ['제천', '충북'])?.name).toBe('중앙시장');
  });

  it('"제주도" 는 주소에 "제주특별자치도" 로 들어 있다 — 접미사를 떼고도 본다', () => {
    const jeju = doc({ place_name: '성산일출봉', address_name: '제주특별자치도 서귀포시 성산읍' });
    expect(pick([jeju], '성산일출봉', ['성산', '서귀포', '제주도'])?.name).toBe('성산일출봉');
  });

  it('관광명소(AT4)를 같은 이름의 다른 업종보다 먼저 집는다', () => {
    const cafe = doc({ id: '9', place_name: '오죽헌', category_group_code: 'CE7' });
    const spot = doc({ id: '7', category_group_code: 'AT4' });
    expect(pick([cafe, spot], '오죽헌', ['강릉'])?.placeId).toBe('7');
  });

  it('좌표를 숫자로 바꿔 돌려준다 — x 가 경도, y 가 위도다', () => {
    const found = pick([doc()], '오죽헌', ['강릉'])!;
    expect(found.lat).toBeCloseTo(37.7796);
    expect(found.lng).toBeCloseTo(128.8784);
    expect(found.address).toBe('강원특별자치도 강릉시 율곡로3139번길 24');
  });
});

describe('카카오 로컬 — 맛집·카페', () => {
  const doc = (id: string, name: string, group: string, address = '강원특별자치도 강릉시 초당동 1') => ({
    id, place_name: name, category_group_code: group, address_name: address, road_address_name: '', x: '128.9', y: '37.7',
  });
  const cafe = { prefer: 'CE7' as const };

  it('주차장 같은 다른 업종은 이름이 맞아도 버린다', () => {
    expect(pickFood([doc('1', '테라로사 주차장', 'PK6')], '테라로사', ['강릉'], cafe)).toBeNull();
    expect(pickFood([doc('1', '테라로사 주차장', 'PK6'), doc('2', '테라로사 경포호수점', 'CE7')], '테라로사', ['강릉'], cafe)?.placeId).toBe('2');
  });

  it('⚠️ 다른 시·군 지점과 한 글자 다른 가게는 버린다', () => {
    expect(pickFood([doc('1', '테라로사', 'CE7', '강원특별자치도 속초시 1')], '테라로사', ['강릉'], cafe)).toBeNull();
    expect(pickFood([doc('1', '할배국밥', 'FD6')], '할매국밥', ['강릉'], { prefer: 'FD6' })).toBeNull();
  });

  it('이름이 똑같은 것, 물어본 업종을 먼저 집는다', () => {
    const docs = [doc('1', '보사노바 2호점', 'CE7'), doc('2', '보사노바', 'FD6'), doc('3', '보사노바', 'CE7')];
    expect(pickFood(docs, '보사노바', ['강릉'], cafe)?.placeId).toBe('3');
  });

  it('주소는 시·군까지만 올라가 확인한다 — 시·군이 없는 동네는 시·도', () => {
    const anmok = region(4, '안목', 'DISTRICT', 3);
    const seoul = region(5, '서울', 'STATE', 1);
    const hongdae = region(6, '홍대', 'DISTRICT', 5);
    const all = [...META.regions, anmok, seoul, hongdae];
    expect(localNames(GANGNEUNG, all)).toEqual(['강릉']);
    expect(localNames(anmok, all)).toEqual(['안목', '강릉']);
    expect(localNames(hongdae, all)).toEqual(['홍대', '서울']);
  });
});

describe('모델 출력 정리', () => {
  it('이름 없는 줄은 버리고, 모르는 종류는 ETC 로, 음수 입장료는 모름으로', () => {
    const out = toProposals(
      [
        { name: '', description: 'x' },
        {
          name: '오죽헌',
          description: '신사임당이 살던 집',
          attractionType: '모르는종류',
          admissionFee: -1,
          stayMinutes: 0,
          lat: 37.78,
          lng: 128.88,
          tags: [{ name: '조용한', score: 0.8 }],
        },
      ],
      10,
    );
    expect(out).toHaveLength(1);
    expect(out[0].attractionType).toBe('ETC');
    expect(out[0].admissionFee).toBeNull();
    expect(out[0].stayMinutes).toBeNull();
    expect(out[0].tags).toEqual([{ name: '조용한', score: 0.8 }]);
  });

  it('입장료 0 은 무료다 — null 로 바꾸지 않는다', () => {
    expect(toProposals([{ name: '경포해변', admissionFee: 0 }], 10)[0].admissionFee).toBe(0);
  });

  it('⚠️ 모르는 값(null·빈 칸)을 0 으로 바꾸지 않는다 — 입장료면 무료, 좌표면 적도 앞바다가 된다', () => {
    const [p] = toProposals([{ name: 'a', admissionFee: null, lat: null, lng: '' }], 10);
    expect(p).toMatchObject({ admissionFee: null, lat: null, lng: null });
    expect(toProposals([{ name: 'a', admissionFee: '' }], 10)[0].admissionFee).toBeNull();
    expect(toProposals([{ name: 'a', admissionFee: '3000' }], 10)[0].admissionFee).toBe(3000);
  });

  it('가격대는 1~4 만, 대표메뉴는 다섯 개까지', () => {
    const [p] = toProposals([{ name: 'a', priceLevel: 2, menu: ['1', '2', '', '4', '5', '6', '7'] }], 10);
    expect(p).toMatchObject({ priceLevel: 2, menu: ['1', '2', '4', '5', '6'] });
    expect(toProposals([{ name: 'a', priceLevel: 9 }], 10)[0].priceLevel).toBeNull();
  });

  it('요청한 수를 넘으면 자른다', () => {
    expect(toProposals([{ name: 'a' }, { name: 'b' }, { name: 'c' }], 2)).toHaveLength(2);
  });
});

describe('순위와 좌표', () => {
  it('모델이 낸 순서를 인기도로 옮긴다 — 1등이 1.0', () => {
    expect(popularityOf(0, 10)).toBe(1);
    expect(popularityOf(9, 10)).toBe(0.1);
    expect(popularityOf(0, 1)).toBe(1);
  });

  it('지역 이름은 좁은 쪽부터 위로 올라간다', () => {
    expect(ancestorNames(GANGNEUNG, META.regions)).toEqual(['강릉', '강원', '대한민국']);
  });

  it('해외 — 지역 중심에서 멀면 버린다 (대륙이 바뀐 좌표)', () => {
    const osakaCastle = { name: '오사카성', lat: 34.6873, lng: 135.5259 } as never;
    const center = { lat: 34.69, lng: 135.5 };
    expect(locateOverseas(osakaCastle, center, 80)).toMatchObject({ source: 'ai', sourceId: null });
    expect(locateOverseas(osakaCastle, { lat: 48.85, lng: 2.35 }, 80)).toEqual({
      reason: '지역 중심에서 80km 넘게 떨어졌다',
    });
  });

  it('해외 — 좌표가 없으면 버린다. 중심을 못 받았으면 거리로 거르지 않는다', () => {
    expect(locateOverseas({ name: 'x', lat: null, lng: null } as never, null, 80)).toEqual({ reason: '좌표가 없다' });
    expect(locateOverseas({ name: 'x', lat: 1, lng: 1 } as never, null, 80)).toMatchObject({ lat: 1 });
  });

  it('거리 계산이 대충이라도 맞는다 — 서울에서 부산은 325km 쯤', () => {
    expect(distanceKm({ lat: 37.5665, lng: 126.978 }, { lat: 35.1796, lng: 129.0756 })).toBeCloseTo(325, -1);
  });
});

describe('관리 API 입력', () => {
  it('맛집·카페는 받기만 한다 — 우리 모델로는 채우지 않는다', () => {
    expect(importCategory('restaurant')).toBe('RESTAURANT');
    expect(importCategory('CAFE')).toBe('CAFE');
    expect(() => importCategory('STAY')).toThrow(BadRequestException);
    expect(importArgs({ regionId: 3, category: 'CAFE', places: [{ name: 'x' }] }).category).toBe('CAFE');
    expect(() => fillCategory('RESTAURANT')).toThrow(BadRequestException);
    expect(fillCategory('attraction')).toBe('ATTRACTION');
    expect(fillCategory('BEACH')).toBe('BEACH');
  });

  it('지역 id 가 없으면 400', () => {
    expect(() => fillArgs({ category: 'ATTRACTION' })).toThrow(BadRequestException);
    expect(fillArgs({ regionId: 3, category: 'BEACH' })).toEqual({ regionId: 3, category: 'BEACH' });
  });

  it('import — 지역은 id 나 이름 중 하나, 장소는 한 지역 몫까지', () => {
    expect(() => importArgs({ category: 'ATTRACTION', places: [{ name: 'x' }] })).toThrow(BadRequestException);
    expect(() => importArgs({ regionName: '강릉', category: 'ATTRACTION', places: [] })).toThrow(BadRequestException);
    expect(() =>
      importArgs({ regionId: 3, category: 'ATTRACTION', places: Array.from({ length: 101 }, () => ({ name: 'x' })) }),
    ).toThrow(BadRequestException);
    expect(importArgs({ regionName: '강릉', category: 'ATTRACTION', places: [{ name: 'x' }] })).toMatchObject({
      regionName: '강릉',
      category: 'ATTRACTION',
      center: null,
    });
  });

  it('import — 말이 안 되는 중심 좌표는 없는 것으로 본다 (거리로 안 거를 뿐이다)', () => {
    const args = importArgs({ regionId: 3, category: 'BEACH', center: { lat: 999, lng: 0 }, places: [{ name: 'x' }] });
    expect(args.center).toBeNull();
  });
});

describe('지역 하나 채우기', () => {
  const openai = new FakeOpenAiService();
  const embeddings = new FakeV2EmbeddingService();

  const proposals = (names: string[], over: Record<string, unknown> = {}) => ({
    center: { lat: 37.75, lng: 128.9 },
    places: names.map((name) => ({
      name,
      nameLocal: null,
      area: null,
      description: `${name} 설명`,
      attractionType: 'HISTORY',
      admissionFee: 3000,
      needBooking: false,
      bestTime: null,
      indoor: false,
      stayMinutes: 60,
      lat: 37.78,
      lng: 128.88,
      tags: [
        { name: '조용한', score: 0.8 },
        { name: '없는태그', score: 0.9 },
        { name: '연인', score: 0.2 },
      ],
      ...over,
    })),
  });

  const build = (over: { kakao?: unknown; fills?: Record<string, unknown> } = {}) => {
    const inserted: { place: Record<string, unknown>; attraction: Record<string, unknown> | null }[] = [];
    const finished: unknown[] = [];
    const tags: unknown[] = [];
    const embedded: unknown[] = [];
    const fills = {
      claim: jest.fn().mockResolvedValue(true),
      finish: jest.fn(async (...args: unknown[]) => void finished.push(args)),
      existingNames: jest.fn().mockResolvedValue([]),
      insertPlace: jest.fn(async (place: Record<string, unknown>, attraction: Record<string, unknown> | null) => {
        inserted.push({ place, attraction });
        return inserted.length;
      }),
      ...over.fills,
    };
    const places = {
      replaceTags: jest.fn(async (...args: unknown[]) => void tags.push(args)),
      saveEmbedding: jest.fn(async (...args: unknown[]) => void embedded.push(args)),
    };
    const kakao = over.kakao ?? {
      enabled: true,
      find: jest.fn(async (name: string) =>
        name === '없는곳'
          ? null
          : { name: `강릉 ${name}`, address: '강원 강릉시 1', lat: 37.77, lng: 128.87, placeId: `kakao-${name}` },
      ),
    };
    const service = new V2PlaceFillService(
      {
        v2FillModel: 'test-model',
        v2FillEffort: 'low',
        v2FillTimeoutMs: 1000,
        v2FillCount: 12,
        v2FillRedoDays: 7,
        v2FillMaxKm: 80,
        v2FillOnDemand: true,
        v2FillMinResults: 5,
      } as never,
      fills as never,
      places as never,
      { get: async () => META } as never,
      openai as never,
      embeddings as never,
      kakao as never,
      images as never,
    );
    return { service, fills, places, kakao, inserted, finished, tags, embedded };
  };

  beforeEach(() => {
    openai.reset();
    embeddings.reset();
    openai.handlers.v2_place_fill = () => proposals(['오죽헌', '선교장']);
  });

  it('국내 — 카카오가 준 이름·주소·좌표로 저장한다. 모델 좌표는 쓰지 않는다', async () => {
    const { service, inserted } = build();
    const result = await service.fillRegion(3, 'ATTRACTION');

    expect(result).toMatchObject({ regionName: '강릉', found: 2, saved: 2, skipped: false });
    expect(inserted[0].place).toMatchObject({
      regionId: 3,
      category: 'ATTRACTION',
      name: '강릉 오죽헌',
      address: '강원 강릉시 1',
      lat: 37.77,
      lng: 128.87,
      source: 'kakao',
      sourceId: 'kakao-오죽헌',
      popularity: 1,
    });
    expect(inserted[1].place).toMatchObject({ popularity: 0.5, sourceId: 'kakao-선교장' });
    expect(inserted[0].attraction).toEqual({
      attractionType: 'HISTORY',
      admissionFee: 3000,
      needBooking: false,
      bestTime: null,
    });
  });

  it('들어간 장소의 사진 찾기를 맡기고, 영문명을 같이 저장한다', async () => {
    images.enqueue.mockClear();
    const { service, inserted } = build();
    openai.handlers.v2_place_fill = () => proposals(['오죽헌', '없는곳'], { nameEn: 'Ojukheon' });
    await service.fillRegion(3, 'ATTRACTION');
    expect(inserted[0].place).toMatchObject({ nameEn: 'Ojukheon' });
    expect(images.enqueue).toHaveBeenCalledWith([1]);
  });

  it('⚠️ 카카오가 못 찾은 곳은 버린다 — 그게 실존 확인이다', async () => {
    const { service, inserted } = build();
    openai.handlers.v2_place_fill = () => proposals(['오죽헌', '없는곳']);
    const result = await service.fillRegion(3, 'ATTRACTION');

    expect(result).toMatchObject({ found: 2, saved: 1 });
    expect(result.dropped).toEqual([{ name: '없는곳', reason: '카카오 로컬에서 못 찾았다' }]);
    expect(inserted).toHaveLength(1);
  });

  it('태그는 목록에 있는 것만, 0.3 이하는 빼고 LLM 으로 단다', async () => {
    const { service, tags } = build();
    await service.fillRegion(3, 'ATTRACTION');
    expect(tags[0]).toEqual([1, [{ tagId: 2, score: 0.8, source: 'LLM' }]]);
  });

  it('임베딩은 들어간 장소를 한 번에 만든다', async () => {
    const { service, embedded } = build();
    await service.fillRegion(3, 'ATTRACTION');
    expect(embeddings.calls).toHaveLength(1);
    expect(embeddings.calls[0]).toHaveLength(2);
    expect(embeddings.calls[0][0]).toContain('강릉 관광지 강릉 오죽헌');
    expect(embedded).toHaveLength(2);
  });

  it('임베딩이 실패해도 장소는 남는다 — 순위에서 분위기만 안 먹는다', async () => {
    const { service, inserted, finished } = build();
    embeddings.failNext = true;
    const result = await service.fillRegion(3, 'ATTRACTION');
    expect(result.saved).toBe(2);
    expect(inserted).toHaveLength(2);
    expect(finished[0]).toEqual([3, 'ATTRACTION', '', 'DONE', 2, 2]);
  });

  it('바다는 종류가 늘 자연이다 — v2_attraction_details 를 같이 쓴다', async () => {
    const { service, inserted } = build();
    openai.handlers.v2_place_fill = () => proposals(['경포해변']);
    await service.fillRegion(3, 'BEACH');
    expect(inserted[0].place).toMatchObject({ category: 'BEACH' });
    expect(inserted[0].attraction).toMatchObject({ attractionType: 'NATURE' });
  });

  it('해외 — 모델 좌표를 쓰고 source 는 ai 다. 카카오를 부르지 않는다', async () => {
    const { service, inserted, kakao } = build();
    openai.handlers.v2_place_fill = () => ({
      center: { lat: 34.69, lng: 135.5 },
      places: [
        { name: '오사카성', nameLocal: '大阪城', description: '천수각', attractionType: 'HISTORY', lat: 34.6873, lng: 135.5259, tags: [] },
        { name: '엉뚱한곳', description: '좌표가 파리다', attractionType: 'ETC', lat: 48.85, lng: 2.35, tags: [] },
      ],
    });
    const result = await service.fillRegion(11, 'ATTRACTION');

    expect((kakao as { find: jest.Mock }).find).not.toHaveBeenCalled();
    expect(result).toMatchObject({ found: 2, saved: 1 });
    expect(inserted[0].place).toMatchObject({ name: '오사카성', nameLocal: '大阪城', source: 'ai', sourceId: null });
    expect(result.dropped[0].reason).toContain('80km');
  });

  it('이미 등록된 이름은 다시 넣지 않고, 모델에게도 알려준다', async () => {
    const { service, fills, inserted } = build({ fills: { existingNames: jest.fn().mockResolvedValue(['오죽헌']) } });
    const result = await service.fillRegion(3, 'ATTRACTION');

    expect(openai.calls[0].input).toContain('이미 등록된 곳(다시 내지 마라): 오죽헌');
    expect(inserted).toHaveLength(1);
    expect(result.dropped).toEqual([{ name: '오죽헌', reason: '이미 등록된 곳' }]);
    expect(fills.existingNames).toHaveBeenCalledWith([3], 'ATTRACTION');
  });

  it('고유 키에 막히면(같은 장소 id) 조용히 넘어간다 — 좁은 지역이 먼저 가져간 것이다', async () => {
    const { service } = build({ fills: { insertPlace: jest.fn().mockResolvedValue(null) } });
    const result = await service.fillRegion(3, 'ATTRACTION');
    expect(result).toMatchObject({ found: 2, saved: 0 });
    expect(result.dropped.map((d) => d.reason)).toEqual(['이미 등록된 곳 (같은 장소 id)', '이미 등록된 곳 (같은 장소 id)']);
  });

  it('다른 서버가 돌고 있으면 아무것도 하지 않는다', async () => {
    const { service, fills } = build({ fills: { claim: jest.fn().mockResolvedValue(false) } });
    const result = await service.fillRegion(3, 'ATTRACTION');
    expect(result.skipped).toBe(true);
    expect(fills.finish).not.toHaveBeenCalled();
    expect(openai.calls).toHaveLength(0);
  });

  it('⚠️ 실패해도 기록을 남긴다 — 안 남기면 10분 동안 아무도 다시 못 돈다', async () => {
    const { service, finished } = build();
    openai.failNext = true;
    await expect(service.fillRegion(3, 'ATTRACTION')).rejects.toThrow();
    expect(finished[0]).toEqual([3, 'ATTRACTION', '', 'FAILED', 0, 0]);
  });

  it('국내인데 카카오 키가 없으면 채우지 않는다 — 모델 좌표로 핀을 꽂을 수는 없다', async () => {
    const { service } = build({ kakao: { enabled: false, find: jest.fn() } });
    await expect(service.fillRegion(3, 'ATTRACTION')).rejects.toThrow(FillUnavailableError);
    // 해외는 같은 상태에서도 된다 — 지도 링크가 이름으로 열린다.
    openai.handlers.v2_place_fill = () => ({ center: { lat: 34.69, lng: 135.5 }, places: [] });
    await expect(service.fillRegion(11, 'ATTRACTION')).resolves.toMatchObject({ saved: 0 });
  });
});

describe('발화 중 백그라운드 채우기', () => {
  const service = (over: Record<string, unknown> = {}) =>
    new V2PlaceFillService(
      { v2FillOnDemand: true, ...over } as never,
      {} as never,
      {} as never,
      {} as never,
      { enabled: true } as never,
      {} as never,
      { enabled: true } as never,
      images as never,
    );

  it('⚠️ 시·도와 나라는 채우지 않는다 — 장소는 가장 좁은 지역에 있어야 한다', () => {
    expect(service().startInBackground(GANGWON, ['ATTRACTION'])).toBe(false);
    expect(service().startInBackground(KR, ['ATTRACTION'])).toBe(false);
  });

  it('아직 못 채우는 종류만 물었으면 시작하지 않는다 — "더 찾아볼게요" 도 안 나간다', () => {
    expect(service().startInBackground(GANGNEUNG, ['CAFE', 'RESTAURANT'])).toBe(false);
    expect(service().startInBackground(GANGNEUNG, ['CAFE', 'ATTRACTION'])).toBe(true);
  });

  it('꺼 두면 시작하지 않는다', () => {
    expect(service({ v2FillOnDemand: false }).startInBackground(GANGNEUNG, ['ATTRACTION'])).toBe(false);
  });
});

describe('밖에서 만든 장소 받기 (import)', () => {
  const embeddings = new FakeV2EmbeddingService();
  const openai = new FakeOpenAiService();

  const place = (name: string, over: Record<string, unknown> = {}) => ({
    name,
    description: `${name} 설명`,
    attractionType: 'HISTORY',
    lat: 1.1, // ⚠️ 엉뚱한 좌표 — 국내면 카카오 값으로 덮여야 한다
    lng: 2.2,
    tags: [{ name: '조용한', score: 0.9 }],
    ...over,
  });

  const build = (over: { kakao?: unknown } = {}) => {
    const inserted: Record<string, unknown>[] = [];
    const marked: unknown[] = [];
    const fills = {
      existingNames: jest.fn().mockResolvedValue([]),
      insertPlace: jest.fn(async (p: Record<string, unknown>) => {
        inserted.push(p);
        return inserted.length;
      }),
      markDone: jest.fn(async (...args: unknown[]) => void marked.push(args)),
      claim: jest.fn(),
      finish: jest.fn(),
    };
    const places = { replaceTags: jest.fn(), saveEmbedding: jest.fn() };
    const kakao = over.kakao ?? {
      enabled: true,
      find: jest.fn(async (name: string) => ({
        name,
        address: '강원 강릉시 1',
        lat: 37.77,
        lng: 128.87,
        placeId: `kakao-${name}`,
      })),
    };
    const service = new V2PlaceFillService(
      { v2FillMaxKm: 80 } as never,
      fills as never,
      places as never,
      { get: async () => META } as never,
      openai as never,
      embeddings as never,
      kakao as never,
      images as never,
    );
    return { service, fills, places, inserted, marked };
  };

  beforeEach(() => {
    openai.reset();
    embeddings.reset();
  });

  it('⚠️ 국내는 보낸 좌표를 안 쓴다 — 카카오가 확인한 값으로 넣는다', async () => {
    const { service, inserted } = build();
    const result = await service.importPlaces({
      regionId: 3,
      category: 'ATTRACTION',
      places: [place('오죽헌'), place('선교장')],
    });

    expect(result).toMatchObject({ regionName: '강릉', found: 2, saved: 2 });
    expect(inserted[0]).toMatchObject({ lat: 37.77, lng: 128.87, source: 'kakao', sourceId: 'kakao-오죽헌' });
    expect(openai.calls).toHaveLength(0); // 모델을 부르지 않는다
  });

  it('맛집 — 관광지 상세 없이 가격대·대표메뉴를 넣고, 엄격한 기준으로 확인한다', async () => {
    const find = jest.fn(async (name: string) => ({ name, address: 'a', lat: 37.7, lng: 128.8, placeId: 'k' }));
    const { service, fills, inserted } = build({ kakao: { enabled: true, find } });
    await service.importPlaces({
      regionId: 3,
      category: 'RESTAURANT',
      places: [place('초당할머니순두부', { priceLevel: 1, menu: ['순두부백반'], admissionFee: 0 })],
    });
    expect(find).toHaveBeenCalledWith('초당할머니순두부', ['강릉'], { prefer: 'FD6' });
    expect(inserted[0]).toMatchObject({ category: 'RESTAURANT', priceLevel: 1, details: { menu: ['순두부백반'] }, stayMinutes: 60 });
    expect(fills.insertPlace.mock.calls[0][1 as never]).toBeNull();
    expect(embeddings.calls[0][0]).toContain('대표메뉴: 순두부백반.');
    expect(openai.calls).toHaveLength(0);
  });

  it('지역을 이름으로도 찾는다 — 별칭·오타 교정이 발화와 같은 규칙이다', async () => {
    const { service } = build();
    await expect(service.importPlaces({ regionName: '강릉', category: 'ATTRACTION', places: [place('오죽헌')] }))
      .resolves.toMatchObject({ regionId: 3, saved: 1 });
  });

  it('⚠️ 시·도에는 못 넣는다 — 하위 지역 검색에 안 잡힌다', async () => {
    const { service } = build();
    await expect(
      service.importPlaces({ regionName: '강원', category: 'ATTRACTION', places: [place('오죽헌')] }),
    ).rejects.toThrow(FillUnavailableError);
  });

  it('해외는 보낸 좌표를 쓰되 중심에서 먼 것은 버린다', async () => {
    const { service, inserted } = build();
    const result = await service.importPlaces({
      regionId: 11,
      category: 'ATTRACTION',
      center: { lat: 34.69, lng: 135.5 },
      places: [place('오사카성', { lat: 34.6873, lng: 135.5259 }), place('엉뚱한곳', { lat: 48.85, lng: 2.35 })],
    });
    expect(result).toMatchObject({ found: 2, saved: 1 });
    expect(inserted[0]).toMatchObject({ lat: 34.6873, source: 'ai', sourceId: null });
  });

  it('끝나면 그 지역을 DONE 으로 적는다 — 일괄 채우기가 모델을 또 쓰지 않게', async () => {
    const { service, marked } = build();
    await service.importPlaces({ regionId: 3, category: 'ATTRACTION', places: [place('오죽헌')] });
    expect(marked[0]).toEqual([3, 'ATTRACTION', '', 1, 1]);
  });

  it('dryRun 은 아무것도 저장하지 않고 몇 곳이 살아남는지만 센다', async () => {
    const { service, fills, places, marked } = build({
      kakao: { enabled: true, find: jest.fn(async (name: string) => (name === '없는곳' ? null : { name, address: 'a', lat: 37.7, lng: 128.8, placeId: 'k' })) },
    });
    const result = await service.importPlaces({
      regionId: 3,
      category: 'ATTRACTION',
      places: [place('오죽헌'), place('없는곳')],
      dryRun: true,
    });

    expect(result).toMatchObject({ found: 2, saved: 1 });
    expect(result.dropped[0].reason).toBe('카카오 로컬에서 못 찾았다');
    expect(fills.insertPlace).not.toHaveBeenCalled();
    expect(places.saveEmbedding).not.toHaveBeenCalled();
    expect(marked).toHaveLength(0);
  });
});

describe('AI 로 후보만 뽑기 (suggest — 관리 화면 버튼)', () => {
  const openai = new FakeOpenAiService();
  const embeddings = new FakeV2EmbeddingService();

  const build = () => {
    const fills = {
      existingNames: jest.fn().mockResolvedValue(['선교장']),
      insertPlace: jest.fn(),
      claim: jest.fn(),
      finish: jest.fn(),
      markDone: jest.fn(),
    };
    const places = { replaceTags: jest.fn(), saveEmbedding: jest.fn() };
    const kakao = {
      enabled: true,
      find: jest.fn(async (name: string) =>
        name === '없는곳' ? null : { name: `강릉 ${name}`, address: '강원 강릉시 1', lat: 37.77, lng: 128.87, placeId: `k-${name}` },
      ),
    };
    const service = new V2PlaceFillService(
      { v2FillModel: 'm', v2FillEffort: 'low', v2FillTimeoutMs: 1000, v2FillCount: 12, v2FillMaxKm: 80 } as never,
      fills as never,
      places as never,
      { get: async () => META } as never,
      openai as never,
      embeddings as never,
      kakao as never,
      images as never,
    );
    return { service, fills, places };
  };

  beforeEach(() => {
    openai.reset();
    embeddings.reset();
    openai.handlers.v2_place_fill = () => ({
      center: { lat: 37.75, lng: 128.9 },
      places: ['오죽헌', '선교장', '없는곳'].map((name) => ({
        name,
        description: `${name} 설명`,
        attractionType: 'HISTORY',
        lat: 1,
        lng: 2,
        tags: [{ name: '조용한', score: 0.8 }],
      })),
    });
  });

  it('저장하지 않고 후보를 돌려준다 — 기록도 안 남긴다', async () => {
    const { service, fills, places } = build();
    const result = await service.suggest({ regionId: 3, category: 'ATTRACTION' });

    expect(result).toMatchObject({ regionId: 3, regionName: '강릉', center: { lat: 37.75, lng: 128.9 } });
    expect(fills.insertPlace).not.toHaveBeenCalled();
    expect(fills.markDone).not.toHaveBeenCalled();
    expect(fills.claim).not.toHaveBeenCalled();
    expect(places.saveEmbedding).not.toHaveBeenCalled();
  });

  it('넣을 수 없는 후보도 빼지 않고 이유를 단다 — 왜 몇 곳뿐인지 보여야 한다', async () => {
    const { service } = build();
    const { candidates } = await service.suggest({ regionId: 3, category: 'ATTRACTION' });

    expect(candidates.map((c) => [c.place.name, c.status, c.reason])).toEqual([
      ['강릉 오죽헌', 'OK', null],
      ['선교장', 'DUPLICATE', '이미 등록된 곳'],
      ['없는곳', 'DROPPED', '카카오 로컬에서 못 찾았다'],
    ]);
  });

  it('고른 것을 그대로 import 로 돌려보낼 수 있다 — 이름·좌표가 확인된 값으로 바뀌어 있다', async () => {
    const { service } = build();
    const { candidates } = await service.suggest({ regionId: 3, category: 'ATTRACTION' });
    const ok = candidates.find((c) => c.status === 'OK')!;

    expect(ok.place).toMatchObject({ name: '강릉 오죽헌', lat: 37.77, lng: 128.87 });
    expect(ok.resolved).toMatchObject({ address: '강원 강릉시 1', source: 'kakao', sourceId: 'k-오죽헌' });
  });

  it('지역 이름으로도 뽑는다. 시·도면 막는다', async () => {
    const { service } = build();
    await expect(service.suggest({ regionName: '강릉', category: 'ATTRACTION' })).resolves.toMatchObject({ regionId: 3 });
    await expect(service.suggest({ regionName: '강원', category: 'ATTRACTION' })).rejects.toThrow(FillUnavailableError);
  });
});

describe('인기 순위 다시 매기기 (rerank — 관리 화면 버튼)', () => {
  const openai = new FakeOpenAiService();
  const ANMOK = region(4, '안목', 'DISTRICT', 3);
  const meta: Meta = { ...META, regions: [...META.regions, ANMOK] };

  /** 강릉(시)에 둘, 안목(동네)에 하나. 셋 다 "강릉 관광지" 후보다. */
  const rows = [
    { id: 1, name: '오죽헌', category: 'ATTRACTION', popularity: 1, region_name: '강릉' },
    { id: 2, name: '선교장', category: 'ATTRACTION', popularity: 0.5, region_name: '강릉' },
    { id: 3, name: '안목해변', category: 'BEACH', popularity: 1, region_name: '안목' },
  ];

  const build = () => {
    const places = { rankable: jest.fn().mockResolvedValue(rows), setPopularities: jest.fn() };
    const service = new V2PlaceRankService(
      { v2FillModel: 'm', v2FillEffort: 'low', v2FillTimeoutMs: 1000 } as never,
      places as never,
      { get: async () => meta } as never,
      openai as never,
    );
    return { service, places };
  };

  beforeEach(() => {
    openai.reset();
    openai.handlers.v2_place_rank = () => ({ order: ['3', '1', '2'] });
  });

  it('동네 것까지 한 줄로 세운다 — 1.0 짜리 1등이 하나만 남는다', async () => {
    const { service, places } = build();
    const result = await service.rerank({ regionId: 3 });

    expect(places.rankable).toHaveBeenCalledWith([3, 4], ['ATTRACTION', 'BEACH'], expect.any(Number));
    expect(result.places.map((p) => [p.name, p.popularity])).toEqual([
      ['안목해변', 1],
      ['오죽헌', 0.67],
      ['선교장', 0.33],
    ]);
    expect(places.setPopularities).toHaveBeenCalledWith([
      { id: 3, popularity: 1 },
      { id: 1, popularity: 0.67 },
      { id: 2, popularity: 0.33 },
    ]);
  });

  it('동네를 줘도 그 위 시·군을 센다 — 경포만 세워 봐야 강릉과 못 견준다', async () => {
    const { service } = build();
    await expect(service.rerank({ regionId: 4 })).resolves.toMatchObject({ regionId: 3, regionName: '강릉' });
    await expect(service.rerank({ regionName: '강원' })).rejects.toThrow(FillUnavailableError);
  });

  it('dryRun 은 순서만 돌려주고 저장하지 않는다', async () => {
    const { service, places } = build();
    const result = await service.rerank({ regionId: 3, dryRun: true });

    expect(result.dryRun).toBe(true);
    expect(result.places[0].name).toBe('안목해변');
    expect(places.setPopularities).not.toHaveBeenCalled();
  });

  it('장소가 한 곳뿐이면 모델을 부르지 않는다 — 빈 지역에도 돈이 든다', async () => {
    const { service, places } = build();
    places.rankable.mockResolvedValue([rows[0]]);
    const result = await service.rerank({ regionId: 3 });

    expect(openai.calls).toHaveLength(0);
    expect(result).toMatchObject({ total: 1, ordered: 0 });
  });

  it('모델이 빠뜨린 곳은 인기도를 뺏기지 않고 뒤에 붙는다', async () => {
    const { service } = build();
    openai.handlers.v2_place_rank = () => ({ order: ['2'] });
    const result = await service.rerank({ regionId: 3 });

    expect(result).toMatchObject({ total: 3, ordered: 1 });
    expect(result.places.map((p) => p.name)).toEqual(['선교장', '오죽헌', '안목해변']);
  });
});
