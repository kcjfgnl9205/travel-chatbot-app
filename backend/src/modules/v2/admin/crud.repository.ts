import { Injectable } from '@nestjs/common';

import { V2Db, q } from '../db/v2-db.service';
import { ResourceDef } from './resource';

/** `?key=값` 하나. 값은 이미 DB 값으로 바뀌어 있다. */
export type Filters = Record<string, unknown>;

/** 가리키는 표의 값으로 거르기 — `column` 이 가리키는 행의 `where` 가 `value` 인 것만. */
export interface RefFilter {
  column: string;
  table: string;
  match: string;
  where: string;
  value: unknown;
}

/**
 * 표 정의(`ResourceDef`) 하나로 도는 SQL. 식별자는 정의에서만 오고(사람 입력이 아니다),
 * 값은 전부 자리표시자(`?`)로 넘긴다.
 */
@Injectable()
export class V2CrudRepository {
  constructor(private readonly db: V2Db) {}

  async list(
    def: ResourceDef,
    opts: {
      filters: Filters;
      notNull?: string[];
      refs?: RefFilter[];
      q?: string;
      sort: string;
      limit: number;
      offset: number;
    },
  ): Promise<{ total: number; rows: Record<string, unknown>[] }> {
    const where: string[] = [];
    const params: unknown[] = [];
    for (const [column, value] of Object.entries(opts.filters)) {
      if (value === null) where.push(`${q(column)} IS NULL`);
      else {
        where.push(`${q(column)} = ?`);
        params.push(value);
      }
    }
    for (const column of opts.notNull ?? []) where.push(`${q(column)} IS NOT NULL`);
    for (const ref of opts.refs ?? []) {
      where.push(`${q(ref.column)} IN (SELECT ${q(ref.match)} FROM ${q(ref.table)} WHERE ${q(ref.where)} = ?)`);
      params.push(ref.value);
    }
    if (opts.q && def.search?.length) {
      where.push(`(${def.search.map((c) => `${q(c)} LIKE ?`).join(' OR ')})`);
      for (let i = 0; i < def.search.length; i += 1) params.push(`${escapeLike(opts.q)}%`);
    }
    const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const [count, rows] = await Promise.all([
      this.db.one<{ n: number }>(`SELECT COUNT(*) AS n FROM ${q(def.table)} ${clause}`, params),
      this.db.select<Record<string, unknown>>(
        `SELECT ${columnsOf(def)} FROM ${q(def.table)} ${clause} ORDER BY ${opts.sort} LIMIT ? OFFSET ?`,
        [...params, opts.limit, opts.offset],
      ),
    ]);
    return { total: Number(count?.n ?? 0), rows };
  }

  async get(def: ResourceDef, id: unknown): Promise<Record<string, unknown> | undefined> {
    return this.db.one(
      `SELECT ${columnsOf(def)} FROM ${q(def.table)} WHERE ${q(pkOf(def))} = ?`,
      [id],
    );
  }

  /** 넣고 기본 키를 돌려준다. 자동 증가면 새 id, 아니면 넣은 값. */
  async insert(def: ResourceDef, values: Record<string, unknown>): Promise<unknown> {
    const columns = Object.keys(values);
    const result = await this.db.execute(
      `INSERT INTO ${q(def.table)} (${columns.map(q).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
      columns.map((c) => values[c]),
    );
    const pk = pkOf(def);
    return pk in values ? values[pk] : result.insertId;
  }

  /** 고친 행 수. 0 이면 없는 id 다. */
  async update(def: ResourceDef, id: unknown, values: Record<string, unknown>): Promise<number> {
    const columns = Object.keys(values);
    const result = await this.db.execute(
      `UPDATE ${q(def.table)} SET ${columns.map((c) => `${q(c)} = ?`).join(', ')} WHERE ${q(pkOf(def))} = ?`,
      [...columns.map((c) => values[c]), id],
    );
    // ⚠️ affectedRows 를 본다. changedRows 는 같은 값으로 덮으면 0 이라 "없는 id" 와 헷갈린다.
    return result.affectedRows;
  }

  async remove(def: ResourceDef, id: unknown): Promise<number> {
    const result = await this.db.execute(`DELETE FROM ${q(def.table)} WHERE ${q(pkOf(def))} = ?`, [id]);
    return result.affectedRows;
  }

  /** `column = value` 인 다른 행이 있는가 (`except` 는 자기 자신). */
  async taken(def: ResourceDef, column: string, value: unknown, except?: unknown): Promise<boolean> {
    const pk = pkOf(def);
    const row = await this.db.one<{ n: number }>(
      `SELECT COUNT(*) AS n FROM ${q(def.table)} WHERE ${q(column)} = ?${except === undefined ? '' : ` AND ${q(pk)} <> ?`}`,
      except === undefined ? [value] : [value, except],
    );
    return Number(row?.n ?? 0) > 0;
  }
}

/**
 * SELECT 할 칸. 이름 칸(`lookup`)은 그 자리에서 다른 표를 한 번 찾는 서브쿼리다 —
 * JOIN 이 아니라서 WHERE·ORDER BY 의 칸 이름이 겹칠 일이 없고, 가리키는 행이 없으면 null.
 */
function columnsOf(def: ResourceDef): string {
  const self = q(def.table);
  return def.columns
    .map((c) =>
      c.lookup
        ? `(SELECT j.${q(c.lookup.pick)} FROM ${q(c.lookup.table)} j WHERE j.${q(c.lookup.match)} = ${self}.${q(c.lookup.from)} LIMIT 1) AS ${q(c.column)}`
        : `${self}.${q(c.column)}`,
    )
    .join(', ');
}

function pkOf(def: ResourceDef): string {
  if (!def.pk) throw new Error(`${def.table} 은 기본 키 하나로 찾을 수 없다`);
  return def.pk;
}

/** LIKE 의 `%`·`_`·`\` 를 글자 그대로 찾게 한다. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
