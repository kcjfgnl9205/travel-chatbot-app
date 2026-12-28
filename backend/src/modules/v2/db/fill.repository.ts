import { Injectable } from '@nestjs/common';

import { mysqlCodeOf, V2Db } from './v2-db.service';

/**
 * 장소 채우기의 DB 쪽 (DESIGN.md 11장).
 *
 * 진행 상황은 `v2_place_fill_logs` 한 표에 모인다 — 어느 지역·종류를 언제 돌렸고,
 * 몇 개를 받아 몇 개를 넣었는지. 같은 조건이 동시에 두 번 돌지 않게 하는 잠금도
 * 이 표다. 서버가 여러 대라 메모리 잠금으로는 안 된다.
 */

/** 조건 없이 지역 전체를 채울 때의 키. 필수 시설이 붙으면 이름순으로 넣는다 (11장). */
export const NO_CONDITION = '';

export interface FillTarget {
  id: number;
  name: string;
  level: 'COUNTRY' | 'STATE' | 'CITY' | 'DISTRICT';
  country_code: string;
  parent_id: number | null;
}

export interface FillLogRow {
  region_id: number;
  category: string;
  condition_key: string;
  status: 'RUNNING' | 'DONE' | 'FAILED';
  found_count: number;
  saved_count: number;
  searched_at: Date;
}

export interface NewPlace {
  regionId: number;
  category: string;
  name: string;
  nameLocal: string | null;
  nameEn: string | null;
  description: string | null;
  address: string | null;
  lat: number;
  lng: number;
  stayMinutes: number | null;
  indoor: boolean | null;
  priceLevel: number | null;
  popularity: number;
  details: Record<string, unknown> | null;
  source: string;
  sourceId: string | null;
}

export interface NewAttraction {
  attractionType: string;
  admissionFee: number | null;
  needBooking: boolean | null;
  bestTime: string | null;
}

/**
 * 장소를 넣는 지역 단계. **시·도와 나라에는 넣지 않는다** — 장소는 가장 좁은 지역에
 * 있어야 하고(아래로는 내려가도 위로는 안 올라간다), "강원 관광지" 는 강릉·속초의
 * 장소를 모아 답한다 (DESIGN.md 4장 "지역 기본 데이터").
 */
export const FILLABLE_LEVELS = ['CITY', 'DISTRICT'] as const;

@Injectable()
export class V2FillRepository {
  constructor(private readonly db: V2Db) {}

  /**
   * 아직 채우지 않은 지역을 앞에서부터. **동네(DISTRICT)를 시·군보다 먼저** 돌린다 —
   * 해운대해수욕장이 부산 행에 먼저 들어가 버리면 고유 키(`source`,`source_id`) 때문에
   * 해운대 행에는 못 들어가고, 그러면 "해운대 관광지" 가 빈손이 된다.
   *
   * 한 번 끝낸(DONE) 지역은 다시 고르지 않는다. 다시 채우려면 그 행을 지운다.
   */
  async pending(category: string, limit: number, countryCode?: string): Promise<FillTarget[]> {
    return this.db.select<FillTarget>(
      `SELECT r.id, r.name, r.level, r.country_code, r.parent_id
         FROM v2_regions r
         LEFT JOIN v2_place_fill_logs f
           ON f.region_id = r.id AND f.category = ? AND f.condition_key = ?
        WHERE r.level IN (?)${countryCode ? ' AND r.country_code = ?' : ''}
          AND (f.region_id IS NULL
               OR (f.status = 'FAILED'  AND f.searched_at < UTC_TIMESTAMP(3) - INTERVAL 1 HOUR)
               OR (f.status = 'RUNNING' AND f.searched_at < UTC_TIMESTAMP(3) - INTERVAL 10 MINUTE))
        ORDER BY FIELD(r.level, 'DISTRICT', 'CITY'), r.country_code <> 'KR', r.id
        LIMIT ${Math.max(1, Math.trunc(limit))}`,
      countryCode
        ? [category, NO_CONDITION, [...FILLABLE_LEVELS], countryCode]
        : [category, NO_CONDITION, [...FILLABLE_LEVELS]],
    );
  }

  /** 아직 안 채운 지역이 몇 곳 남았나. 관리 화면이 "몇 번 더 눌러야 하나" 를 안다. */
  async remaining(category: string, countryCode?: string): Promise<number> {
    const row = await this.db.one<{ n: number }>(
      `SELECT COUNT(*) AS n
         FROM v2_regions r
         LEFT JOIN v2_place_fill_logs f
           ON f.region_id = r.id AND f.category = ? AND f.condition_key = ?
        WHERE r.level IN (?)${countryCode ? ' AND r.country_code = ?' : ''}
          AND (f.region_id IS NULL OR f.status <> 'DONE')`,
      countryCode
        ? [category, NO_CONDITION, [...FILLABLE_LEVELS], countryCode]
        : [category, NO_CONDITION, [...FILLABLE_LEVELS]],
    );
    return Number(row?.n ?? 0);
  }

  /** 관리 화면의 진행 막대. 채울 지역이 몇 곳이고 몇 곳을 끝냈고 장소가 몇 개 들어왔나. */
  async totals(category: string, countryCode?: string): Promise<{ regions: number; done: number; places: number }> {
    const where = countryCode ? ' AND r.country_code = ?' : '';
    const args = countryCode
      ? [category, NO_CONDITION, [...FILLABLE_LEVELS], countryCode]
      : [category, NO_CONDITION, [...FILLABLE_LEVELS]];
    const row = await this.db.one<{ regions: number; done: number }>(
      `SELECT COUNT(*) AS regions, SUM(f.status = 'DONE') AS done
         FROM v2_regions r
         LEFT JOIN v2_place_fill_logs f
           ON f.region_id = r.id AND f.category = ? AND f.condition_key = ?
        WHERE r.level IN (?)${where}`,
      args,
    );
    const places = await this.db.one<{ n: number }>(
      `SELECT COUNT(*) AS n
         FROM v2_places p
         JOIN v2_regions r ON r.id = p.region_id
        WHERE p.category = ?${countryCode ? ' AND r.country_code = ?' : ''}`,
      countryCode ? [category, countryCode] : [category],
    );
    return { regions: Number(row?.regions ?? 0), done: Number(row?.done ?? 0), places: Number(places?.n ?? 0) };
  }

  /**
   * 이 조건을 내가 돌려도 되나 (11장 "검색 시작 처리").
   *
   * 새 행이면 바로 가져가고, 이미 있으면 **묵은 것만** 가져간다 — 끝난 지 `redoDays`
   * 가 지났거나, 실패한 지 한 시간이 지났거나, 돌고 있다 해놓고 10분이 지났거나.
   * 둘이 동시에 들어오면 UPDATE 가 한 쪽에서만 1행을 바꾸므로 하나만 돈다.
   */
  async claim(regionId: number, category: string, conditionKey: string, redoDays: number): Promise<boolean> {
    const inserted = await this.db.execute(
      `INSERT IGNORE INTO v2_place_fill_logs (region_id, category, condition_key, status, searched_at)
       VALUES (?, ?, ?, 'RUNNING', UTC_TIMESTAMP(3))`,
      [regionId, category, conditionKey],
    );
    if (inserted.affectedRows === 1) return true;

    const updated = await this.db.execute(
      `UPDATE v2_place_fill_logs
          SET status = 'RUNNING', searched_at = UTC_TIMESTAMP(3)
        WHERE region_id = ? AND category = ? AND condition_key = ?
          AND ((status = 'DONE'    AND searched_at < UTC_TIMESTAMP(3) - INTERVAL ? DAY)
            OR (status = 'FAILED'  AND searched_at < UTC_TIMESTAMP(3) - INTERVAL 1 HOUR)
            OR (status = 'RUNNING' AND searched_at < UTC_TIMESTAMP(3) - INTERVAL 10 MINUTE))`,
      [regionId, category, conditionKey, Math.max(0, Math.trunc(redoDays))],
    );
    return updated.affectedRows === 1;
  }

  /** 끝났다고 적는다. 실패도 적는다 — 적지 않으면 10분 동안 아무도 다시 못 돈다. */
  async finish(
    regionId: number,
    category: string,
    conditionKey: string,
    status: 'DONE' | 'FAILED',
    found: number,
    saved: number,
  ): Promise<void> {
    await this.db.execute(
      `UPDATE v2_place_fill_logs
          SET status = ?, found_count = ?, saved_count = ?, searched_at = UTC_TIMESTAMP(3)
        WHERE region_id = ? AND category = ? AND condition_key = ?`,
      [status, Math.min(found, 32_000), Math.min(saved, 32_000), regionId, category, conditionKey],
    );
  }

  /**
   * 밖에서 넣은 지역을 끝난 것으로 적는다 (관리 API `places/import`).
   *
   * 선점(`claim`)을 거치지 않고 바로 쓴다. 가져올 잠금이 없어서가 아니라 **거절당하면
   * 안 되기 때문**이다 — 에이전트가 같은 지역을 다시 보내는 것은 정상이고, 그때
   * "최근에 끝냈다" 고 막으면 보낸 데이터가 조용히 버려진다. 같은 장소가 두 번
   * 들어가는 것은 고유 키와 이름 비교가 막는다.
   */
  async markDone(
    regionId: number,
    category: string,
    conditionKey: string,
    found: number,
    saved: number,
  ): Promise<void> {
    await this.db.execute(
      `INSERT INTO v2_place_fill_logs (region_id, category, condition_key, status, found_count, saved_count, searched_at)
       VALUES (?, ?, ?, 'DONE', ?, ?, UTC_TIMESTAMP(3)) AS new
       ON DUPLICATE KEY UPDATE
         status = 'DONE',
         found_count = v2_place_fill_logs.found_count + new.found_count,
         saved_count = v2_place_fill_logs.saved_count + new.saved_count,
         searched_at = new.searched_at`,
      [regionId, category, conditionKey, Math.min(found, 32_000), Math.min(saved, 32_000)],
    );
  }

  /**
   * 그 지역·종류의 채우기 기록을 지운다. **다시 돌릴 수 있게 하는 유일한 길이다** —
   * `DONE` 이 있으면 일괄 채우기가 영영 건너뛰는데, 기록 표는 복합 키라 일반 삭제
   * 경로(`/{id}`)가 없다. 장소는 건드리지 않는다.
   */
  async clear(regionId: number, category: string): Promise<number> {
    const result = await this.db.execute(
      'DELETE FROM v2_place_fill_logs WHERE region_id = ? AND category = ?',
      [regionId, category],
    );
    return result.affectedRows;
  }

  async log(regionId: number, category: string, conditionKey: string): Promise<FillLogRow | undefined> {
    return this.db.one<FillLogRow>(
      `SELECT * FROM v2_place_fill_logs WHERE region_id = ? AND category = ? AND condition_key = ?`,
      [regionId, category, conditionKey],
    );
  }

  /**
   * 이 지역들에 이미 있는 장소 이름. 모델에게 "이건 빼고 달라" 고 넘긴다.
   *
   * 하위 지역까지 보는 이유: 부산을 채울 때 해운대·광안리에 이미 들어간 곳을 다시
   * 내면 고유 키에 막혀 버려지는데, 그 자리에 다른 곳이 들어올 수 있었다.
   */
  async existingNames(regionIds: number[], category: string, limit = 200): Promise<string[]> {
    if (!regionIds.length) return [];
    const rows = await this.db.select<{ name: string }>(
      `SELECT name FROM v2_places WHERE region_id IN (?) AND category = ? ORDER BY popularity DESC, id LIMIT ${Math.trunc(limit)}`,
      [regionIds, category],
    );
    return rows.map((r) => r.name);
  }

  /**
   * 장소 한 줄. **이미 있는 곳이면 `null`** — 고유 키(`source`,`source_id`)가 막는다.
   *
   * 국내는 카카오 장소 id 가 그 키라 지역이 달라도 같은 곳은 한 번만 들어간다.
   * 해외는 id 가 없어서 부르는 쪽이 이름으로 먼저 거른다.
   */
  async insertPlace(place: NewPlace, attraction: NewAttraction | null): Promise<number | null> {
    try {
      return await this.db.transaction(async (tx) => {
        const result = await tx.execute(
          `INSERT INTO v2_places
             (region_id, category, name, name_local, name_en, description, address, lat, lng,
              stay_minutes, indoor, price_level, popularity, details, source, source_id, verify_status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'AUTO')`,
          [
            place.regionId,
            place.category,
            place.name,
            place.nameLocal,
            place.nameEn,
            place.description,
            place.address,
            place.lat,
            place.lng,
            place.stayMinutes,
            place.indoor,
            place.priceLevel,
            place.popularity,
            place.details ? JSON.stringify(place.details) : null,
            place.source,
            place.sourceId,
          ],
        );
        const id = Number(result.insertId);
        if (attraction) {
          await tx.execute(
            `INSERT INTO v2_attraction_details (place_id, attraction_type, admission_fee, need_booking, best_time)
             VALUES (?, ?, ?, ?, ?)`,
            [id, attraction.attractionType, attraction.admissionFee, attraction.needBooking, attraction.bestTime],
          );
        }
        return id;
      });
    } catch (err) {
      if (mysqlCodeOf(err) === 'ER_DUP_ENTRY') return null;
      throw err;
    }
  }
}
