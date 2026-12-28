import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { DbTime } from '../rows.types';
import { BaseRepository } from './base.repository';

export interface BotMessageRow {
  message_key: string;
  text: string;
  updated_by: string | null;
  updated_at: DbTime;
}

/**
 * 관리 화면에서 고친 봇 문구(0008). **고친 것만** 있다 — 기본 문구는 코드에 있다
 * ([catalog.ts](../../bot-messages/catalog.ts)).
 */
@Injectable()
export class BotMessagesRepository extends BaseRepository {
  protected readonly tableName = 'bot_messages';

  constructor(db: MysqlService) {
    super(db);
  }

  /** 고친 문구 전부. DB 를 못 쓰면 null. */
  all(): Promise<BotMessageRow[] | null> {
    return this.select<BotMessageRow>(
      'SELECT message_key, text, updated_by, updated_at FROM bot_messages ORDER BY message_key',
      [],
      'bot messages',
    );
  }

  /** 고친 문구를 저장한다. 성공하면 true, DB 를 못 쓰면 null. */
  async save(key: string, text: string, by: string | null): Promise<true | null> {
    const ok = await this.execute(
      `INSERT INTO bot_messages (message_key, text, updated_by, updated_at)
       VALUES (?, ?, ?, UTC_TIMESTAMP(3)) AS new
       ON DUPLICATE KEY UPDATE text = new.text, updated_by = new.updated_by, updated_at = new.updated_at`,
      [key, text, by],
      'save bot message',
    );
    return ok ? true : null;
  }

  /** 고친 문구를 지운다(= 기본 문구로). 없던 키도 성공이다. DB 를 못 쓰면 null. */
  async remove(key: string): Promise<true | null> {
    const ok = await this.execute('DELETE FROM bot_messages WHERE message_key = ?', [key], 'remove bot message');
    return ok ? true : null;
  }
}
