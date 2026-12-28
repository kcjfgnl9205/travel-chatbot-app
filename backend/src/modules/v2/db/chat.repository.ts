import { Injectable } from '@nestjs/common';

import { V2Db } from './v2-db.service';

export interface ChatMessageRow {
  id: number;
  role: 'USER' | 'ASSISTANT';
  content: string;
  place_ids: number[] | null;
}

/** 대화 저장과 최근 대화 조회 (DESIGN.md 7장 "대화 저장"). */
@Injectable()
export class V2ChatRepository {
  constructor(private readonly db: V2Db) {}

  /**
   * 이어지는 대화를 찾는다. 마지막 메시지에서 `idleMinutes` 안이면 그 대화다.
   *
   * 사용자를 모르면(users 등록 실패) 이어 붙일 수 없으므로 늘 새 대화다.
   */
  async activeSession(userId: string | null, idleMinutes: number): Promise<number | null> {
    if (!userId) return null;
    const row = await this.db.one<{ id: number }>(
      `SELECT id FROM v2_chat_sessions
        WHERE user_id = ? AND last_active_at >= UTC_TIMESTAMP(3) - INTERVAL ? MINUTE
        ORDER BY last_active_at DESC, id DESC LIMIT 1`,
      [userId, idleMinutes],
    );
    return row ? Number(row.id) : null;
  }

  async createSession(userId: string | null): Promise<number> {
    const result = await this.db.execute('INSERT INTO v2_chat_sessions (user_id) VALUES (?)', [userId]);
    return Number(result.insertId);
  }

  async addMessage(m: {
    sessionId: number;
    role: 'USER' | 'ASSISTANT';
    content: string;
    rewrittenQuery?: string | null;
    parsedQuery?: unknown;
    placeIds?: number[] | null;
  }): Promise<number> {
    const result = await this.db.execute(
      `INSERT INTO v2_chat_messages (session_id, role, content, rewritten_query, parsed_query, place_ids)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        m.sessionId,
        m.role,
        m.content,
        m.rewrittenQuery ?? null,
        m.parsedQuery === undefined || m.parsedQuery === null ? null : JSON.stringify(m.parsedQuery),
        m.placeIds?.length ? JSON.stringify(m.placeIds) : null,
      ],
    );
    await this.db.execute('UPDATE v2_chat_sessions SET last_active_at = UTC_TIMESTAMP(3) WHERE id = ?', [m.sessionId]);
    return Number(result.insertId);
  }

  /**
   * v1 `users` 의 `last_seen_at` · `message_count` 를 올린다 (v1 MessagesRepository.touchUser 와 같다).
   * 관리 화면 사용자 목록이 이 값으로 정렬한다. 사용자 발화 한 번에 한 번 부른다.
   *
   * ⚠️ 그래서 `message_count` 는 이제 v1 `messages` 줄 수 + v2 USER 메시지 수다.
   */
  async touchUser(userId: string): Promise<void> {
    await this.db.execute(
      'UPDATE users SET last_seen_at = UTC_TIMESTAMP(3), message_count = message_count + 1 WHERE id = ?',
      [userId],
    );
  }

  /** 최근 메시지, **오래된 것부터** (LLM 에 보내는 순서). */
  async recent(sessionId: number, limit = 6): Promise<ChatMessageRow[]> {
    const rows = await this.db.select<ChatMessageRow>(
      `SELECT id, role, content, place_ids FROM v2_chat_messages
        WHERE session_id = ? ORDER BY id DESC LIMIT ?`,
      [sessionId, limit],
    );
    return rows.reverse();
  }
}
