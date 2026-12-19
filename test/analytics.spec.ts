import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';

import { AdminTokenGuard } from '../src/common/guards/admin-token.guard';
import { AnalyticsController, rangeOf } from '../src/modules/admin/analytics.controller';
import { escapeLike } from '../src/modules/database/repositories/analytics.repository';

/**
 * 관리 화면 통계 — DB 없이 볼 수 있는 것들. SQL 자체는 mysql-analytics.spec.ts 가 본다.
 */
describe('관리 통계 · 기간', () => {
  // 서울 2026-12-19 22:30 = UTC 13:30
  const now = new Date('2026-12-19T13:30:00Z');

  it('안 주면 서울 날짜로 오늘까지 7일이다', () => {
    const r = rangeOf(undefined, undefined, now);
    expect(r.label).toEqual({ from: '2026-12-13', to: '2026-12-19' });
    expect(r.days).toHaveLength(7);
    expect(r.utc.from.toISOString()).toBe('2026-12-12T15:00:00.000Z');
    expect(r.utc.to.toISOString()).toBe('2026-12-19T15:00:00.000Z');
  });

  it('서울 자정을 넘긴 시각은 다음 날이다 (UTC 기준 날짜로 자르지 않는다)', () => {
    const r = rangeOf(undefined, undefined, new Date('2026-12-19T15:30:00Z'));
    expect(r.label.to).toBe('2026-12-20');
  });

  it('to 는 그날 밤까지 포함한다', () => {
    const r = rangeOf('2026-12-01', '2026-12-01', now);
    expect(r.days).toEqual(['2026-12-01']);
    expect(r.utc.to.getTime() - r.utc.from.getTime()).toBe(24 * 3600 * 1000);
  });

  it('잘못된 날짜·뒤집힌 기간·너무 긴 기간은 400', () => {
    expect(() => rangeOf('2026-02-30', undefined, now)).toThrow(BadRequestException);
    expect(() => rangeOf('20261201', undefined, now)).toThrow(BadRequestException);
    expect(() => rangeOf('2026-12-10', '2026-12-01', now)).toThrow(BadRequestException);
    expect(() => rangeOf('2024-01-01', '2026-12-01', now)).toThrow(BadRequestException);
  });

  it('LIKE 특수문자는 글자 그대로 찾는다', () => {
    expect(escapeLike('100%_a\\b')).toBe('100\\%\\_a\\\\b');
  });
});

describe('관리 통계 · 문', () => {
  const ctx = (token?: string) =>
    ({
      switchToHttp: () => ({
        getRequest: () => ({ header: (name: string) => (name === 'x-debug-token' ? token : undefined) }),
      }),
    }) as never;
  const guard = (debugToken: string) => new AdminTokenGuard({ debugToken } as never);

  it('서버에 토큰이 없으면 404 — 열려 있는 것보다 없는 게 낫다', () => {
    expect(() => guard('').canActivate(ctx('anything'))).toThrow(NotFoundException);
  });

  it('토큰이 틀리거나 없으면 401, 맞으면 통과', () => {
    expect(() => guard('secret').canActivate(ctx())).toThrow(UnauthorizedException);
    expect(() => guard('secret').canActivate(ctx('secreT'))).toThrow(UnauthorizedException);
    expect(guard('secret').canActivate(ctx('secret'))).toBe(true);
  });
});

describe('관리 통계 · 입력과 실패', () => {
  const nulls = new Proxy({}, { get: () => async () => null }) as never;

  it('DB 를 못 쓰면 0 이 아니라 503 이다 — "아무도 안 썼다" 로 읽히면 안 된다', async () => {
    const c = new AnalyticsController(nulls);
    await expect(c.overview()).rejects.toThrow(ServiceUnavailableException);
    await expect(c.messages()).rejects.toThrow(ServiceUnavailableException);
  });

  it('없는 발화는 404', async () => {
    const c = new AnalyticsController({ message: async () => undefined } as never);
    await expect(c.message('nope')).rejects.toThrow(NotFoundException);
  });

  it('모르는 outcome·domain 은 400 (빈 결과로 조용히 넘기지 않는다)', async () => {
    const c = new AnalyticsController(nulls);
    await expect(c.messages(undefined, undefined, 'typo')).rejects.toThrow(BadRequestException);
    await expect(c.messages(undefined, undefined, undefined, 'train')).rejects.toThrow(BadRequestException);
  });

  it('일별은 빈 날을 0 으로 채운다', async () => {
    const c = new AnalyticsController({
      daily: async () => ({
        messages: [{ day: '2026-12-02', messages: 3, users: 2, not_understood: 1 }],
        exposure: [{ day: '2026-12-02', recommendations: 1, impressions: 4, clicks: 1 }],
        newUsers: [],
      }),
    } as never);
    const res = await c.daily('2026-12-01', '2026-12-03');
    expect(res.days.map((d) => [d.day, d.messages, d.ctr])).toEqual([
      ['2026-12-01', 0, 0],
      ['2026-12-02', 3, 25],
      ['2026-12-03', 0, 0],
    ]);
  });
});
