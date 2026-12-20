import { Injectable } from '@nestjs/common';

import { Place, PlaceDraft, PlaceKind } from '../../places/places.types';
import { MysqlService } from '../mysql.service';
import { DbTime, PlaceRow } from '../rows.types';
import { escapeLike } from './analytics.repository';
import { BaseRepository, Param } from './base.repository';

/** 관리 화면 "도시 관리" 한 줄. */
export interface AdminPlaceRow {
  id: number;
  canonical_name: string;
  slug: string;
  kind: PlaceRow['kind'];
  country_code: string | null;
  iata: string | null;
  parent_id: number | null;
  parent_name: string | null;
  attractions: number;
  created_at: DbTime;
}

export interface AdminPlaceFilter {
  /** 이름·슬러그에 들어간 글자 */
  q?: string;
  /** undefined 면 안 거르고, null 이면 나라를 모르는 곳만 */
  countryCode?: string | null;
  kind?: PlaceRow['kind'];
  /** 도시 사전에 있는가. 사전 슬러그 목록은 코드에 있어서 밖에서 받는다. */
  dictionary?: { slugs: string[]; inside: boolean };
}

/**
 * 지역 마스터.
 *
 * **미리 채우지 않는다.** 질의를 받을 때마다 모르는 지역을 등록하며 자란다.
 * 그래서 upsert 가 기본이다 — 두 요청이 같은 지역을 동시에 등록하려 할 수 있고,
 * 그때 한쪽이 에러로 죽으면 사용자는 이유 없이 빈손이 된다.
 */
@Injectable()
export class PlacesRepository extends BaseRepository {
  protected readonly tableName = 'places';

  constructor(db: MysqlService) {
    super(db);
  }

  async findById(id: number): Promise<Place | null> {
    const row = await this.selectOne<PlaceRow>(
      `SELECT ${COLUMNS} FROM places WHERE id = ? LIMIT 1`,
      [id],
      'select place',
    );
    return row ? toPlace(row) : null;
  }

  /**
   * 이 지역에 매달린 하위 지역. 나라의 도시 목록이 여기서 나온다.
   *
   * **인기 순서(rank)로 정렬한다.** 등록 순으로 주면 나중에 목록을 고쳤을 때 순서가
   * 뒤섞이고, 카드 맨 위에 엉뚱한 도시가 온다.
   */
  async childrenOf(parentId: number, kind: PlaceKind): Promise<Place[]> {
    // MySQL 은 오름차순에서 NULL 을 앞에 둔다. Postgres 의 nulls last 와 맞추려고 먼저 가른다.
    const rows = await this.select<PlaceRow>(
      `SELECT ${COLUMNS} FROM places
        WHERE parent_id = ? AND kind = ?
        ORDER BY \`rank\` IS NULL, \`rank\`, id`,
      [parentId, kind],
      'select child places',
    );
    return (rows ?? []).map(toPlace);
  }

  /**
   * 도시를 나라에 매단다. 순서와 한 줄 설명도 같이 채운다.
   *
   * 부모가 이미 있으면 건드리지 않는다 — 도톤보리(오사카 소속)를 나라 밑으로 끌어올리면
   * "도톤보리 주변" 이라는 정보가 사라진다.
   */
  async attachCity(
    placeId: number,
    parentId: number,
    rank: number,
    blurb: string | null,
  ): Promise<void> {
    await this.execute(
      'UPDATE places SET parent_id = ?, `rank` = ?, blurb = ? WHERE id = ? AND parent_id IS NULL',
      [parentId, rank, blurb, placeId],
      'attach city to country',
    );
  }

  /**
   * 이미 매달린 도시의 순서·설명만 고친다.
   *
   * attachCity 는 부모가 없는 행만 건드린다(도톤보리를 나라 밑으로 끌어올리지 않으려고).
   * 그래서 이미 나라에 붙어 있던 도시는 rank·blurb 가 영영 비어 있었고, 카드에 설명
   * 없는 줄이 나갔다.
   */
  async updateCityMeta(placeId: number, rank: number, blurb: string | null): Promise<void> {
    await this.execute(
      'UPDATE places SET `rank` = ?, blurb = ? WHERE id = ?',
      [rank, blurb, placeId],
      'update city meta',
    );
  }

  /** 실제로 DB 에 들어간 도시 수. 씨앗이 정말 심겼는지 보는 데 쓴다. */
  async countCities(): Promise<number | null> {
    const row = await this.selectOne<{ n: number }>(
      "SELECT COUNT(*) AS n FROM places WHERE kind = 'city'",
      [],
      'count cities',
    );
    return row ? Number(row.n) : null;
  }

  // ------------------------------------------------------------ 관리 화면
  /** 지역 목록 (관리 화면 "도시 관리"). 이름 → id 순. 관광지 수와 부모 이름이 붙는다. */
  async adminList(
    filter: AdminPlaceFilter,
    slice: { limit: number; offset: number },
  ): Promise<{ total: number; rows: AdminPlaceRow[] } | null> {
    const where: string[] = [];
    const params: Param[] = [];
    if (filter.q) {
      const like = `%${escapeLike(filter.q)}%`;
      where.push('(p.canonical_name LIKE ? OR p.slug LIKE ?)');
      params.push(like, like);
    }
    if (filter.countryCode === null) where.push('p.country_code IS NULL');
    else if (filter.countryCode !== undefined) {
      where.push('p.country_code = ?');
      params.push(filter.countryCode);
    }
    if (filter.kind) {
      where.push('p.kind = ?');
      params.push(filter.kind);
    }
    if (filter.dictionary) {
      // 사전은 도시만 담는다. "사전 밖" 은 사전 슬러그가 아니거나 도시가 아닌 곳이다.
      const slugs = filter.dictionary.slugs.length ? filter.dictionary.slugs : [''];
      where.push(
        filter.dictionary.inside
          ? "(p.kind = 'city' AND p.slug IN (?))"
          : "NOT (p.kind = 'city' AND p.slug IN (?))",
      );
      params.push(slugs);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [total, rows] = await Promise.all([
      this.selectOne<{ n: number }>(`SELECT COUNT(*) AS n FROM places p ${clause}`, params, 'admin places count'),
      this.select<AdminPlaceRow>(
        `SELECT p.id, p.canonical_name, p.slug, p.kind, p.country_code, p.iata, p.parent_id,
                pp.canonical_name AS parent_name, p.created_at,
                (SELECT COUNT(*) FROM attractions a WHERE a.city_id = p.id) AS attractions
           FROM places p LEFT JOIN places pp ON pp.id = p.parent_id
           ${clause}
          ORDER BY p.canonical_name, p.id
          LIMIT ? OFFSET ?`,
        [...params, slice.limit, slice.offset],
        'admin places',
      ),
    ]);
    if (!total || !rows) return null;
    return { total: total.n, rows };
  }

  async adminFind(id: number): Promise<AdminPlaceRow | undefined | null> {
    const rows = await this.select<AdminPlaceRow>(
      `SELECT p.id, p.canonical_name, p.slug, p.kind, p.country_code, p.iata, p.parent_id,
              pp.canonical_name AS parent_name, p.created_at,
              (SELECT COUNT(*) FROM attractions a WHERE a.city_id = p.id) AS attractions
         FROM places p LEFT JOIN places pp ON pp.id = p.parent_id
        WHERE p.id = ?`,
      [id],
      'admin place',
    );
    return rows === null ? null : rows[0];
  }

  /** 나라만 고친다. 고친 행 수(0 이면 없는 id), DB 실패면 null. */
  async setCountry(id: number, countryCode: string | null): Promise<number | null> {
    const result = await this.execute(
      'UPDATE places SET country_code = ? WHERE id = ?',
      [countryCode, id],
      'set place country',
    );
    return result ? result.affectedRows : null;
  }

  /** (slug, kind) 가 같으면 같은 지역으로 본다. 있으면 그 행을, 없으면 새 행을 준다. */
  async upsert(draft: PlaceDraft): Promise<Place | null> {
    const { sql, params } = this.insertSql(
      [
        {
          canonical_name: draft.canonicalName,
          slug: draft.slug,
          country_code: draft.countryCode,
          kind: draft.kind,
          iata: draft.iata,
          parent_id: draft.parentId,
        },
      ],
      // ⚠️ 나라는 비어 있을 때만 채운다. 관리 화면에서 고친 나라가 같은 도시를 다시
      //    등록하는 순간(사전·모델 경로) 지워지면 안 된다 — 사람이 고친 값이 이긴다.
      { update: ['canonical_name', 'iata', 'parent_id'], fill: ['country_code'] },
    );
    if (!(await this.execute(sql, params, 'upsert place'))) return null;

    // RETURNING 이 없어서 다시 읽는다. (slug, kind) 유니크라 한 행이다.
    const row = await this.selectOne<PlaceRow>(
      `SELECT ${COLUMNS} FROM places WHERE slug = ? AND kind = ? LIMIT 1`,
      [draft.slug, draft.kind],
      'select upserted place',
    );
    return row ? toPlace(row) : null;
  }
}

/** 별칭 → 지역. 이 테이블이 곧 캐시 적중률이다. */
@Injectable()
export class PlaceAliasesRepository extends BaseRepository {
  protected readonly tableName = 'place_aliases';

  constructor(db: MysqlService) {
    super(db);
  }

  async placeIdOf(alias: string): Promise<number | null> {
    const row = await this.selectOne<{ place_id: number }>(
      'SELECT place_id FROM place_aliases WHERE alias = ? LIMIT 1',
      [alias],
      'select place alias',
    );
    const id = Number(row?.place_id);
    return Number.isFinite(id) ? id : null;
  }

  /** 이미 있으면 그대로 둔다 — 먼저 등록된 쪽이 정답이다. */
  async link(alias: string, placeId: number): Promise<void> {
    const { sql, params } = this.insertSql([{ alias, place_id: placeId }], 'ignore');
    await this.execute(sql, params, 'insert place alias');
  }
}

const COLUMNS = 'id, canonical_name, slug, country_code, kind, iata, parent_id, `rank`, blurb';

function toPlace(row: PlaceRow): Place {
  return {
    id: Number(row.id),
    canonicalName: String(row.canonical_name ?? ''),
    slug: String(row.slug ?? ''),
    countryCode: row.country_code ?? null,
    kind: (row.kind ?? 'city'),
    iata: row.iata ?? null,
    parentId: row.parent_id == null ? null : Number(row.parent_id),
    rank: row.rank == null ? null : Number(row.rank),
    blurb: row.blurb ?? null,
  };
}
