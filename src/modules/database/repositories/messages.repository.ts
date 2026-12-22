import { Injectable } from '@nestjs/common';

import { MysqlService } from '../mysql.service';
import { BaseRepository } from './base.repository';

/**
 * 발화에 **무엇으로 답했는가** (0002).
 *
 * 관리 화면이 "많이 실패한 발화" 를 뽑는 기준이다.
 *
 * ⚠️ **값을 늘려도 0002 는 고치지 않는다.** 그 파일은 이미 적용돼서, 주석 한 줄만
 *    고쳐도 체크섬이 달라져 **배포마다 경고가 뜬다**([migrate.ts](../../../migrate.ts)).
 *    경고가 상시로 켜져 있으면 진짜 사고(적용된 DDL 을 고친 경우)를 아무도 안 본다.
 *    칸은 varchar(32) 라 제약이 없으니, 0002 이후 늘어난 값은 여기에 적는다 —
 *
 *      ask_domain  지역만 말해서 무엇을 찾는지 되물었다 ("제주", "일본")
 */
export const MESSAGE_OUTCOMES = [
  'search',
  'fix_dates',
  'route_problem',
  'more',
  'ask_place',
  'ask_city',
  'usage_guide',
  'ask_domain',
  'not_understood',
] as const;
export type MessageOutcome = (typeof MESSAGE_OUTCOMES)[number];

export interface LogMessageInput {
  /**
   * 행 id 를 **호출부가 정한다.** 비우면 여기서 만든다.
   *
   * 노출 기록(recommendations)이 이 id 를 FK 로 물고 있어서, 예전에는 insert 를
   * 기다려 id 를 받아야 다음 단계로 갈 수 있었다. 그 왕복이 카카오 3.5초 예산
   * 안에 있었다 — id 를 미리 정하면 쓰기를 전부 응답 뒤로 밀 수 있다.
   */
  id?: string;
  userId: string | null;
  domain: string;
  utterance: string;
  blockName?: string | null;
  parsedCity?: string | null;
  /** 비우면 search — 0002 전에는 검색만 남았으므로 그 뜻을 이어간다. */
  outcome?: MessageOutcome;
  params?: Record<string, unknown>;
  rawPayload?: unknown;
}

@Injectable()
export class MessagesRepository extends BaseRepository {
  protected readonly tableName = 'messages';

  constructor(db: MysqlService) {
    super(db);
  }

  async log(input: LogMessageInput): Promise<{ id: string } | null> {
    const id = input.id ?? crypto.randomUUID();
    const { sql, params } = this.insertSql([
      {
        id,
        user_id: input.userId,
        domain: input.domain,
        utterance: input.utterance,
        block_name: input.blockName ?? null,
        parsed_city: input.parsedCity ?? null,
        outcome: input.outcome ?? 'search',
        params: input.params ?? {},
        raw_payload: input.rawPayload ?? null,
      },
    ]);
    if (!(await this.execute(sql, params, 'insert message'))) return null;
    if (input.userId) await this.touchUser(input.userId);
    return { id };
  }

  /**
   * 그 사람의 `last_seen_at` · `message_count` 를 올린다. **메시지가 들어간 뒤에만** 부른다.
   *
   * 메시지 한 줄 = 한 번 올림이라, `message_count` 는 그 사람의 `messages` 줄 수와 같다
   * (기존 값은 [0007](../../../../db/mysql/0007_users_activity_backfill.sql) 이 맞춰 놓았다).
   *
   * ⚠️ 실패해도 메시지 기록은 성공으로 둔다. 활동 칸은 통계용 덧붙임이고, 메시지 id 는
   *    노출 기록(recommendations)이 FK 로 기다리고 있다.
   * ⚠️ 응답을 늦추지 않는다 — 이 함수의 호출부(`log`)는 응답 뒤에 돈다.
   */
  private async touchUser(userId: string): Promise<void> {
    await this.execute(
      `UPDATE users
          SET last_seen_at = UTC_TIMESTAMP(3), message_count = message_count + 1
        WHERE id = ?`,
      [userId],
      'touch user',
    );
  }
}
