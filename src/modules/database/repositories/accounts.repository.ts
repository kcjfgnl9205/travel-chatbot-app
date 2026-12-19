import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { DbTime } from '../rows.types';
import { BaseRepository } from './base.repository';

export type AccountRole = 'user' | 'admin';

export interface AccountRow {
  id: string;
  email: string;
  password_hash: string;
  role: AccountRole;
  created_at: DbTime;
  last_login_at: DbTime | null;
}

/** 관리 화면 계정 (0004). 카카오 사용자(`users`)와 다른 테이블이다. */
@Injectable()
export class AccountsRepository extends BaseRepository {
  protected readonly tableName = 'accounts';

  constructor(db: MysqlService) {
    super(db);
  }

  /**
   * 만든다. 같은 이메일이 있으면 `'duplicate'`, DB 를 못 쓰면 null.
   *
   * ⚠️ 중복을 미리 조회하지 않고 유니크 인덱스에 맡긴다. 조회 → 삽입 사이에 같은 이메일이
   *    끼어들 수 있어서, 어차피 인덱스가 최종 판정이다.
   */
  async create(email: string, passwordHash: string): Promise<AccountRow | 'duplicate' | null> {
    const id = crypto.randomUUID();
    const pool = this.pool();
    if (!pool) return null;
    try {
      await pool.query('INSERT INTO accounts (id, email, password_hash) VALUES (?, ?, ?)', [
        id,
        email,
        passwordHash,
      ]);
    } catch (err) {
      if ((err as { code?: string })?.code === 'ER_DUP_ENTRY') return 'duplicate';
      this.logger.warn(`mysql insert account failed: ${(err as Error)?.message ?? err}`);
      return null;
    }
    return (await this.findById(id)) ?? null;
  }

  /** 없으면 undefined, DB 를 못 쓰면 null. */
  async findByEmail(email: string): Promise<AccountRow | undefined | null> {
    const rows = await this.select<AccountRow>('SELECT * FROM accounts WHERE email = ?', [email], 'find account');
    return rows === null ? null : rows[0];
  }

  /** 없으면 undefined, DB 를 못 쓰면 null. */
  async findById(id: string): Promise<AccountRow | undefined | null> {
    const rows = await this.select<AccountRow>('SELECT * FROM accounts WHERE id = ?', [id], 'find account');
    return rows === null ? null : rows[0];
  }

  async touchLogin(id: string): Promise<void> {
    await this.execute(
      'UPDATE accounts SET last_login_at = UTC_TIMESTAMP(3) WHERE id = ?',
      [id],
      'touch login',
    );
  }
}
