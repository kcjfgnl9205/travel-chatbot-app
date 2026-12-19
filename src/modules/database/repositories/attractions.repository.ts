import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { AttractionRow } from '../rows.types';
import { BaseRepository } from './base.repository';

/**
 * 도시별 관광지 목록 (`attractions`).
 *
 * **0008 의 attraction_places 를 대신한다.** 그쪽은 구글 place_id 만 들고 나머지는
 * 30일 캐시에 두는 구조였는데, 구글을 끊으면서 보관을 제한하는 약관이 사라졌다.
 * 이제 카드에 찍히는 값이 전부 이 테이블에 있다.
 *
 * ⚠️ **읽기는 요청 경로에서 돈다.** 쿼리 하나라 카카오 5초 예산 안에서 충분하다 —
 *    그게 구글·모델을 걷어낸 가장 큰 실익이다(더 이상 "찾고 있어요" 가 필요 없다).
 */
/** register_attraction_click 이 돌려주는 칸. `/a/{id}` 가 지도 검색어를 만든다. */
export interface ClickedAttraction {
  attraction_name: string;
  city_name: string;
  country_code: string | null;
  clicks: number;
}

@Injectable()
export class AttractionsRepository extends BaseRepository {
  protected readonly tableName = 'attractions';

  /** 관리 화면·카드가 함께 쓰는 컬럼. 여기 없는 값은 카드에 못 찍힌다. */
  private static readonly COLUMNS =
    'id, city_id, name, name_en, area, image_url, image_source, `rank`, source';

  constructor(db: MysqlService) {
    super(db);
  }

  // ------------------------------------------------------------------ 읽기
  /**
   * 도시의 관광지를 노출 순서대로.
   *
   * `rank` 가 같으면 이름순으로 갈린다 — 순서를 안 정해둔 도시도 **매번 같은 순서**로
   * 나가야 한다. 정렬을 하나만 걸면 같은 rank 끼리 순서가 흔들려서, 사용자가 다시
   * 물었을 때 목록이 뒤바뀐 것처럼 보인다.
   */
  async listByCity(
    cityId: number,
    source?: 'manual' | 'ai',
  ): Promise<AttractionRow[] | null> {
    // 검수용 필터. 모델이 넣은 것만 훑어보는 용도라 조회 경로에서는 안 쓴다.
    const bySource = source ? ' AND source = ?' : '';
    return this.select<AttractionRow>(
      `SELECT ${AttractionsRepository.COLUMNS} FROM attractions
        WHERE city_id = ?${bySource}
        ORDER BY \`rank\`, name`,
      source ? [cityId, source] : [cityId],
      'list attractions',
    );
  }

  async findById(id: number): Promise<AttractionRow | null> {
    return this.selectOne<AttractionRow>(
      `SELECT ${AttractionsRepository.COLUMNS} FROM attractions WHERE id = ?`,
      [id],
      'find attraction',
    );
  }

  /**
   * 많이 눌린 순서로. 관리 API 가 쓴다.
   *
   * ⚠️ **노출이 한 번도 없던 곳은 뺀다.** 클릭 0 인 행이 섞이면 "안 눌리는 곳" 과
   *    "아직 안 나간 곳" 이 같은 줄로 보이는데, 전자는 고칠 대상이고 후자는 아니다.
   */
  async clickStats(
    cityId: number | null,
    slice: { limit: number; offset: number },
  ): Promise<{ total: number; rows: AttractionRow[] } | null> {
    const where = `WHERE impression_count > 0${cityId === null ? '' : ' AND city_id = ?'}`;
    const params = cityId === null ? [] : [cityId];
    const [total, rows] = await Promise.all([
      this.selectOne<{ n: number }>(
        `SELECT COUNT(*) AS n FROM attractions ${where}`,
        params,
        'attraction click stats count',
      ),
      // 끝의 id 가 동점을 가른다 — 없으면 페이지를 넘길 때 줄이 겹치거나 빠진다.
      this.select<AttractionRow>(
        `SELECT id, city_id, name, area, impression_count, click_count, last_clicked_at
           FROM attractions
           ${where}
          ORDER BY click_count DESC, impression_count DESC, id
          LIMIT ? OFFSET ?`,
        [...params, slice.limit, slice.offset],
        'attraction click stats',
      ),
    ]);
    if (!total || !rows) return null;
    return { total: total.n, rows };
  }

  // -------------------------------------------------------------- 노출·클릭
  /**
   * 카드에 나간 관광지들의 노출 수를 올린다.
   *
   * **노출 1건이 행 하나가 아니라 카운터 +1 이다**(0012). 관광지는 목록이 우리
   * 테이블에 있어서 "그때 본 값" 을 따로 복사해둘 이유가 없다 — 호텔·항공권은
   * 매번 새로 검색해 오므로 지금도 `recommendation_items` 에 스냅샷을 남긴다.
   *
   * 스무 곳을 건별로 UPDATE 하면 그게 곧 응답 지연이라 배열 하나로 보낸다.
   */
  async registerImpressions(ids: number[]): Promise<void> {
    if (!ids.length) return;
    await this.execute(
      'UPDATE attractions SET impression_count = impression_count + 1 WHERE id IN (?)',
      [ids],
      'register attraction impressions',
    );
  }

  /**
   * 클릭 1회를 기록하고 **지도 링크를 만들 재료**를 돌려준다 (`/a/{id}` 가 부른다).
   *
   * ⚠️ URL 자체를 돌려주지 않는다 — 구글맵 주소 조립은 `common/maps-url.ts` 한 곳에
   *    둔다. 없는 id 면 null.
   */
  async registerClick(id: number): Promise<ClickedAttraction | null> {
    return this.transaction('register_attraction_click', async (tx) => {
      const bumped = await tx.execute(
        `UPDATE attractions
            SET click_count      = click_count + 1,
                first_clicked_at = COALESCE(first_clicked_at, UTC_TIMESTAMP(3)),
                last_clicked_at  = UTC_TIMESTAMP(3)
          WHERE id = ?`,
        [id],
      );
      if (!bumped.affectedRows) return null;
      // 도시 이름에 부모(세부 지역이면 도시, 도시면 없음)를 붙여 지도 검색어를 또렷하게 한다.
      const rows = await tx.select<ClickedAttraction>(
        `SELECT a.name AS attraction_name,
                TRIM(CONCAT(p.canonical_name, COALESCE(CONCAT(' ', pp.canonical_name), ''))) AS city_name,
                COALESCE(p.country_code, pp.country_code) AS country_code,
                a.click_count AS clicks
           FROM attractions a
           JOIN places p ON p.id = a.city_id
           LEFT JOIN places pp ON pp.id = p.parent_id AND pp.id <> p.id
          WHERE a.id = ?`,
        [id],
      );
      return rows[0] ?? null;
    });
  }

  // ------------------------------------------------------------------ 쓰기
  /**
   * 한 곳 등록. 같은 도시에 같은 이름이 있으면 DB 가 막는다
   * (`attractions_city_name_key`) — 그때는 null 이 돌아온다.
   */
  async create(input: {
    cityId: number;
    name: string;
    nameEn: string | null;
    area: string | null;
    imageUrl: string | null;
    rank: number;
  }): Promise<AttractionRow | null> {
    const { sql, params } = this.insertSql([
      {
        city_id: input.cityId,
        name: input.name,
        // 카드에는 안 쓴다. 사진을 찾을 때만 쓰는 값이다.
        name_en: input.nameEn,
        area: input.area,
        image_url: input.imageUrl,
        rank: input.rank,
      },
    ]);
    const result = await this.execute(sql, params, 'create attraction');
    return result ? this.findById(result.insertId) : null;
  }

  /**
   * 주어진 칸만 고친다.
   *
   * ⚠️ **undefined 와 null 을 갈라야 한다.** "안 건드림"(undefined)과 "비움"(null)이
   *    같아지면, 이름만 고치려던 요청이 사진을 지운다. 호출부에서 걸러 넘긴다.
   */
  async update(
    id: number,
    patch: Record<string, unknown>,
  ): Promise<AttractionRow | null> {
    const set = this.setSql({ ...patch, updated_at: new Date() });
    const result = await this.execute(
      `UPDATE attractions SET ${set.sql} WHERE id = ?`,
      [...set.params, id],
      'update attraction',
    );
    return result && result.affectedRows ? this.findById(id) : null;
  }

  /** 지운다. 지워진 행을 돌려준다 — 없으면 빈 배열이라 404 를 가릴 수 있다. */
  async remove(id: number): Promise<{ id: number }[] | null> {
    const result = await this.execute('DELETE FROM attractions WHERE id = ?', [id], 'delete attraction');
    if (!result) return null;
    return result.affectedRows ? [{ id }] : [];
  }

  /**
   * 모델이 채운 목록을 한 번에 넣는다 (`source='ai'`).
   *
   * ⚠️ **중복은 건너뛰며 넣는다.** 유니크 인덱스(city_id, name)에 걸리는 행이
   *    하나라도 있으면 plain insert 는 **배열 전체가 실패한다.** 사람이 두 곳쯤
   *    미리 넣어둔 도시에서 모델이 같은 이름을 내면 나머지 열여덟 곳까지 같이
   *    날아가는데, 그건 "겹치는 것만 빼고 넣기" 보다 명백히 나쁘다.
   *
   * @returns 실제로 들어간 수. 제안한 수와 벌어지면 중복이 많았다는 뜻이다.
   */
  async insertMany(
    cityId: number,
    items: { name: string; area: string | null; nameEn?: string | null; rank: number }[],
  ): Promise<number> {
    if (!items.length) return 0;

    const rows = items.map((item) => ({
      city_id: cityId,
      name: item.name,
      // 카드에는 안 쓴다. 사진을 찾을 때만 쓰는 값이다.
      name_en: item.nameEn ?? null,
      area: item.area,
      // 모델은 사진 주소를 지어낸다. 빈 채로 두고 운영이 나중에 넣는다.
      image_url: null,
      rank: item.rank,
      source: 'ai',
    }));

    const { sql, params } = this.insertSql(rows, 'ignore');
    const saved = await this.execute(sql, params, 'insert ai attractions');
    // 중복으로 건너뛴 행은 0 으로 세어진다 (FOUND_ROWS 를 끈 덕분).
    return saved?.affectedRows ?? 0;
  }

  /**
   * 한 도시의 순서를 통째로 다시 매긴다. 관리 화면의 드래그 정렬용이다.
   *
   * ⚠️ **upsert 가 아니라 건별 update 다.** upsert 로 하면 목록에 없는 칸(name·city_id)이
   *    비어 들어가서 행이 망가진다. 순서만 고치는 게 이 함수의 전부다.
   */
  async reorder(ids: number[]): Promise<number> {
    const now = new Date();
    let moved = 0;
    for (const [rank, id] of ids.entries()) {
      const result = await this.execute(
        'UPDATE attractions SET `rank` = ?, updated_at = ? WHERE id = ?',
        [rank, now, id],
        'reorder attraction',
      );
      if (result?.affectedRows) moved += 1;
    }
    return moved;
  }
}
