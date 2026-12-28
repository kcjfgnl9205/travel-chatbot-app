import { Injectable } from '@nestjs/common';
import { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

import { MysqlService } from '../../database/mysql.service';

/**
 * v2 테이블 접근. v1 `BaseRepository` 와 **다르게 실패를 예외로 올린다.**
 *
 * v1 은 "로깅 실패가 답을 막으면 안 된다" 는 이유로 실패를 null 로 삼킨다. v2 는
 * 추천 자체가 DB 에서 나오므로 실패를 삼키면 "결과 없음" 과 구별이 안 된다 —
 * 관리 화면은 중복·외래키 오류를 400/409 로 알려줘야 하고(`V2DbExceptionFilter`),
 * 카카오 입구는 실패를 잡아 안내 문구를 보낸다(`V2ChatService`).
 */
@Injectable()
export class V2Db {
  constructor(private readonly mysql: MysqlService) {}

  get enabled(): boolean {
    return this.mysql.enabled;
  }

  async select<T>(sql: string, params: unknown[] = []): Promise<T[]> {
    const [rows] = await this.pool().query<(T & RowDataPacket)[]>(sql, params);
    return rows;
  }

  async one<T>(sql: string, params: unknown[] = []): Promise<T | undefined> {
    return (await this.select<T>(sql, params))[0];
  }

  async execute(sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
    const [result] = await this.pool().query<ResultSetHeader>(sql, params);
    return result;
  }

  /** 여러 문장을 한 트랜잭션으로. 콜백이 던지면 되돌리고 그 예외를 그대로 올린다. */
  async transaction<T>(fn: (tx: V2Tx) => Promise<T>): Promise<T> {
    const conn: PoolConnection = await this.pool().getConnection();
    try {
      await conn.beginTransaction();
      const tx: V2Tx = {
        select: async <R>(sql: string, params: unknown[] = []) =>
          (await conn.query<(R & RowDataPacket)[]>(sql, params))[0],
        execute: async (sql, params = []) => (await conn.query<ResultSetHeader>(sql, params))[0],
      };
      const result = await fn(tx);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback().catch(() => undefined);
      throw err;
    } finally {
      conn.release();
    }
  }

  private pool(): Pool {
    const pool = this.mysql.getPool();
    if (!pool) throw new V2DbUnavailableError();
    return pool;
  }
}

export interface V2Tx {
  select<T>(sql: string, params?: unknown[]): Promise<T[]>;
  execute(sql: string, params?: unknown[]): Promise<ResultSetHeader>;
}

/** 접속 정보가 없거나 풀을 못 만들었다. 관리 API 는 503, 카카오는 안내 문구. */
export class V2DbUnavailableError extends Error {
  constructor() {
    super('DB 를 쓸 수 없다 (MYSQL_HOST 가 비었거나 접속에 실패했다)');
  }
}

/** mysql2 오류의 코드. 아니면 null. */
export function mysqlCodeOf(err: unknown): string | null {
  const code = (err as { code?: unknown })?.code;
  return typeof code === 'string' && code.startsWith('ER_') ? code : null;
}

/** 식별자 인용. 예약어 칸(`position`, `level` 등)이 있어서 전부 감싼다. */
export const q = (name: string): string => `\`${name.replace(/`/g, '``')}\``;
