import { Injectable } from '@nestjs/common';

import { PhotoCreditRow } from '../links/photo-credits';
import { V2Db, V2Tx } from './v2-db.service';

export interface CandidateRow {
  id: number;
  name: string;
  category: string;
  region_id: number;
  lat: number;
  lng: number;
  popularity: number;
  verify_status: 'VERIFIED' | 'AUTO' | 'REJECTED';
  description: string | null;
  details: Record<string, unknown> | null;
  image_url: string | null;
  image_source: string | null;
  embedding: Buffer | null;
  /** 근처 검색일 때만. 기준 장소에서의 거리(m). */
  meters?: number;
}

/** 사진이 빈 장소. 사진 찾기에 쓰는 칸만. */
export interface BlankImageRow {
  id: number;
  name: string;
  name_local: string | null;
  name_en: string | null;
  region_id: number;
}

/** 인기 순위를 다시 매길 때 쓰는 칸. 이름과 동네만 있으면 줄을 세울 수 있다. */
export interface RankableRow {
  id: number;
  name: string;
  category: string;
  popularity: number;
  region_name: string;
}

export interface PlaceTagRow {
  place_id: number;
  tag_id: number;
  type: string;
  name: string;
  score: number;
  source: 'LLM' | 'MANUAL' | 'API';
  updated_at: string;
}

export interface PlaceFacilityRow {
  place_id: number;
  facility_id: number;
  name: string;
  status: 'YES' | 'NO' | 'UNKNOWN';
  source: 'MANUAL' | 'API';
  updated_at: string;
}

export interface PlaceHourRow {
  place_id: number;
  day_of_week: number;
  open_time: string | null;
  close_time: string | null;
}

export interface PlaceLinkRow {
  id: number;
  place_id: number;
  merchant: string;
  url: string;
}

export interface EmbeddingRow {
  place_id: number;
  model: string;
  source_txt: string;
  created_at: string;
}

/** 추천에 쓰는 장소 칸. 임베딩 BLOB 은 모델이 맞는 것만 붙는다. */
const CANDIDATE_COLUMNS = `p.id, p.name, p.category, p.region_id, p.lat, p.lng, p.popularity,
       p.verify_status, p.description, p.details, p.image_url, p.image_source, e.embedding`;

/** 추천에서 빼는 장소. 폐업(is_active=0)과 잘못 등록된 곳(REJECTED). */
const RECOMMENDABLE = `p.is_active = 1 AND p.verify_status <> 'REJECTED'`;

/** 한 번에 비교할 후보 상한. 지역 하나에 이보다 많아지면 벡터 DB 를 검토한다 (8장). */
export const MAX_CANDIDATES = 2000;

/** 인기도를 한 문장에 몇 개까지 적을까. 길면 쿼리 하나가 커져 느려진다. */
const POPULARITY_CHUNK = 100;

@Injectable()
export class V2PlacesRepository {
  constructor(private readonly db: V2Db) {}

  // ---------------------------------------------------------------- 추천
  async candidates(regionIds: number[], categories: string[], model: string): Promise<CandidateRow[]> {
    if (!regionIds.length || !categories.length) return [];
    return this.db.select<CandidateRow>(
      `SELECT ${CANDIDATE_COLUMNS}
         FROM v2_places p
         LEFT JOIN v2_place_embeddings e ON e.place_id = p.id AND e.model = ?
        WHERE p.region_id IN (?) AND p.category IN (?) AND ${RECOMMENDABLE}
        LIMIT ${MAX_CANDIDATES}`,
      [model, regionIds, categories],
    );
  }

  /**
   * 기준 장소 근처 (8장 "호텔 근처 맛집"). 위도·경도 범위로 먼저 거르고(`idx_geo`)
   * 남은 곳만 정확한 거리를 잰다.
   */
  async nearby(
    center: { id: number; lat: number; lng: number },
    categories: string[],
    radiusM: number,
    box: { dLat: number; dLng: number },
    model: string,
  ): Promise<CandidateRow[]> {
    if (!categories.length) return [];
    return this.db.select<CandidateRow>(
      `SELECT * FROM (
         SELECT ${CANDIDATE_COLUMNS},
                ST_Distance_Sphere(POINT(?, ?), POINT(p.lng, p.lat)) AS meters
           FROM v2_places p
           LEFT JOIN v2_place_embeddings e ON e.place_id = p.id AND e.model = ?
          WHERE p.category IN (?) AND ${RECOMMENDABLE}
            AND p.lat BETWEEN ? AND ? AND p.lng BETWEEN ? AND ?
            AND p.id <> ?
       ) t
       WHERE meters <= ?
       ORDER BY meters
       LIMIT ${MAX_CANDIDATES}`,
      [
        center.lng, center.lat, model, categories,
        center.lat - box.dLat, center.lat + box.dLat, center.lng - box.dLng, center.lng + box.dLng,
        center.id, radiusM,
      ],
    );
  }

  /** 장소들의 태그 중 `names` 에 든 것만. */
  async tagsOf(placeIds: number[], names?: string[]): Promise<PlaceTagRow[]> {
    if (!placeIds.length || (names && !names.length)) return [];
    return this.db.select<PlaceTagRow>(
      `SELECT pt.place_id, pt.tag_id, t.type, t.name, pt.score, pt.source, pt.updated_at
         FROM v2_place_tags pt JOIN v2_tags t ON t.id = pt.tag_id
        WHERE pt.place_id IN (?)${names ? ' AND t.name IN (?)' : ''}
        ORDER BY pt.place_id, pt.score DESC, t.id`,
      names ? [placeIds, names] : [placeIds],
    );
  }

  async facilitiesOf(placeIds: number[], names?: string[]): Promise<PlaceFacilityRow[]> {
    if (!placeIds.length || (names && !names.length)) return [];
    return this.db.select<PlaceFacilityRow>(
      `SELECT pf.place_id, pf.facility_id, f.name, pf.status, pf.source, pf.updated_at
         FROM v2_place_facilities pf JOIN v2_facilities f ON f.id = pf.facility_id
        WHERE pf.place_id IN (?)${names ? ' AND f.name IN (?)' : ''}
        ORDER BY pf.place_id, f.id`,
      names ? [placeIds, names] : [placeIds],
    );
  }

  /** 쓸 수 있는 예약 링크. 판매처 순서는 id 순 (먼저 넣은 것). */
  async activeLinksOf(placeIds: number[]): Promise<PlaceLinkRow[]> {
    if (!placeIds.length) return [];
    return this.db.select<PlaceLinkRow>(
      `SELECT id, place_id, merchant, url FROM v2_place_links
        WHERE place_id IN (?) AND is_active = 1 ORDER BY place_id, id`,
      [placeIds],
    );
  }

  async basics(ids: number[]): Promise<{ id: number; name: string; lat: number; lng: number; region_id: number }[]> {
    if (!ids.length) return [];
    return this.db.select(`SELECT id, name, lat, lng, region_id FROM v2_places WHERE id IN (?)`, [ids]);
  }

  // ---------------------------------------------------------------- 사진
  /** 사진이 비어 있는 장소를 id 순으로 (비활성·REJECTED 제외). */
  async blankImages(input: {
    categories: string[];
    limit: number;
    ids?: number[];
    regionId?: number;
    afterId?: number;
  }): Promise<BlankImageRow[]> {
    const where = ['p.image_url IS NULL', 'p.category IN (?)', RECOMMENDABLE, 'p.id > ?'];
    const params: unknown[] = [input.categories, input.afterId ?? 0];
    if (input.ids) {
      where.push('p.id IN (?)');
      params.push(input.ids);
    }
    if (input.regionId) {
      where.push('p.region_id = ?');
      params.push(input.regionId);
    }
    return this.db.select<BlankImageRow>(
      `SELECT p.id, p.name, p.name_local, p.name_en, p.region_id FROM v2_places p
        WHERE ${where.join(' AND ')} ORDER BY p.id LIMIT ${Math.max(1, Math.trunc(input.limit))}`,
      params,
    );
  }

  /**
   * 빈 칸에만 넣는다 — 찾는 사이에 사람이 넣은 사진을 덮지 않는다.
   *
   * ⚠️ `updated_at` 을 그대로 둔다. 사진은 임베딩 문장에 안 들어가는데, 시각이 바뀌면
   *    `lastChangedAt` 이 임베딩을 전부 "낡음" 으로 본다.
   */
  async setBlankImage(placeId: number, url: string, source: string): Promise<boolean> {
    const result = await this.db.execute(
      `UPDATE v2_places SET image_url = ?, image_source = ?, updated_at = updated_at
        WHERE id = ? AND image_url IS NULL`,
      [url, source, placeId],
    );
    return result.affectedRows === 1;
  }

  /** 사람이 바꾼 사진 (null 이면 뺀다). `updated_at` 을 두는 까닭은 `setBlankImage` 와 같다. */
  async setImage(placeId: number, url: string | null): Promise<void> {
    await this.db.execute(
      'UPDATE v2_places SET image_url = ?, image_source = NULL, updated_at = updated_at WHERE id = ?',
      [url, placeId],
    );
  }

  /** 출처를 밝힐 사진 (공개 페이지). 직접 올린 사진처럼 출처가 없는 것은 뺀다. */
  async photoCredits(limit: number, offset: number): Promise<PhotoCreditRow[]> {
    return this.db.select<PhotoCreditRow>(
      `SELECT p.id, p.name, r.name AS region_name, p.image_url, p.image_source
         FROM v2_places p LEFT JOIN v2_regions r ON r.id = p.region_id
        WHERE p.image_url IS NOT NULL AND ${RECOMMENDABLE}
          AND (p.image_source LIKE 'http%' OR p.image_url LIKE 'https://upload.wikimedia.org/%'
               OR p.image_url LIKE 'https://thumb.wikimedia.org/%')
        ORDER BY r.name, p.name, p.id LIMIT ${Math.trunc(limit)} OFFSET ${Math.trunc(offset)}`,
    );
  }

  // ---------------------------------------------------------------- 인기 순위
  /**
   * 인기 순위를 다시 매길 장소. 추천에 나가는 곳만 본다 — 뺀 곳(`is_active=0`)과
   * 잘못 등록된 곳(`REJECTED`)이 자리를 차지하면 그만큼 뒤가 밀린다.
   */
  async rankable(regionIds: number[], categories: string[], limit: number): Promise<RankableRow[]> {
    if (!regionIds.length || !categories.length) return [];
    return this.db.select<RankableRow>(
      `SELECT p.id, p.name, p.category, p.popularity, r.name AS region_name
         FROM v2_places p JOIN v2_regions r ON r.id = p.region_id
        WHERE p.region_id IN (?) AND p.category IN (?) AND ${RECOMMENDABLE}
        ORDER BY p.popularity DESC, p.id
        LIMIT ${Math.max(1, Math.trunc(limit))}`,
      [regionIds, categories],
    );
  }

  /**
   * 인기도만 바꾼다. `updated_at` 을 두는 까닭은 `setBlankImage` 와 같다 — 인기도는
   * 임베딩 문장에 안 들어가는데 시각이 바뀌면 임베딩이 전부 "낡음" 으로 보인다.
   */
  async setPopularities(values: { id: number; popularity: number }[]): Promise<number> {
    let changed = 0;
    for (let i = 0; i < values.length; i += POPULARITY_CHUNK) {
      const chunk = values.slice(i, i + POPULARITY_CHUNK);
      const result = await this.db.execute(
        `UPDATE v2_places
            SET popularity = CASE id ${chunk.map(() => 'WHEN ? THEN ?').join(' ')} END,
                updated_at = updated_at
          WHERE id IN (?)`,
        [...chunk.flatMap((v) => [v.id, v.popularity]), chunk.map((v) => v.id)],
      );
      changed += result.affectedRows;
    }
    return changed;
  }

  // ---------------------------------------------------------------- 관리 화면
  async hoursOf(placeId: number): Promise<PlaceHourRow[]> {
    return this.db.select<PlaceHourRow>(
      'SELECT place_id, day_of_week, open_time, close_time FROM v2_place_hours WHERE place_id = ? ORDER BY day_of_week',
      [placeId],
    );
  }

  async stayOf(placeId: number): Promise<Record<string, unknown> | undefined> {
    return this.db.one('SELECT * FROM v2_stay_details WHERE place_id = ?', [placeId]);
  }

  async attractionOf(placeId: number): Promise<Record<string, unknown> | undefined> {
    return this.db.one('SELECT * FROM v2_attraction_details WHERE place_id = ?', [placeId]);
  }

  async linksOf(placeId: number): Promise<Record<string, unknown>[]> {
    return this.db.select('SELECT * FROM v2_place_links WHERE place_id = ? ORDER BY id', [placeId]);
  }

  async roomCount(placeId: number): Promise<number> {
    const row = await this.db.one<{ n: number }>('SELECT COUNT(*) AS n FROM v2_room_types WHERE place_id = ?', [placeId]);
    return Number(row?.n ?? 0);
  }

  async embeddingOf(placeId: number, model: string): Promise<EmbeddingRow | undefined> {
    return this.db.one<EmbeddingRow>(
      'SELECT place_id, model, source_txt, created_at FROM v2_place_embeddings WHERE place_id = ? AND model = ?',
      [placeId, model],
    );
  }

  /** 이 모델의 임베딩이 없는 장소 id (비활성·REJECTED 제외). */
  async missingEmbeddings(model: string, limit: number): Promise<number[]> {
    const rows = await this.db.select<{ id: number }>(
      `SELECT p.id FROM v2_places p
         LEFT JOIN v2_place_embeddings e ON e.place_id = p.id AND e.model = ?
        WHERE e.place_id IS NULL AND ${RECOMMENDABLE}
        ORDER BY p.id LIMIT ?`,
      [model, limit],
    );
    return rows.map((r) => Number(r.id));
  }

  async countMissingEmbeddings(model: string): Promise<number> {
    const row = await this.db.one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM v2_places p
         LEFT JOIN v2_place_embeddings e ON e.place_id = p.id AND e.model = ?
        WHERE e.place_id IS NULL AND ${RECOMMENDABLE}`,
      [model],
    );
    return Number(row?.n ?? 0);
  }

  /** 임베딩보다 나중에 바뀐 것이 있는가 (장소 본문·태그·시설). */
  async lastChangedAt(placeId: number): Promise<Date | null> {
    const row = await this.db.one<{ t: Date | string | null }>(
      `SELECT GREATEST(
                p.updated_at,
                COALESCE((SELECT MAX(updated_at) FROM v2_place_tags WHERE place_id = p.id), p.updated_at),
                COALESCE((SELECT MAX(updated_at) FROM v2_place_facilities WHERE place_id = p.id), p.updated_at)
              ) AS t
         FROM v2_places p WHERE p.id = ?`,
      [placeId],
    );
    return row?.t ? new Date(row.t) : null;
  }

  async upsertStay(placeId: number, values: Record<string, unknown>): Promise<void> {
    await this.upsertDetail('v2_stay_details', placeId, values);
  }

  async upsertAttraction(placeId: number, values: Record<string, unknown>): Promise<void> {
    await this.upsertDetail('v2_attraction_details', placeId, values);
  }

  /** 상세 한 줄을 통째로 바꾼다 (PUT). 보낸 값이 전부다 — 빠진 칸은 비운다. */
  private async upsertDetail(table: string, placeId: number, values: Record<string, unknown>): Promise<void> {
    const columns = ['place_id', ...Object.keys(values)];
    const params = [placeId, ...Object.values(values)];
    const updates = Object.keys(values).map((c) => `\`${c}\` = new.\`${c}\``);
    await this.db.execute(
      `INSERT INTO ${table} (${columns.map((c) => `\`${c}\``).join(', ')})
       VALUES (${columns.map(() => '?').join(', ')}) AS new
       ON DUPLICATE KEY UPDATE ${updates.length ? updates.join(', ') : 'place_id = new.place_id'}`,
      params,
    );
  }

  async deleteStay(placeId: number): Promise<number> {
    return (await this.db.execute('DELETE FROM v2_stay_details WHERE place_id = ?', [placeId])).affectedRows;
  }

  async deleteAttraction(placeId: number): Promise<number> {
    return (await this.db.execute('DELETE FROM v2_attraction_details WHERE place_id = ?', [placeId])).affectedRows;
  }

  /** 영업시간 전체를 바꾼다. 보낸 요일만 남는다 (없는 요일 = 모름). */
  async replaceHours(placeId: number, hours: { day: number; open: string | null; close: string | null }[]) {
    await this.db.transaction(async (tx) => {
      await tx.execute('DELETE FROM v2_place_hours WHERE place_id = ?', [placeId]);
      if (!hours.length) return;
      await tx.execute(
        'INSERT INTO v2_place_hours (place_id, day_of_week, open_time, close_time) VALUES ?',
        [hours.map((h) => [placeId, h.day, h.open, h.close])],
      );
    });
  }

  /** 장소 태그 전체를 바꾼다 (관리 화면). */
  async replaceTags(placeId: number, tags: { tagId: number; score: number; source: string }[]) {
    await this.db.transaction(async (tx) => {
      await tx.execute('DELETE FROM v2_place_tags WHERE place_id = ?', [placeId]);
      if (!tags.length) return;
      await tx.execute('INSERT INTO v2_place_tags (place_id, tag_id, score, source) VALUES ?', [
        tags.map((t) => [placeId, t.tagId, t.score, t.source]),
      ]);
    });
  }

  /**
   * LLM 태그로 다시 단다 (5장 "태그 다시 생성하기").
   *
   * 사람이 고친 태그(MANUAL)는 점수까지 그대로 두고, 나머지 LLM 태그는 새 결과로 바꾼다 —
   * 이번에 안 나온 LLM 태그는 지운다.
   */
  async regenerateTags(placeId: number, tags: { tagId: number; score: number }[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      const keep = tags.map((t) => t.tagId);
      await tx.execute(
        `DELETE FROM v2_place_tags WHERE place_id = ? AND source = 'LLM'${keep.length ? ' AND tag_id NOT IN (?)' : ''}`,
        keep.length ? [placeId, keep] : [placeId],
      );
      if (!tags.length) return;
      await tx.execute(
        `INSERT INTO v2_place_tags (place_id, tag_id, score, source) VALUES ? AS new
         ON DUPLICATE KEY UPDATE score = IF(v2_place_tags.source = 'LLM', new.score, v2_place_tags.score)`,
        [tags.map((t) => [placeId, t.tagId, t.score, 'LLM'])],
      );
    });
  }

  async replaceFacilities(placeId: number, items: { facilityId: number; status: string }[]) {
    await this.db.transaction(async (tx) => {
      await tx.execute('DELETE FROM v2_place_facilities WHERE place_id = ?', [placeId]);
      if (!items.length) return;
      await tx.execute('INSERT INTO v2_place_facilities (place_id, facility_id, status, source) VALUES ?', [
        items.map((f) => [placeId, f.facilityId, f.status, 'MANUAL']),
      ]);
    });
  }

  async saveEmbedding(placeId: number, model: string, sourceTxt: string, embedding: Buffer): Promise<void> {
    await this.db.execute(
      `INSERT INTO v2_place_embeddings (place_id, model, source_txt, embedding, created_at)
       VALUES (?, ?, ?, ?, UTC_TIMESTAMP(3)) AS new
       ON DUPLICATE KEY UPDATE source_txt = new.source_txt, embedding = new.embedding, created_at = new.created_at`,
      [placeId, model, sourceTxt, embedding],
    );
  }

  /** 클릭·코스 기록이 이 장소를 가리키는가. 그러면 지우지 않고 비활성화한다. */
  async referenced(placeId: number): Promise<{ links: number; courseItems: number }> {
    const row = await this.db.one<{ links: number; course_items: number }>(
      `SELECT (SELECT COUNT(*) FROM v2_outbound_links WHERE place_id = ?) AS links,
              (SELECT COUNT(*) FROM v2_course_items WHERE place_id = ?) AS course_items`,
      [placeId, placeId],
    );
    return { links: Number(row?.links ?? 0), courseItems: Number(row?.course_items ?? 0) };
  }

  /** 장소와 딸린 것을 전부 지운다. 기록이 없는 장소만 부른다. */
  async deleteCascade(placeId: number): Promise<void> {
    await this.db.transaction(async (tx: V2Tx) => {
      for (const table of [
        'v2_place_tags',
        'v2_place_facilities',
        'v2_place_hours',
        'v2_place_embeddings',
        'v2_place_links',
        'v2_room_types',
        'v2_stay_details',
        'v2_attraction_details',
      ]) {
        await tx.execute(`DELETE FROM ${table} WHERE place_id = ?`, [placeId]);
      }
      await tx.execute('DELETE FROM v2_places WHERE id = ?', [placeId]);
    });
  }

  // ---------------------------------------------------------------- 지역 태그
  async regionTagsOf(regionId: number): Promise<PlaceTagRow[]> {
    return this.db.select<PlaceTagRow>(
      `SELECT rt.region_id AS place_id, rt.tag_id, t.type, t.name, rt.score, rt.source, rt.updated_at
         FROM v2_region_tags rt JOIN v2_tags t ON t.id = rt.tag_id
        WHERE rt.region_id = ? ORDER BY rt.score DESC, t.id`,
      [regionId],
    );
  }

  async replaceRegionTags(regionId: number, tags: { tagId: number; score: number; source: string }[]) {
    await this.db.transaction(async (tx) => {
      await tx.execute('DELETE FROM v2_region_tags WHERE region_id = ?', [regionId]);
      if (!tags.length) return;
      await tx.execute('INSERT INTO v2_region_tags (region_id, tag_id, score, source) VALUES ?', [
        tags.map((t) => [regionId, t.tagId, t.score, t.source]),
      ]);
    });
  }
}
