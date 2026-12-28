import { IncomingDatedPrice, IncomingMonthPrice } from '../db/flights.repository';
import { addDays, addMonths } from '../recommend/dates';
import { Meta } from '../recommend/meta.service';

/** 한 건이 왜 거절됐는지. 보내는 쪽이 그 건만 고쳐 다시 보낼 수 있게 자리와 이유를 준다. */
export interface RejectedPrice {
  index: number;
  reason: string;
}

export interface Checked {
  prices: IncomingMonthPrice[];
  errors: RejectedPrice[];
}

export interface CheckedDated {
  prices: IncomingDatedPrice[];
  errors: RejectedPrice[];
}

/** 노선 수집 결과 보고. */
export interface RunReport {
  originCity: string;
  destCity: string;
  status: 'SUCCESS' | 'EMPTY' | 'FAILED';
}

const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const CODE = /^[A-Z]{3}$/;
/** 사람이 입력한 값이 아니라 기계가 보낸 값이다. 말이 안 되는 금액은 받지 않는다. */
const MAX_PRICE = 100_000_000;
/** 박수는 참고로만 받는다. 왕복 일정으로 말이 되는 범위만 받는다 (0 은 당일치기). */
const MAX_NIGHTS = 60;
/** 이보다 먼 달은 받지 않는다. 노선당 12 개월이라 그 너머는 보낼 일이 없다. */
const MAX_MONTHS_AHEAD = 24;

/**
 * 받은 가격을 한 건씩 검사한다. **틀린 건만 빼고 나머지는 저장한다.**
 *
 * 전부 되돌리지 않는 이유 — 수집 배치는 노선 수십 개를 한 번에 보낸다. 한 노선의 공항
 * 코드 하나가 틀렸다고 그날 전체를 버리면, 고쳐서 다시 보낼 때까지 모든 노선에 가격이 없다.
 *
 * ⚠️ **도시·공항은 우리 표에 있는 것만 받는다.** 없는 코드를 그냥 넣으면 외래키에서
 *    터지는데, 그러면 어느 건이 문제인지 보내는 쪽에 알려줄 수가 없다.
 *
 * ⚠️ **같은 노선·같은 달이 여러 건이면 가장 싼 것 하나만 남긴다.** 박수가 키에 없으므로
 *    3박·5박을 따로 보내도 한 칸이다. 그대로 넣으면 마지막 건이 덮어써 최저가가 아니게 된다.
 */
export function checkPrices(raw: unknown, meta: Meta, thisMonth: string): Checked {
  const prices: IncomingMonthPrice[] = [];
  const errors: RejectedPrice[] = [];
  if (!Array.isArray(raw)) return { prices, errors };

  const cities = new Set(meta.flightCities.map((c) => c.code));
  const maxMonth = addMonths(thisMonth, MAX_MONTHS_AHEAD);

  const slots = new Map<string, IncomingMonthPrice>();
  raw.forEach((item, index) => {
    const reason = reasonOf(item, cities, thisMonth, maxMonth);
    if (reason) return void errors.push({ index, reason });
    const p = normalize(item as Record<string, unknown>);
    const key = `${p.originCity}-${p.destCity}-${p.departMonth}-${p.currency}`;
    const prev = slots.get(key);
    if (!prev || p.pricePerAdult < prev.pricePerAdult) slots.set(key, p);
  });
  prices.push(...slots.values());
  return { prices, errors };
}

function reasonOf(item: unknown, cities: Set<string>, thisMonth: string, maxMonth: string): string | null {
  if (!item || typeof item !== 'object') return 'bad-item: 객체가 아니다';
  const r = item as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === 'string' ? (r[k]).toUpperCase() : '');

  for (const key of ['originCity', 'destCity'] as const) {
    const code = str(key);
    if (!CODE.test(code)) return `bad-${key}: IATA 3자가 아니다`;
    if (!cities.has(code)) return `unknown-city: ${code} 는 등록된 도시가 아니다`;
  }
  if (str('originCity') === str('destCity')) return 'bad-route: 출발과 도착이 같다';

  const month = typeof r.departMonth === 'string' ? r.departMonth : '';
  if (!MONTH.test(month)) return 'bad-departMonth: YYYY-MM 이 아니다';
  // ⚠️ **지난 달은 받지 않는다.** 살 수 없는 값이고, 표에 들어가면 "가장 가까운 달" 을
  //    고를 때 영영 앞자리를 차지한다.
  if (month < thisMonth) return `bad-departMonth: ${month} 은 지난 달이다`;
  if (month > maxMonth) return `bad-departMonth: ${maxMonth} 보다 먼 달은 받지 않는다`;

  // 박수는 안 보내도 된다. 보내면 그 최저가가 몇 박 일정이었는지 참고로 적는다.
  const nights = r.nights;
  if (nights != null && (!Number.isInteger(nights) || (nights as number) < 0 || (nights as number) > MAX_NIGHTS)) {
    return `bad-nights: 0~${MAX_NIGHTS} 사이 정수가 아니다`;
  }

  const price = r.pricePerAdult;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return 'bad-price: 0 이하이거나 숫자가 아니다';
  if (price > MAX_PRICE) return `bad-price: ${MAX_PRICE} 를 넘는다`;
  if (str('currency') !== 'KRW') return 'bad-currency: 지금은 KRW 만 쓴다';
  return null;
}

function normalize(r: Record<string, unknown>): IncomingMonthPrice {
  const up = (k: string) => (r[k] as string).toUpperCase();
  return {
    originCity: up('originCity'),
    destCity: up('destCity'),
    departMonth: r.departMonth as string,
    nights: (r.nights as number | null | undefined) ?? null,
    pricePerAdult: Math.round((r.pricePerAdult as number) * 100) / 100,
    currency: 'KRW',
  };
}

/** 노선 결과 보고. 모양이 틀린 건 조용히 버린다 — 가격을 받는 것이 본 일이다. */
export function checkRuns(raw: unknown, cities: Set<string>): RunReport[] {
  if (!Array.isArray(raw)) return [];
  const out: RunReport[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const origin = typeof r.originCity === 'string' ? r.originCity.toUpperCase() : '';
    const dest = typeof r.destCity === 'string' ? r.destCity.toUpperCase() : '';
    const status = r.status;
    if (!cities.has(origin) || !cities.has(dest)) continue;
    if (status !== 'SUCCESS' && status !== 'EMPTY' && status !== 'FAILED') continue;
    out.push({ originCity: origin, destCity: dest, status });
  }
  return out;
}

/**
 * 날짜별 가격을 한 건씩 검사한다. 월별과 같은 규칙에 날짜 규칙이 더해진다.
 *
 * - **왕복만 받는다.** `returnDate` 가 없으면 거절한다. 편도 가격은 아직 보여줄 자리가 없다.
 * - 가는 날은 오늘(한국)부터, 24 개월 안. 오는 날은 가는 날과 같거나 뒤, 60 박 안.
 * - 공항은 안 보내도 된다. 보내면 그 도시의 공항이어야 한다 — 참고로만 적는다.
 * - 같은 일정이 여러 건이면 가장 싼 것 하나만 남긴다.
 */
export function checkDatedPrices(raw: unknown, meta: Meta, today: string): CheckedDated {
  const prices: IncomingDatedPrice[] = [];
  const errors: RejectedPrice[] = [];
  if (!Array.isArray(raw)) return { prices, errors };

  const cities = new Set(meta.flightCities.map((c) => c.code));
  const airportCity = new Map(meta.airports.map((a) => [a.code, a.city_code]));
  const maxDate = `${addMonths(today.slice(0, 7), MAX_MONTHS_AHEAD)}-31`;

  const slots = new Map<string, IncomingDatedPrice>();
  raw.forEach((item, index) => {
    const reason = datedReasonOf(item, cities, airportCity, today, maxDate);
    if (reason) return void errors.push({ index, reason });
    const p = normalizeDated(item as Record<string, unknown>);
    const key = `${p.originCity}-${p.destCity}-${p.departDate}-${p.returnDate}-${p.currency}`;
    const prev = slots.get(key);
    if (!prev || p.pricePerAdult < prev.pricePerAdult) slots.set(key, p);
  });
  prices.push(...slots.values());
  return { prices, errors };
}

/** 실제로 있는 날인지. `2027-02-30` 은 Date 가 3 월로 넘겨 버리므로 되돌려 맞춰 본다. */
function realDate(v: unknown): string | null {
  if (typeof v !== 'string' || !DATE.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v ? v : null;
}

function datedReasonOf(
  item: unknown,
  cities: Set<string>,
  airportCity: Map<string, string>,
  today: string,
  maxDate: string,
): string | null {
  if (!item || typeof item !== 'object') return 'bad-item: 객체가 아니다';
  const r = item as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === 'string' ? (r[k]).toUpperCase() : '');

  for (const key of ['originCity', 'destCity'] as const) {
    const code = str(key);
    if (!CODE.test(code)) return `bad-${key}: IATA 3자가 아니다`;
    if (!cities.has(code)) return `unknown-city: ${code} 는 등록된 도시가 아니다`;
  }
  if (str('originCity') === str('destCity')) return 'bad-route: 출발과 도착이 같다';

  for (const [key, city] of [['originAirport', 'originCity'], ['destAirport', 'destCity']] as const) {
    if (r[key] == null) continue;
    const code = str(key);
    if (!CODE.test(code)) return `bad-${key}: IATA 3자가 아니다`;
    if (airportCity.get(code) !== str(city)) return `bad-${key}: ${code} 는 ${str(city)} 의 공항이 아니다`;
  }

  const depart = realDate(r.departDate);
  if (!depart) return 'bad-departDate: 있는 날짜(YYYY-MM-DD)가 아니다';
  if (r.returnDate == null) return 'bad-returnDate: 왕복만 받는다 — 오는 날이 없다';
  const back = realDate(r.returnDate);
  if (!back) return 'bad-returnDate: 있는 날짜(YYYY-MM-DD)가 아니다';
  // ⚠️ 지난 날은 살 수 없는 값이다. 오늘 출발은 받는다.
  if (depart < today) return `bad-departDate: ${depart} 은 지난 날이다`;
  if (depart > maxDate) return 'bad-departDate: 24 개월보다 먼 날은 받지 않는다';
  if (back < depart) return 'bad-returnDate: 가는 날보다 앞선다';
  if (back > addDays(depart, MAX_NIGHTS)) return `bad-returnDate: ${MAX_NIGHTS} 박을 넘는다`;

  const price = r.pricePerAdult;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return 'bad-price: 0 이하이거나 숫자가 아니다';
  if (price > MAX_PRICE) return `bad-price: ${MAX_PRICE} 를 넘는다`;
  if (str('currency') !== 'KRW') return 'bad-currency: 지금은 KRW 만 쓴다';
  return null;
}

function normalizeDated(r: Record<string, unknown>): IncomingDatedPrice {
  const up = (k: string) => (r[k] as string).toUpperCase();
  return {
    originCity: up('originCity'),
    destCity: up('destCity'),
    originAirport: r.originAirport == null ? null : up('originAirport'),
    destAirport: r.destAirport == null ? null : up('destAirport'),
    departDate: r.departDate as string,
    returnDate: r.returnDate as string,
    pricePerAdult: Math.round((r.pricePerAdult as number) * 100) / 100,
    currency: 'KRW',
  };
}
