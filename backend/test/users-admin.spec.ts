import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';

import { UsersAdminController } from '../src/modules/admin/users-admin.controller';

/**
 * 관리 화면 "사용자 관리". **읽기만 하고, 사람은 우리 DB 의 id 로만 가리킨다.**
 */
function row(over: Record<string, unknown> = {}) {
  return {
    id: 'u-1',
    first_seen_at: '2026-12-01T00:00:00.000Z',
    last_seen_at: '2026-12-19T03:00:00.000Z',
    message_count: 21,
    ...over,
  };
}

function build(over: { list?: (f: any, s: any) => Promise<any>; find?: (id: string) => Promise<any> } = {}) {
  const users = {
    adminList: over.list ?? (async () => ({ total: 1, rows: [row()] })),
    adminFind:
      over.find ??
      (async (id: string) =>
        id === 'u-1'
          ? {
              user: row(),
              domains: [
                { domain: 'hotel', n: 12 },
                { domain: 'none', n: 9 },
              ],
              recommendations: 12,
              clicks: 5,
            }
          : undefined),
  } as never;
  return new UsersAdminController(users);
}

describe('사용자 관리 — 목록', () => {
  it('사용자 id · 메시지 수 · 처음 대화 · 마지막 대화만', async () => {
    const res = await build().list();
    expect(res.items).toEqual([
      {
        id: 'u-1',
        messageCount: 21,
        firstSeenAt: '2026-12-01T00:00:00.000Z',
        lastSeenAt: '2026-12-19T03:00:00.000Z',
      },
    ]);
    expect(res.pagination).toEqual({ page: 1, pageSize: 20, total: 1, totalPages: 1, hasNext: false });
  });

  it('검색어·정렬을 넘긴다. 정렬 기본은 lastSeen', async () => {
    const seen: any[] = [];
    const controller = build({
      list: async (filter, slice) => {
        seen.push({ filter, slice });
        return { total: 0, rows: [] };
      },
    });
    await controller.list(' 3f2a9c1e ', undefined, '2', '50');
    await controller.list(undefined, 'messages');
    expect(seen).toEqual([
      { filter: { q: '3f2a9c1e', sort: 'lastSeen' }, slice: { page: 2, pageSize: 50, limit: 50, offset: 50 } },
      { filter: { q: undefined, sort: 'messages' }, slice: { page: 1, pageSize: 20, limit: 20, offset: 0 } },
    ]);
  });

  it('모르는 정렬은 400, DB 실패는 503', async () => {
    await expect(build().list(undefined, 'name')).rejects.toBeInstanceOf(BadRequestException);
    await expect(build({ list: async () => null }).list()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});

describe('사용자 관리 — 한 명', () => {
  it('목록 칸에 종류별 메시지 수·카드·클릭을 붙인다', async () => {
    const res = await build().detail('u-1');
    expect(res).toEqual({
      id: 'u-1',
      messageCount: 21,
      firstSeenAt: '2026-12-01T00:00:00.000Z',
      lastSeenAt: '2026-12-19T03:00:00.000Z',
      domains: { hotel: 12, none: 9 },
      recommendations: 12,
      clicks: 5,
    });
  });

  it('없으면 404, DB 실패는 503', async () => {
    await expect(build().detail('nope')).rejects.toBeInstanceOf(NotFoundException);
    await expect(build({ find: async () => null }).detail('u-1')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
