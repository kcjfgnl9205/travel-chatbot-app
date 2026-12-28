import { ExecutionContext, NotFoundException, UnauthorizedException } from '@nestjs/common';

import { IngestTokenGuard } from '../src/common/guards/ingest-token.guard';
import { AppConfig } from '../src/config/app.config';
import { Meta } from '../src/modules/v2/recommend/meta.service';
import { checkDatedPrices, checkPrices, checkRuns } from '../src/modules/v2/ingest/flight-ingest.validate';

const META: Meta = {
  categories: [],
  tags: [],
  facilities: [],
  regions: [],
  flightCities: [
    { code: 'SEL', name: '서울', country_code: 'KR', aliases: null, region_id: null, provider_codes: null },
    { code: 'OSA', name: '오사카', country_code: 'JP', aliases: null, region_id: null, provider_codes: null },
  ],
  airports: [
    { code: 'ICN', city_code: 'SEL', name: '인천', aliases: null },
    { code: 'GMP', city_code: 'SEL', name: '김포', aliases: null },
    { code: 'KIX', city_code: 'OSA', name: '간사이', aliases: null },
  ],
};

/** 검사 기준이 되는 "이번 달". 고정해야 지난 달·먼 달 판정이 흔들리지 않는다. */
const THIS_MONTH = '2027-01';

const price = (over: Record<string, unknown> = {}) => ({
  originCity: 'SEL',
  destCity: 'OSA',
  departMonth: '2027-02',
  nights: 3,
  pricePerAdult: 318400,
  currency: 'KRW',
  ...over,
});

const check = (items: unknown[]) => checkPrices(items, META, THIS_MONTH);

describe('v2 항공 수집 — 받은 값 검사', () => {
  it('제대로 된 건은 통과하고 코드는 대문자로 맞춘다', () => {
    const { prices, errors } = check([price({ originCity: 'sel' })]);
    expect(errors).toEqual([]);
    expect(prices[0]).toEqual({
      originCity: 'SEL',
      destCity: 'OSA',
      departMonth: '2027-02',
      nights: 3,
      pricePerAdult: 318400,
      currency: 'KRW',
    });
  });

  /** 박수는 키가 아니다 — 안 보내면 비우고, 보내면 참고로 적는다. 3박 말고도 받는다. */
  it('박수는 안 보내도 되고 몇 박이든 받는다', () => {
    const { prices, errors } = check([
      price({ nights: undefined }),
      price({ departMonth: '2027-03', nights: 0 }),
      price({ departMonth: '2027-04', nights: 5 }),
    ]);
    expect(errors).toEqual([]);
    expect(prices.map((p) => p.nights)).toEqual([null, 0, 5]);
  });

  /**
   * ⚠️ 같은 노선·같은 달은 한 칸이다. 3박·5박을 한 번에 보내면 싼 쪽 하나만 남겨야 한다 —
   *    그대로 넣으면 마지막 건이 덮어써 최저가가 아니게 된다.
   */
  it('같은 노선·같은 달이 여러 건이면 가장 싼 것 하나만 남긴다', () => {
    const { prices, errors } = check([
      price({ nights: 3, pricePerAdult: 318400 }),
      price({ nights: 5, pricePerAdult: 289000 }),
      price({ nights: 2, pricePerAdult: 301000 }),
      price({ departMonth: '2027-03', nights: 3, pricePerAdult: 350000 }),
    ]);
    expect(errors).toEqual([]);
    expect(prices).toEqual([
      expect.objectContaining({ departMonth: '2027-02', nights: 5, pricePerAdult: 289000 }),
      expect.objectContaining({ departMonth: '2027-03', nights: 3, pricePerAdult: 350000 }),
    ]);
  });

  /**
   * ⚠️ 한 건이 틀려도 나머지는 저장한다. 노선 수십 개를 한 번에 보내므로, 공항 코드 하나
   *    때문에 그날 전체를 버리면 고쳐 보낼 때까지 모든 노선에 가격이 없다.
   */
  it('틀린 건만 빼고 나머지는 남긴다 — 자리와 이유를 함께 준다', () => {
    const { prices, errors } = check([price(), price({ destCity: 'TYO' }), price({ pricePerAdult: 0 })]);
    expect(prices).toHaveLength(1);
    expect(errors).toEqual([
      { index: 1, reason: 'unknown-city: TYO 는 등록된 도시가 아니다' },
      { index: 2, reason: 'bad-price: 0 이하이거나 숫자가 아니다' },
    ]);
  });

  it('등록 안 된 도시·통화·달 모양을 거른다', () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ destCity: 'TYO' }, 'unknown-city'],
      [{ destCity: 'SEL' }, 'bad-route'],
      [{ currency: 'JPY' }, 'bad-currency'],
      [{ departMonth: '2027-2' }, 'bad-departMonth'],
      [{ departMonth: '2027-13' }, 'bad-departMonth'],
      [{ departMonth: '2027/02' }, 'bad-departMonth'],
      [{ nights: 2.5 }, 'bad-nights'],
      [{ nights: -1 }, 'bad-nights'],
      [{ nights: '3' }, 'bad-nights'],
      [{ pricePerAdult: '318400' }, 'bad-price'],
    ];
    for (const [over, want] of cases) {
      const { errors } = check([price(over)]);
      expect({ over, reason: errors[0]?.reason.split(':')[0] }).toMatchObject({ reason: want });
    }
  });

  /**
   * ⚠️ 지난 달은 살 수 없는 값이다. 표에 들어가면 "가장 가까운 달" 을 고를 때 영영
   *    앞자리를 차지한다.
   */
  it('지난 달과 너무 먼 달은 받지 않는다 — 이번 달은 받는다', () => {
    expect(check([price({ departMonth: '2026-12' })]).errors[0].reason).toContain('지난 달');
    expect(check([price({ departMonth: THIS_MONTH })]).errors).toEqual([]);
    expect(check([price({ departMonth: '2030-01' })]).errors[0].reason).toContain('먼 달');
  });

  it('노선 보고는 등록된 도시와 아는 상태만 받는다', () => {
    const cities = new Set(['SEL', 'OSA']);
    const runs = checkRuns(
      [
        { originCity: 'sel', destCity: 'osa', status: 'SUCCESS' },
        { originCity: 'SEL', destCity: 'TYO', status: 'SUCCESS' },
        { originCity: 'SEL', destCity: 'OSA', status: 'DONE' },
      ],
      cities,
    );
    expect(runs).toEqual([{ originCity: 'SEL', destCity: 'OSA', status: 'SUCCESS' }]);
  });
});

describe('v2 항공 수집 — 날짜별 가격 검사', () => {
  const TODAY = '2027-01-10';
  const dated = (over: Record<string, unknown> = {}) => ({
    originCity: 'SEL',
    destCity: 'OSA',
    departDate: '2027-02-12',
    returnDate: '2027-02-15',
    pricePerAdult: 289000,
    currency: 'KRW',
    ...over,
  });
  const check = (items: unknown[]) => checkDatedPrices(items, META, TODAY);

  it('제대로 된 건은 통과한다 — 공항은 안 보내면 비우고, 보내면 대문자로 적는다', () => {
    const { prices, errors } = check([dated(), dated({ departDate: '2027-03-01', returnDate: '2027-03-05', originAirport: 'icn' })]);
    expect(errors).toEqual([]);
    expect(prices).toEqual([
      {
        originCity: 'SEL', destCity: 'OSA', originAirport: null, destAirport: null,
        departDate: '2027-02-12', returnDate: '2027-02-15', pricePerAdult: 289000, currency: 'KRW',
      },
      expect.objectContaining({ originAirport: 'ICN', departDate: '2027-03-01' }),
    ]);
  });

  it('같은 일정이 여러 건이면 가장 싼 것 하나만 남긴다 — 오는 날이 다르면 다른 일정이다', () => {
    const { prices } = check([
      dated({ pricePerAdult: 300000 }),
      dated({ pricePerAdult: 289000 }),
      dated({ returnDate: '2027-02-16', pricePerAdult: 250000 }),
    ]);
    expect(prices.map((p) => [p.returnDate, p.pricePerAdult])).toEqual([
      ['2027-02-15', 289000],
      ['2027-02-16', 250000],
    ]);
  });

  it('날짜·왕복·공항 규칙을 어기면 그 건만 거른다', () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ returnDate: undefined }, 'bad-returnDate: 왕복만'],
      [{ departDate: '2027-02-30' }, 'bad-departDate: 있는 날짜'],
      [{ departDate: '2027/02/12' }, 'bad-departDate: 있는 날짜'],
      [{ departDate: '2027-01-09' }, 'bad-departDate: 2027-01-09 은 지난 날'],
      [{ departDate: '2029-02-01', returnDate: '2029-02-03' }, 'bad-departDate: 24 개월'],
      [{ returnDate: '2027-02-11' }, 'bad-returnDate: 가는 날보다'],
      [{ returnDate: '2027-04-30' }, 'bad-returnDate: 60 박'],
      [{ originAirport: 'KIX' }, 'bad-originAirport: KIX 는 SEL 의 공항이 아니다'],
      [{ destAirport: 'XX' }, 'bad-destAirport: IATA'],
      [{ destCity: 'TYO' }, 'unknown-city'],
      [{ currency: 'JPY' }, 'bad-currency'],
      [{ pricePerAdult: -1 }, 'bad-price'],
    ];
    for (const [over, want] of cases) {
      const { prices, errors } = check([dated(over)]);
      expect({ over, prices, reason: errors[0]?.reason.startsWith(want) ? want : errors[0]?.reason }).toEqual({
        over, prices: [], reason: want,
      });
    }
  });

  it('오늘 출발·당일치기는 받는다', () => {
    expect(check([dated({ departDate: TODAY, returnDate: TODAY })]).errors).toEqual([]);
  });
});

describe('v2 항공 수집 — 문', () => {
  const ctx = (token?: string): ExecutionContext =>
    ({ switchToHttp: () => ({ getRequest: () => ({ header: () => token }) }) }) as never;
  const guard = (flightIngestToken: string) =>
    new IngestTokenGuard({ flightIngestToken } as AppConfig);

  /** ⚠️ 401 이 아니라 404 다. 401 은 "토큰만 알면 열린다" 를 알려준다. */
  it('토큰을 안 정했으면 404 — 열려 있다는 사실조차 알리지 않는다', () => {
    expect(() => guard('').canActivate(ctx('아무거나'))).toThrow(NotFoundException);
  });

  it('맞으면 통과, 틀리거나 없으면 401', () => {
    expect(guard('s3cret').canActivate(ctx('s3cret'))).toBe(true);
    expect(() => guard('s3cret').canActivate(ctx('틀림'))).toThrow(UnauthorizedException);
    expect(() => guard('s3cret').canActivate(ctx(undefined))).toThrow(UnauthorizedException);
    // 길이가 달라도 터지지 않고 401 이어야 한다 (timingSafeEqual 은 길이가 다르면 던진다).
    expect(() => guard('s3cret').canActivate(ctx('짧'))).toThrow(UnauthorizedException);
    expect(() => guard('s3cret').canActivate(ctx('아주아주긴토큰값'))).toThrow(UnauthorizedException);
  });
});
