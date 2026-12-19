import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

import { AttractionAdminController } from '../src/modules/attraction/attraction-admin.controller';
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
    periodStats?: (from: string, to: string, cityId: number | null, slice: any) => Promise<any>;
    preview?: () => Promise<any[]>;
    resultMaxItems?: number;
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
  } as never;
  const places = {
    resolve: over.resolve ?? (async () => OSAKA),
    findById: async (id: number) => (id === OSAKA.id ? OSAKA : null),
    parentOf: async () => null,
  } as never;
  const config = { resultMaxItems: over.resultMaxItems ?? 20 } as never;
  const service = { preview: over.preview ?? (async () => []) } as never;
  const filled: { cityId: number; cityName: string; cityNameEn: string }[] = [];
  const images = {
    fillCity: async (cityId: number, cityName: string, cityNameEn: string) => {
      filled.push({ cityId, cityName, cityNameEn });
      return { filled: 3, missing: 1 };
    },
  } as never;

  return {
    controller: new AttractionAdminController(config, attractions, places, images, service),
    patches,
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
      filter: { cityId: 42, q: '성', source: 'ai' },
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
    expect(seen[0]).toEqual({ cityId: undefined, q: undefined, source: undefined });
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
      periodStats: async (from, to, cityId, slice) => {
        seen.push({ from, to, cityId, slice });
        return {
          total: 1,
          rows: [
            {
              id: 1,
              name: '오사카성',
              area: null,
              city_id: 42,
              city_name: '오사카',
              impressions: 8,
              clicks: 3,
              last_clicked_at: null,
            },
          ],
        };
      },
    });

    const res = await controller.stats('2026-12-01', '2026-12-07', '42');

    expect(seen[0]).toMatchObject({ from: '2026-12-01', to: '2026-12-07', cityId: 42 });
    expect(res).toMatchObject({ from: '2026-12-01', to: '2026-12-07', city: '오사카' });
    expect(res.items[0]).toMatchObject({ cityId: 42, city: '오사카', impressions: 8, clicks: 3, ctr: 37.5 });
  });

  it('도시를 안 주면 전체 (cityId null)', async () => {
    const seen: any[] = [];
    const { controller } = build({
      periodStats: async (_f, _t, cityId) => {
        seen.push(cityId);
        return { total: 0, rows: [] };
      },
    });
    const res = await controller.stats('2026-12-01', '2026-12-07');
    expect(seen).toEqual([null]);
    expect(res.city).toBeNull();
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
