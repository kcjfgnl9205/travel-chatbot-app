import { Injectable } from '@nestjs/common';

import { V2Db } from './v2-db.service';

export interface TestRunTurn {
  utterance: string;
  reply_text: string;
  place_ids: number[] | null;
}

/**
 * 관리 화면 발화 테스트 기록 (`v2_test_sessions` · `v2_test_runs`).
 * 카카오 대화(`v2_chat_*`)와 섞지 않는다.
 */
@Injectable()
export class V2TestRunsRepository {
  constructor(private readonly db: V2Db) {}

  async createSession(title: string | null, createdBy: string | null): Promise<number> {
    const result = await this.db.execute('INSERT INTO v2_test_sessions (title, created_by) VALUES (?, ?)', [
      title,
      createdBy,
    ]);
    return Number(result.insertId);
  }

  async sessionExists(id: number): Promise<boolean> {
    return Boolean(await this.db.one('SELECT id FROM v2_test_sessions WHERE id = ?', [id]));
  }

  /** 세션의 최근 발화, **오래된 것부터**. 다음 발화의 "이전 대화" 가 된다. */
  async recentTurns(sessionId: number, limit: number): Promise<TestRunTurn[]> {
    const rows = await this.db.select<TestRunTurn>(
      `SELECT utterance, reply_text, place_ids FROM v2_test_runs
        WHERE session_id = ? ORDER BY id DESC LIMIT ?`,
      [sessionId, limit],
    );
    return rows.reverse();
  }

  async insertRun(run: {
    sessionId: number;
    utterance: string;
    intent: string | null;
    parsedQuery: unknown;
    replyText: string;
    placeIds: number[] | null;
    trace: unknown;
    response: unknown;
    analyzeMs: number | null;
    searchMs: number | null;
    totalMs: number;
    error: string | null;
    createdBy: string | null;
  }): Promise<number> {
    const json = (v: unknown) => (v === undefined || v === null ? null : JSON.stringify(v));
    const result = await this.db.execute(
      `INSERT INTO v2_test_runs
         (session_id, utterance, intent, parsed_query, reply_text, place_ids, trace, response,
          analyze_ms, search_ms, total_ms, error, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        run.sessionId, run.utterance, run.intent, json(run.parsedQuery), run.replyText,
        run.placeIds?.length ? JSON.stringify(run.placeIds) : null, json(run.trace), JSON.stringify(run.response),
        run.analyzeMs, run.searchMs, run.totalMs, run.error, run.createdBy,
      ],
    );
    await this.db.execute('UPDATE v2_test_sessions SET last_active_at = UTC_TIMESTAMP(3) WHERE id = ?', [
      run.sessionId,
    ]);
    return Number(result.insertId);
  }
}
