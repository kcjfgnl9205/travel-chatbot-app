import {
  BadGatewayException,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { AttractionAdminController } from '../src/modules/attraction/attraction-admin.controller';
import { countryFilter, countryName } from '../src/modules/places/country-names';
import { sniffImage } from '../src/common/storage/image-type';
import { Place } from '../src/modules/places/places.types';

/**
 * 관광지 관리 API.
 *
 * **0009 에서 목록의 출처가 사람이 됐다.** 구글이 주던 것을 이제 운영자가 넣으므로,
 * 여기서 막지 못한 잘못된 값은 그대로 카드에 나간다. 그래서 검사가 이 컨트롤러의
 * 절반이다.
 */

const OSAKA: Place = {
  id: 42,
  canonicalName: '오사카',
  slug: 'osaka',
  kind: 'city',
  countryCode: 'JP',
  iata: 'KIX',
  parentId: null,
};

function build(
  over: {
    create?: (input: any) => Promise<any>;
    update?: (id: number, patch: any) => Promise<any>;
    remove?: (id: number) => Promise<any[] | null>;
    list?: () => Promise<any[] | null>;
    reorder?: (ids: number[]) => Promise<number>;
    resolve?: (raw: string) => Promise<Place | null>;
    listAll?: (filter: any, slice: any) => Promise<any>;
    findDetail?: (id: number) => Promise<any>;
    dailyOf?: (id: number, from: string, to: string) => Promise<any[] | null>;
    periodStats?: (from: string, to: string, filter: any, slice: any) => Promise<any>;
    countries?: () => Promise<any[] | null>;
    cities?: (filter: any, slice: any) => Promise<any>;
    preview?: () => Promise<any[]>;
    resultMaxItems?: number;
    storageEnabled?: boolean;
    put?: (key: string, body: Buffer, contentType: string) => Promise<string>;
  } = {},
) {
  const patches: { id: number; patch: Record<string, unknown> }[] = [];
  const attractions = {
    listByCity: over.list ?? (async () => []),
    create: over.create ?? (async (i: any) => ({ id: 1, ...toRow(i) })),
    update:
      over.update ??
      (async (id: number, patch: any) => {
        patches.push({ id, patch });
        return { id, name: '오사카성', area: '주오구', image_url: null, rank: 0 };
      }),
    remove: over.remove ?? (async () => [{ id: 1 }]),
    reorder: over.reorder ?? (async (ids: number[]) => ids.length),
    listAll: over.listAll ?? (async () => ({ total: 0, rows: [] })),
    findDetail: over.findDetail ?? (async (id: number) => detailRow({ id })),
    dailyOf: over.dailyOf ?? (async () => []),
    periodStats: over.periodStats ?? (async () => ({ total: 0, rows: [] })),
    countries: over.countries ?? (async () => []),
    cities: over.cities ?? (async () => ({ total: 0, rows: [] })),
  } as never;
  const places = {
    resolve: over.resolve ?? (async () => OSAKA),
    findById: async (id: number) => (id === OSAKA.id ? OSAKA : null),
    parentOf: async () => null,
  } as never;
  const config = { resultMaxItems: over.resultMaxItems ?? 20 } as never;
  const service = { preview: over.preview ?? (async () => []) } as never;
  const uploads: { key: string; body: Buffer; contentType: string }[] = [];
  const storage = {
    enabled: over.storageEnabled ?? true,
    put:
      over.put ??
      (async (key: string, body: Buffer, contentType: string) => {
        uploads.push({ key, body, contentType });
        return `https://img.test/${key}`;
      }),
  } as never;
  const filled: { cityId: number; cityName: string; cityNameEn: string }[] = [];
  const images = {
    fillCity: async (cityId: number, cityName: string, cityNameEn: string) => {
      filled.push({ cityId, cityName, cityNameEn });
      return { filled: 3, missing: 1 };
    },
  } as never;

  return {
    controller: new AttractionAdminController(config, attractions, places, images, service, storage),
    patches,
    uploads,
    filled,
  };
}

function toRow(i: any) {
  return {
    city_id: i.cityId,
    name: i.name,
    name_en: i.nameEn,
    area: i.area,
    image_url: i.imageUrl,
    image_source: null,
    rank: i.rank,
    source: 'manual',
    impression_count: 0,
    click_count: 0,
    last_clicked_at: null,
    created_at: '2026-12-19T00:00:00.000Z',
    updated_at: '2026-12-19T00:00:00.000Z',
  };
}

/** findDetail·listAll 이 주는 한 줄 (도시 이름이 붙어 있다). */
function detailRow(over: Record<string, unknown> = {}) {
  return {
    ...toRow({ cityId: 42, name: '오사카성', nameEn: 'Osaka Castle', area: '주오구', imageUrl: null, rank: 0 }),
    id: 1,
    city_name: '오사카',
    country_code: 'JP',
    ...over,
  };
}

// 인증(토큰 404/401)은 가드가 맡는다 — 관리 API 전부를 HTTP 로 한 번에 본다
// ([admin-spec.spec.ts](./admin-spec.spec.ts)).

describe('등록', () => {
  it('도시를 해석해서 city_id 로 넣는다', async () => {
    const created: any[] = [];
    const { controller } = build({
      create: async (i) => {
        created.push(i);
        return { id: 1, ...toRow(i) };
      },
    });

    const res = await controller.create(
      { city: '오사카', name: '오사카성', area: '주오구', imageUrl: 'https://cdn/a.jpg' },
    );

    expect(created[0]).toEqual({
      cityId: 42,
      name: '오사카성',
      // 카드에는 안 나간다 — 사진을 찾을 때만 쓰는 값이라 안 주면 null 이다.
      nameEn: null,
      area: '주오구',
      imageUrl: 'https://cdn/a.jpg',
      rank: 0,
    });
    // 목록 한 줄과 같은 모양이다 — 화면이 받은 값으로 그 줄을 그대로 바꿔 끼운다.
    expect(res).toEqual({
      id: 1,
      name: '오사카성',
      nameEn: null,
      area: '주오구',
      imageUrl: 'https://cdn/a.jpg',
      imageSource: null,
      rank: 0,
      // 관리 화면에서 넣은 것이므로 manual. 모델이 채운 행과 갈라 보여야 한다.
      source: 'manual',
      cityId: 42,
      city: '오사카',
      countryCode: 'JP',
      country: '일본',
      impressions: 0,
      clicks: 0,
      lastClickedAt: null,
      createdAt: '2026-12-19T00:00:00.000Z',
      updatedAt: '2026-12-19T00:00:00.000Z',
    });
  });

  it('이름이 비면 막는다 — 제목 없는 카드 줄은 쓸 수 없다', async () => {
    const { controller } = build();
    await expect(
      controller.create({ city: '오사카', name: '   ' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('도시를 못 알아보면 막는다', async () => {
    const { controller } = build({ resolve: async () => null });
    await expect(
      controller.create({ city: '없는곳', name: '오사카성' }),
    ).rejects.toThrow(BadRequestException);
  });

  /**
   * ⚠️ **카카오는 http 이미지를 조용히 안 그린다.** 통과시키면 운영자는 "왜 사진이
   *    안 나오지" 를 카드를 보고서야 알게 된다. 넣는 자리에서 막는 게 맞다.
   */
  it('http 사진을 막는다', async () => {
    const { controller } = build();
    await expect(
      controller.create({ city: '오사카', name: '오사카성', imageUrl: 'http://cdn/a.jpg' }),
    ).rejects.toThrow(/https/);
  });

  it('사진은 없어도 된다', async () => {
    const { controller } = build();
    const res: any = await controller.create({ city: '오사카', name: '오사카성' });
    expect(res.imageUrl).toBeNull();
  });

  /** DB 유니크 인덱스(city_id, name)가 막으면 저장소가 null 을 준다. */
  it('같은 이름이 이미 있으면 400', async () => {
    const { controller } = build({ create: async () => null });
    await expect(
      controller.create({ city: '오사카', name: '오사카성' }),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('수정', () => {
  /**
   * ⚠️ **undefined 와 null 을 갈라야 한다.** 한데 묶으면 이름만 고치려던 요청이
   *    사진을 지운다 — 관리 도구에서 가장 조용하고 나쁜 사고다.
   */
  it('안 준 칸은 안 건드린다', async () => {
    const { controller, patches } = build();

    await controller.update(7, { name: '새 이름' });

    expect(patches[0].patch).toEqual({ name: '새 이름' });
    expect(patches[0].patch).not.toHaveProperty('image_url');
    expect(patches[0].patch).not.toHaveProperty('area');
  });

  it('null 을 주면 비운다', async () => {
    const { controller, patches } = build();

    await controller.update(7, { area: null, imageUrl: null });

    expect(patches[0].patch).toEqual({ area: null, image_url: null });
  });

  /** 위키미디어 출처가 사람이 고른 새 사진에 남으면 저작자 표시가 틀린다. */
  it('사진을 바꾸면 출처를 비우고, 같은 주소면 출처를 지킨다', async () => {
    const wiki = { image_url: 'https://upload.wikimedia.org/a.jpg', image_source: 'https://ko.wikipedia.org/wiki/A' };
    const changed = build({ findDetail: async (id) => detailRow({ id, ...wiki }) });
    await changed.controller.update(7, { imageUrl: 'https://cdn.test/mine.jpg' });
    expect(changed.patches[0].patch).toEqual({ image_url: 'https://cdn.test/mine.jpg', image_source: null });

    const same = build({ findDetail: async (id) => detailRow({ id, ...wiki }) });
    await same.controller.update(7, { imageUrl: wiki.image_url, area: '주오구' });
    expect(same.patches[0].patch).toEqual({ image_url: wiki.image_url, area: '주오구' });

    const cleared = build({ findDetail: async (id) => detailRow({ id, ...wiki }) });
    await cleared.controller.update(7, { imageUrl: null });
    expect(cleared.patches[0].patch).toEqual({ image_url: null, image_source: null });
  });

  it('사진을 고치려는데 없는 id 면 404 — 고치기 전에 막는다', async () => {
    const { controller, patches } = build({ findDetail: async () => undefined });
    await expect(controller.update(99, { imageUrl: 'https://cdn.test/a.jpg' })).rejects.toThrow(NotFoundException);
    expect(patches).toEqual([]);
  });

  it('이름을 빈 값으로 못 바꾼다', async () => {
    const { controller } = build();
    await expect(controller.update(7, { name: '  ' })).rejects.toThrow(BadRequestException);
  });

  it('고칠 칸이 하나도 없으면 막는다', async () => {
    const { controller } = build();
    await expect(controller.update(7, {})).rejects.toThrow(BadRequestException);
  });

  it('없는 id 면 404', async () => {
    const { controller } = build({ update: async () => null });
    await expect(controller.update(99, { name: 'x' })).rejects.toThrow(NotFoundException);
  });

  it('고친 뒤 도시 이름까지 붙은 모양으로 다시 읽어 돌려준다', async () => {
    const { controller } = build({ findDetail: async (id) => detailRow({ id, name: '새 이름' }) });
    const res = await controller.update(7, { name: '새 이름' });
    expect(res).toMatchObject({ id: 7, name: '새 이름', city: '오사카', cityId: 42 });
  });

  it('rank 0 도 고쳐진다 — falsy 라고 빠지면 맨 앞으로 못 옮긴다', async () => {
    const { controller, patches } = build();

    await controller.update(7, { rank: 0 });

    expect(patches[0].patch).toEqual({ rank: 0 });
  });
});

describe('삭제', () => {
  it('지운 수를 돌려준다', async () => {
    const { controller } = build();
    expect(await controller.remove(7)).toEqual({ deleted: 1 });
  });

  it('없는 id 면 404', async () => {
    const { controller } = build({ remove: async () => [] });
    await expect(controller.remove(99)).rejects.toThrow(NotFoundException);
  });

  it('DB 가 꺼져 있으면 400 — 지웠다고 거짓말하지 않는다', async () => {
    const { controller } = build({ remove: async () => null });
    await expect(controller.remove(7)).rejects.toThrow(BadRequestException);
  });
});

describe('순서', () => {
  it('배열 위치가 곧 rank 다', async () => {
    let got: number[] = [];
    const { controller } = build({
      reorder: async (ids) => {
        got = ids;
        return ids.length;
      },
    });

    expect(await controller.reorder({ ids: [12, 9, 31] })).toEqual({ moved: 3 });
    expect(got).toEqual([12, 9, 31]);
  });

  it('빈 목록은 막는다', async () => {
    const { controller } = build();
    await expect(controller.reorder({ ids: [] })).rejects.toThrow(BadRequestException);
  });
});

describe('목록', () => {
  it('snake_case 를 밖으로 내보내지 않고 페이지를 붙인다', async () => {
    const { controller } = build({
      listAll: async () => ({ total: 41, rows: [detailRow({ source: 'ai', impression_count: 9, click_count: 2 })] }),
    });

    const res = await controller.list(undefined, undefined, undefined, undefined, '3', '20');

    expect(res.items[0]).toMatchObject({
      id: 1,
      name: '오사카성',
      nameEn: 'Osaka Castle',
      cityId: 42,
      city: '오사카',
      source: 'ai',
      impressions: 9,
      clicks: 2,
    });
    expect(JSON.stringify(res.items)).not.toMatch(/_/);
    expect(res.pagination).toEqual({ page: 3, pageSize: 20, total: 41, totalPages: 3, hasNext: false });
  });

  it('필터를 저장소에 넘긴다 — cityId 가 이름보다 먼저다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      listAll: async (filter, slice) => {
        seen.push({ filter, slice });
        return { total: 0, rows: [] };
      },
      resolve: async () => {
        throw new Error('cityId 가 있으면 이름을 풀지 않는다');
      },
    });

    await controller.list('42', '아무거나', ' 성 ', 'ai');

    expect(seen[0]).toEqual({
      filter: { countryCode: undefined, cityId: 42, q: '성', source: 'ai' },
      slice: { page: 1, pageSize: 20, limit: 20, offset: 0 },
    });
  });

  it('아무 필터도 없으면 전체다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      listAll: async (filter) => {
        seen.push(filter);
        return { total: 0, rows: [] };
      },
    });
    await controller.list();
    expect(seen[0]).toEqual({ countryCode: undefined, cityId: undefined, q: undefined, source: undefined });
  });

  /** 모르는 값을 그대로 넘기면 조용히 빈 목록이 된다. */
  it('모르는 source 는 400', async () => {
    const { controller } = build();
    await expect(controller.list(undefined, undefined, undefined, '이상한값')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('없는 cityId 는 404, 숫자가 아니면 400', async () => {
    const { controller } = build();
    await expect(controller.list('999')).rejects.toThrow(NotFoundException);
    await expect(controller.list('abc')).rejects.toThrow(BadRequestException);
  });

  it('DB 가 꺼져 있으면 503 — 빈 목록은 "아무것도 없다" 로 읽힌다', async () => {
    const { controller } = build({ listAll: async () => null });
    await expect(controller.list()).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('한 곳', () => {
  it('없으면 404, DB 가 꺼져 있으면 503', async () => {
    const missing = build({ findDetail: async () => undefined }).controller;
    await expect(missing.detail(9)).rejects.toThrow(NotFoundException);
    const down = build({ findDetail: async () => null }).controller;
    await expect(down.detail(9)).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('노출 순서', () => {
  /**
   * 카드에 나가는 것은 검색 경로가 정한다(service.preview). 화면은 그 결과에
   * **등록된 전부**를 맞춰 붙인다 — 안 나가는 것도 보여야 "왜 안 보이지" 를 안다.
   */
  it('카드 순서·카드 장·사진 여부를 붙인다', async () => {
    const rows = Array.from({ length: 7 }, (_, i) => ({
      id: i + 1,
      name: `곳${i + 1}`,
      area: null,
      image_url: i === 0 ? 'http://old/a.jpg' : `https://c/${i}.jpg`,
      rank: i,
      source: 'manual',
    }));
    const { controller } = build({
      list: async () => rows,
      // 최대 6곳만 나간다.
      preview: async () => rows.slice(0, 6).map((r) => ({ id: r.id, name: r.name })),
      resultMaxItems: 6,
    });

    const res = await controller.order('42');

    expect(res).toMatchObject({
      city: { id: 42, name: '오사카', slug: 'osaka' },
      cardLimit: 6,
      pageSize: 5,
      total: 7,
      shownCount: 6,
    });
    expect(res.items.map((i) => [i.id, i.position, i.cardPage, i.shown])).toEqual([
      [1, 1, 1, true],
      [2, 2, 1, true],
      [3, 3, 1, true],
      [4, 4, 1, true],
      [5, 5, 1, true],
      // 여섯째부터는 "더 보기" 를 눌러야 보이는 둘째 장이다.
      [6, 6, 2, true],
      // 최대 개수를 넘었다 — 등록은 돼 있지만 아무도 못 본다.
      [7, null, null, false],
    ]);
    // http 사진은 카카오가 안 그린다. 줄은 나가지만 사진 없이 나간다.
    expect(res.items[0].imageShown).toBe(false);
    expect(res.items[1].imageShown).toBe(true);
  });

  it('도시가 없으면 400, 모르는 이름이면 404', async () => {
    const { controller } = build({ resolve: async () => null });
    await expect(controller.order()).rejects.toThrow(BadRequestException);
    await expect(controller.order(undefined, '없는곳')).rejects.toThrow(NotFoundException);
  });

  it('DB 가 꺼져 있으면 503', async () => {
    const { controller } = build({ list: async () => null });
    await expect(controller.order('42')).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('많이 눌린 곳', () => {
  it('기간을 서울 날짜로 넘기고 ctr 을 계산해 준다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      periodStats: async (from, to, filter, slice) => {
        seen.push({ from, to, filter, slice });
        return {
          total: 1,
          rows: [
            {
              id: 1,
              name: '오사카성',
              area: null,
              city_id: 42,
              city_name: '오사카',
              country_code: 'JP',
              impressions: 8,
              clicks: 3,
              last_clicked_at: null,
            },
          ],
        };
      },
    });

    const res = await controller.stats('2026-12-01', '2026-12-07', '42');

    expect(seen[0]).toMatchObject({ from: '2026-12-01', to: '2026-12-07', filter: { cityId: 42 } });
    expect(res).toMatchObject({ from: '2026-12-01', to: '2026-12-07', city: '오사카' });
    expect(res.items[0]).toMatchObject({ cityId: 42, city: '오사카', impressions: 8, clicks: 3, ctr: 37.5 });
  });

  it('나라·도시를 안 주면 전체, 나라만 주면 그 나라', async () => {
    const seen: any[] = [];
    const { controller } = build({
      periodStats: async (_f, _t, filter) => {
        seen.push(filter);
        return { total: 0, rows: [] };
      },
    });
    const all = await controller.stats('2026-12-01', '2026-12-07');
    const japan = await controller.stats('2026-12-01', '2026-12-07', undefined, undefined, undefined, undefined, '일본');
    const unknown = await controller.stats('2026-12-01', '2026-12-07', undefined, undefined, undefined, undefined, 'none');
    expect(seen).toEqual([
      { cityId: undefined, countryCode: undefined },
      { cityId: undefined, countryCode: 'JP' },
      { cityId: undefined, countryCode: null },
    ]);
    expect([all.country, japan.country, unknown.country]).toEqual([null, 'JP', 'none']);
    expect(all.city).toBeNull();
  });

  it('날짜가 틀리면 400', async () => {
    const { controller } = build();
    await expect(controller.stats('2026-13-01')).rejects.toThrow(BadRequestException);
    await expect(controller.stats('2026-12-08', '2026-12-01')).rejects.toThrow(BadRequestException);
  });

  /** 그래프는 빈 날이 빠지면 선이 건너뛴다. 서버가 0 으로 채운다. */
  it('한 곳의 날짜별 값 — 빈 날은 0 으로 채운다', async () => {
    const { controller } = build({
      dailyOf: async () => [
        { day: '2026-12-02', impressions: 4, clicks: 1 },
        { day: '2026-12-04', impressions: 6, clicks: 3 },
      ],
    });

    const res = await controller.daily(1, '2026-12-01', '2026-12-04');

    expect(res.days).toEqual([
      { day: '2026-12-01', impressions: 0, clicks: 0, ctr: 0 },
      { day: '2026-12-02', impressions: 4, clicks: 1, ctr: 25 },
      { day: '2026-12-03', impressions: 0, clicks: 0, ctr: 0 },
      { day: '2026-12-04', impressions: 6, clicks: 3, ctr: 50 },
    ]);
    expect(res.totals).toEqual({ impressions: 10, clicks: 4, ctr: 40 });
    expect(res).toMatchObject({ id: 1, name: '오사카성', city: '오사카', from: '2026-12-01', to: '2026-12-04' });
  });

  it('없는 관광지의 날짜별 값은 404', async () => {
    const { controller } = build({ findDetail: async () => undefined });
    await expect(controller.daily(9)).rejects.toThrow(NotFoundException);
  });
});

describe('나라 → 도시', () => {
  it('?country= 는 코드·한국어·영문을 받고, none 은 나라 모름, 모르는 값은 400', () => {
    expect(countryFilter(undefined)).toBeUndefined();
    expect(countryFilter('  ')).toBeUndefined();
    expect(countryFilter('jp')).toBe('JP');
    expect(countryFilter('일본')).toBe('JP');
    expect(countryFilter('Japan')).toBe('JP');
    expect(countryFilter('NONE')).toBeNull();
    // 사전에 없어도 두 글자 코드면 그대로 쓴다 — 모델이 판정한 나라가 있다.
    expect(countryFilter('zz')).toBe('ZZ');
    expect(() => countryFilter('어딘가')).toThrow(BadRequestException);
  });

  /** 사전 밖 도시는 모델이 코드만 붙인다. 화면에 KP·SS 가 그대로 보이면 안 된다. */
  it('사전에 없는 나라도 한국어 이름으로 보이고, 그 이름으로 다시 찾힌다', () => {
    expect(['KP', 'PK', 'UA', 'SS'].map(countryName)).toEqual(['북한', '파키스탄', '우크라이나', '남수단']);
    // 사전 이름이 먼저, Intl 의 긴 이름은 짧게.
    expect([countryName('JP'), countryName('HK'), countryName('MO')]).toEqual(['일본', '홍콩', '마카오']);
    expect([countryName('XX'), countryName('ZZ'), countryName(null)]).toEqual(['XX', 'ZZ', '나라 미상']);
    expect([countryFilter('북한'), countryFilter('남수단'), countryFilter('홍콩')]).toEqual(['KP', 'SS', 'HK']);
  });

  it('나라 목록 — 이름을 붙이고, 나라 모름은 code null 한 줄', async () => {
    const { controller } = build({
      countries: async () => [
        { country_code: 'JP', cities: 5, total: 80, ai: 12 },
        { country_code: 'ZZ', cities: 1, total: 3, ai: 3 },
        { country_code: null, cities: 2, total: 4, ai: 0 },
      ],
    });
    expect((await controller.countries()).items).toEqual([
      { code: 'JP', name: '일본', cities: 5, total: 80, ai: 12 },
      { code: 'ZZ', name: 'ZZ', cities: 1, total: 3, ai: 3 },
      { code: null, name: '나라 미상', cities: 2, total: 4, ai: 0 },
    ]);
  });

  it('나라 목록도 DB 가 꺼져 있으면 503', async () => {
    const { controller } = build({ countries: async () => null });
    await expect(controller.countries()).rejects.toThrow(ServiceUnavailableException);
  });

  it('도시 목록을 나라로 좁힌다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      cities: async (filter) => {
        seen.push(filter);
        return { total: 0, rows: [] };
      },
    });
    await controller.cities('오사', undefined, undefined, 'JP');
    expect(seen).toEqual([{ q: '오사', countryCode: 'JP' }]);
  });

  it('관광지 목록도 나라로 좁힌다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      listAll: async (filter) => {
        seen.push(filter);
        return { total: 0, rows: [] };
      },
    });
    await controller.list(undefined, undefined, undefined, undefined, undefined, undefined, '베트남');
    expect(seen[0].countryCode).toBe('VN');
  });
});

describe('사진 업로드', () => {
  const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46]);
  const file = (buffer: Buffer, mimetype = 'image/jpeg') =>
    ({ buffer, size: buffer.length, mimetype, originalname: 'a.jpg' }) as never;

  it('R2 에 새 키로 올리고, 그 주소를 사진으로 저장하며 출처를 비운다', async () => {
    const { controller, uploads, patches } = build();

    const res = await controller.uploadImage(7, file(JPEG));

    expect(uploads).toHaveLength(1);
    expect(uploads[0].key).toMatch(/^attraction\/7\/[0-9a-f-]{36}\.jpg$/);
    expect(uploads[0].contentType).toBe('image/jpeg');
    expect(patches[0]).toEqual({ id: 7, patch: { image_url: `https://img.test/${uploads[0].key}`, image_source: null } });
    expect(res).toMatchObject({ id: 7, city: '오사카', countryCode: 'JP' });
  });

  it('같은 관광지라도 올릴 때마다 키가 다르다 — 캐시에 옛 사진이 남지 않게', async () => {
    const { controller, uploads } = build();
    await controller.uploadImage(7, file(JPEG));
    await controller.uploadImage(7, file(JPEG));
    expect(uploads[0].key).not.toBe(uploads[1].key);
  });

  /** 확장자만 바꾼 HTML 이 우리 이미지 도메인에서 열리면 안 된다. */
  it('내용이 그림이 아니면 400 — 브라우저가 붙인 Content-Type 은 믿지 않는다', async () => {
    const { controller, uploads } = build();
    await expect(
      controller.uploadImage(7, file(Buffer.from('<html><script>alert(1)</script>'), 'image/jpeg')),
    ).rejects.toThrow(BadRequestException);
    await expect(controller.uploadImage(7, undefined)).rejects.toThrow(BadRequestException);
    expect(uploads).toEqual([]);
  });

  it('없는 관광지면 올리기 전에 404 — 주인 없는 파일을 남기지 않는다', async () => {
    const { controller, uploads } = build({ findDetail: async () => undefined });
    await expect(controller.uploadImage(99, file(JPEG))).rejects.toThrow(NotFoundException);
    expect(uploads).toEqual([]);
  });

  it('R2 가 설정 안 됐으면 503, R2 가 거절하면 502 이고 사진은 그대로다', async () => {
    const off = build({ storageEnabled: false });
    await expect(off.controller.uploadImage(7, file(JPEG))).rejects.toThrow(ServiceUnavailableException);

    const failing = build({
      put: async () => {
        throw new Error('R2 PUT 403: SignatureDoesNotMatch');
      },
    });
    await expect(failing.controller.uploadImage(7, file(JPEG))).rejects.toThrow(BadGatewayException);
    expect(failing.patches).toEqual([]);
  });
});

describe('그림 판정', () => {
  it('JPEG·PNG·WebP 를 첫 바이트로 알아본다', () => {
    expect(sniffImage(Buffer.from([0xff, 0xd8, 0xff, 0xdb]))?.contentType).toBe('image/jpeg');
    expect(sniffImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))?.ext).toBe('png');
    expect(sniffImage(Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'latin1'))?.ext).toBe('webp');
    expect(sniffImage(Buffer.from('GIF89a'))).toBeNull();
    expect(sniffImage(Buffer.from([0xff, 0xd8]))).toBeNull();
  });
});
