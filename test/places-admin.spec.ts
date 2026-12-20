import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

import { PlacesAdminController } from '../src/modules/admin/places-admin.controller';
import { parseCountry } from '../src/modules/places/country-names';

/**
 * 관리 화면 "도시 관리". **나라만 고친다** — 지울 수도, 이름을 바꿀 수도 없다.
 */
function row(over: Record<string, unknown> = {}) {
  return {
    id: 3,
    canonical_name: '오사카',
    slug: 'osaka',
    kind: 'city',
    country_code: 'JP',
    iata: 'KIX',
    parent_id: null,
    parent_name: null,
    attractions: 12,
    created_at: '2026-12-01T00:00:00.000Z',
    ...over,
  };
}

function build(over: { list?: (f: any, s: any) => Promise<any>; find?: (id: number) => Promise<any> } = {}) {
  const set: { id: number; code: string | null }[] = [];
  let cleared = 0;
  let current: any = row();
  const places = {
    adminList: over.list ?? (async () => ({ total: 1, rows: [row()] })),
    adminFind: over.find ?? (async (id: number) => (id === 3 ? current : undefined)),
    setCountry: async (id: number, code: string | null) => {
      set.push({ id, code });
      current = { ...current, country_code: code };
      return 1;
    },
  } as never;
  const resolver = { clearMemory: () => (cleared += 1) } as never;
  return { controller: new PlacesAdminController(places, resolver), set, cleared: () => cleared };
}

describe('도시 관리 — 목록', () => {
  it('나라 이름·사전 여부·관광지 수를 붙인다', async () => {
    const { controller } = build({
      list: async () => ({
        total: 2,
        rows: [row(), row({ id: 9, canonical_name: '주바', slug: 'juba', country_code: 'SS', iata: null, attractions: 5 })],
      }),
    });
    const res = await controller.list();
    expect(res.items.map((i) => [i.name, i.country, i.inDictionary, i.attractions])).toEqual([
      ['오사카', '일본', true, 12],
      ['주바', '남수단', false, 5],
    ]);
    expect(res.pagination.total).toBe(2);
  });

  it('검수 필터 — 사전 밖·나라 미상·종류를 저장소에 넘긴다', async () => {
    const seen: any[] = [];
    const { controller } = build({
      list: async (filter) => {
        seen.push(filter);
        return { total: 0, rows: [] };
      },
    });
    await controller.list(' 오사 ', 'none', 'city', 'false');
    expect(seen[0]).toMatchObject({ q: '오사', countryCode: null, kind: 'city' });
    expect(seen[0].dictionary.inside).toBe(false);
    expect(seen[0].dictionary.slugs).toContain('osaka');

    await controller.list();
    expect(seen[1]).toEqual({ q: undefined, countryCode: undefined, kind: undefined, dictionary: undefined });
  });

  it('모르는 필터 값은 400, DB 가 꺼져 있으면 503', async () => {
    const { controller } = build();
    await expect(controller.list(undefined, undefined, 'planet')).rejects.toThrow(BadRequestException);
    await expect(controller.list(undefined, undefined, undefined, 'yes')).rejects.toThrow(BadRequestException);
    const down = build({ list: async () => null }).controller;
    await expect(down.list()).rejects.toThrow(ServiceUnavailableException);
  });
});

describe('도시 관리 — 나라 고치기', () => {
  it('이름으로 넣어도 코드로 저장하고, 해석 메모리를 비운다', async () => {
    const { controller, set, cleared } = build();
    const res = await controller.update(3, { countryCode: '베트남' });
    expect(set).toEqual([{ id: 3, code: 'VN' }]);
    expect(res).toMatchObject({ countryCode: 'VN', country: '베트남' });
    // 비우지 않으면 재시작 전까지 옛 나라로 돈다.
    expect(cleared()).toBe(1);
  });

  it('null 이면 나라 미상으로 되돌린다', async () => {
    const { controller, set } = build();
    const res = await controller.update(3, { countryCode: null });
    expect(set).toEqual([{ id: 3, code: null }]);
    expect(res.country).toBe('나라 미상');
  });

  it('없는 나라·빠진 칸은 400, 없는 지역은 404, 나라 행은 400 — 고치기 전에 막는다', async () => {
    const { controller, set } = build();
    await expect(controller.update(3, { countryCode: 'XX' })).rejects.toThrow(BadRequestException);
    await expect(controller.update(3, {} as never)).rejects.toThrow(BadRequestException);
    await expect(controller.update(99, { countryCode: 'VN' })).rejects.toThrow(NotFoundException);

    const country = build({ find: async () => row({ kind: 'country', slug: 'japan' }) }).controller;
    await expect(country.update(3, { countryCode: 'VN' })).rejects.toThrow(BadRequestException);
    expect(set).toEqual([]);
  });
});

describe('나라 입력값 (고칠 때)', () => {
  it('코드·한국어·영문을 받고, 이름표 없는 코드는 막는다', () => {
    expect(['vn', '베트남', 'Vietnam', '북한', '남 수단'].map((v) => parseCountry(v))).toEqual([
      'VN',
      'VN',
      'VN',
      'KP',
      'SS',
    ]);
    expect([parseCountry(null), parseCountry(''), parseCountry('none')]).toEqual([null, null, null]);
    expect(() => parseCountry('XX')).toThrow(BadRequestException);
    expect(() => parseCountry('ZZ')).toThrow(BadRequestException);
    expect(() => parseCountry('어딘가')).toThrow(BadRequestException);
  });
});
