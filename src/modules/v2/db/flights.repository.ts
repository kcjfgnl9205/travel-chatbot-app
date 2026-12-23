import { Injectable } from '@nestjs/common';

import { V2Db } from './v2-db.service';

export interface PriceRow {
  id: number;
  price_per_adult: number;
  currency: string;
  fetched_at: string;
}

/** 항공권 예상가와 검색 기록 (DESIGN.md 12장). */
@Injectable()
export class V2FlightsRepository {
  constructor(private readonly db: V2Db) {}

  /**
   * 쓸 수 있는 예상가. **최근 조회일을 먼저 보고 그 안에서 싼 것** — 전체 최솟값을 쓰면
   * 이미 사라진 가격이 나올 수 있다 (12장 "가격 조회").
   */
  async validPrice(p: {
    originCity: string;
    destCity: string;
    departDate: string;
    returnDate: string | null;
    originAirport: string | null;
    destAirport: string | null;
  }): Promise<PriceRow | undefined> {
    const where = [
      'origin_city = ?',
      'dest_city = ?',
      'depart_date = ?',
      'return_key = ?',
      "currency = 'KRW'",
      'expires_at > UTC_TIMESTAMP(3)',
    ];
    const params: unknown[] = [p.originCity, p.destCity, p.departDate, p.returnDate ?? '9999-12-31'];
    if (p.originAirport) {
      where.push('origin_airport = ?');
      params.push(p.originAirport);
    }
    if (p.destAirport) {
      where.push('dest_airport = ?');
      params.push(p.destAirport);
    }
    return this.db.one<PriceRow>(
      `SELECT id, price_per_adult, currency, fetched_at FROM v2_flight_prices
        WHERE ${where.join(' AND ')}
        ORDER BY fetched_date DESC, price_per_adult ASC LIMIT 1`,
      params,
    );
  }

  async insertSearch(s: {
    userId: string | null;
    userQuery: string;
    originCity: string;
    destCity: string;
    originAirport: string | null;
    destAirport: string | null;
    departDate: string;
    returnDate: string | null;
    adults: number;
    children: number;
    infants: number;
    priceId: number | null;
    shownPrice: number | null;
    shownCurrency: string | null;
  }): Promise<number> {
    const result = await this.db.execute(
      `INSERT INTO v2_flight_searches
         (user_id, user_query, origin_city, dest_city, origin_airport, dest_airport, depart_date, return_date,
          adults, children, infants, price_id, shown_price, shown_currency)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.userId, s.userQuery, s.originCity, s.destCity, s.originAirport, s.destAirport, s.departDate,
        s.returnDate, s.adults, s.children, s.infants, s.priceId, s.shownPrice, s.shownCurrency,
      ],
    );
    return Number(result.insertId);
  }
}
