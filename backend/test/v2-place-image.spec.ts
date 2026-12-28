import { BadRequestException } from '@nestjs/common';

import { parseBody } from '../src/modules/v2/admin/resource';
import { PLACE_COLUMNS } from '../src/modules/v2/admin/resources';
import { latin, V2PlaceImageService } from '../src/modules/v2/ai/place-image.service';
import { placesCard } from '../src/modules/v2/kakao/cards';
import { Meta, RegionRow } from '../src/modules/v2/recommend/meta.service';
import { regionLabel } from '../src/modules/v2/recommend/place-search.service';
import * as wiki from '../src/modules/attraction/attraction-image';

/** v2 썸네일 — 카드에는 썸네일·이름·지역만, 사진은 위키미디어에서. */

const region = (id: number, name: string, level: RegionRow['level'], parent: number | null, aliases: string[] | null = null): RegionRow => ({
  id, parent_id: parent, level, name, aliases, country_code: 'KR', timezone: null,
});
const REGIONS = [region(1, '강원', 'STATE', null), region(3, '강릉', 'CITY', 1, ['강릉시', 'gangneung']), region(4, '안목', 'DISTRICT', 3)];
const BY_ID = new Map(REGIONS.map((r) => [r.id, r]));

describe('카드의 지역', () => {
  it('동네는 위 지역을 붙이고, 지역 안 위치를 덧붙인다', () => {
    expect(regionLabel(REGIONS[1], BY_ID)).toBe('강릉');
    expect(regionLabel(REGIONS[2], BY_ID)).toBe('강릉 안목');
    expect(regionLabel(REGIONS[1], BY_ID, '죽헌동')).toBe('강릉 죽헌동');
    expect(regionLabel(REGIONS[1], BY_ID, '강릉 죽헌동')).toBe('강릉 죽헌동');
    expect(regionLabel(REGIONS[2], BY_ID, '안목')).toBe('강릉 안목');
  });
});

describe('장소 카드', () => {
  const pick = (over: Record<string, unknown>) => ({
    id: 1, name: '오죽헌', category: 'ATTRACTION', regionId: 3, regionLabel: '강릉 죽헌동', imageUrl: null, imageSource: null,
    auto: false, meters: null, unconfirmed: [], ...over,
  });
  const card = (places: unknown[]) =>
    placesCard(
      { kind: 'ok', region: REGIONS[1], center: null, radiusM: null, categories: ['ATTRACTION'], places, stay: null } as never,
      [], { categories: [{ code: 'ATTRACTION', name: '관광지', sort_order: 1 }] } as unknown as Meta, null,
    ) as any;

  it('썸네일·이름·지역만 나가고, 위키미디어 사진이면 출처를 밝힌다', () => {
    const outputs = card([pick({ imageUrl: 'https://img/a.jpg', imageSource: 'https://ko.wikipedia.org/wiki/x' })]).template.outputs;
    expect(outputs[0].listCard.items[0]).toEqual({ title: '오죽헌', description: '강릉 죽헌동', imageUrl: 'https://img/a.jpg' });
    expect(outputs[1].simpleText.text).toContain('사진 출처: 위키백과·위키미디어 커먼즈');
  });

  it('사진이 없으면 사진 없이 나간다', () => {
    const outputs = card([pick({})]).template.outputs;
    expect(outputs[0].listCard.items[0]).toEqual({ title: '오죽헌', description: '강릉 죽헌동' });
    expect(JSON.stringify(outputs)).not.toContain('사진 출처');
  });
});

describe('사진 찾기', () => {
  const row = (id: number, name: string, over = {}) => ({ id, name, name_en: null, name_local: null, region_id: 3, ...over });
  const build = (rows: unknown[]) => {
    const places = { blankImages: jest.fn().mockResolvedValue(rows), setBlankImage: jest.fn().mockResolvedValue(true) };
    const service = new V2PlaceImageService(
      { attractionImages: true, attractionImageTimeoutMs: 10 } as never, places as never, { get: async () => ({ regions: REGIONS }) } as never,
    );
    jest.spyOn(service as any, 'pace').mockResolvedValue(undefined);
    return { service, places };
  };
  const found = (title: string) => ({ url: 'https://img/a.jpg', lang: 'ko' as const, title, pageUrl: 'https://ko.wikipedia.org/wiki/a' });
  let find: jest.SpyInstance;
  beforeEach(() => { find = jest.spyOn(wiki, 'findAttractionImage'); });
  afterEach(() => jest.restoreAllMocks());

  it('영문명과 지역의 영문 별칭으로 찾고, 출처를 같이 저장한다', async () => {
    find.mockResolvedValueOnce(found('오죽헌')).mockResolvedValueOnce(null);
    const { service, places } = build([row(1, '오죽헌', { name_en: 'Ojukheon' }), row(2, '없는곳')]);
    expect(await service.fill({ limit: 20 })).toEqual({ filled: 1, missing: [{ id: 2, name: '없는곳' }], nextAfterId: null });
    expect(find.mock.calls[0].slice(0, 4)).toEqual(['오죽헌', 'Ojukheon', '강릉', 'gangneung']);
    expect(places.setBlankImage).toHaveBeenCalledWith(1, 'https://img/a.jpg', 'https://ko.wikipedia.org/wiki/a');
  });

  it('⚠️ 지역 문서의 사진은 버린다 — "강원 오죽헌" 이 강원 문서를 품는다', async () => {
    find.mockResolvedValue(found('강원'));
    const { service, places } = build([row(1, '강원 오죽헌')]);
    expect((await service.fill({ limit: 20 })).filled).toBe(0);
    expect(places.setBlankImage).not.toHaveBeenCalled();
  });

  it('꽉 찬 묶음이면 이어 할 자리를 준다 — 못 찾은 곳에서 맴돌지 않는다', async () => {
    find.mockResolvedValue(null);
    const { service } = build([row(5, 'a'), row(9, 'b')]);
    expect((await service.fill({ limit: 2 })).nextAfterId).toBe(9);
  });

  it('현지 문자는 영문 검색어로 쓰지 않는다', () => {
    expect(latin('大阪城')).toBeNull();
    expect(latin('오죽헌')).toBeNull();
    expect(latin('Musée d’Orsay')).toBe('Musée d’Orsay');
  });
});

it('썸네일은 https 만 받는다', () => {
  expect(parseBody(PLACE_COLUMNS, { imageUrl: 'https://a.b/c.jpg' }, 'update')).toEqual({ image_url: 'https://a.b/c.jpg' });
  expect(() => parseBody(PLACE_COLUMNS, { imageUrl: 'http://a.b/c.jpg' }, 'update')).toThrow(BadRequestException);
});
