import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';

import { ChatTurn } from '../ai/query.types';
import { V2TestRunsRepository } from '../db/test-runs.repository';
import { V2AnswerService } from '../kakao/answer.service';
import { IssuedLink } from '../links/outbound-link.service';
import { seoulToday } from '../recommend/dates';
import { V2MetaService } from '../recommend/meta.service';
import { HISTORY_SIZE } from '../kakao/chat.service';

/** 발화 길이 상한. 카카오 발화는 이보다 길게 오지 않는다. */
export const MAX_UTTERANCE = 1000;

export interface TestRunInput {
  utterance: string;
  sessionId: number | null;
  title: string | null;
}

/**
 * 관리 화면 발화 테스트. 카카오와 **같은 분석·검색·카드 코드**(`V2AnswerService`)를 타고,
 * 결과와 과정을 `v2_test_runs` 에 남긴다.
 *
 * 카카오 쪽 기록에는 아무것도 남기지 않는다 — 대화(`v2_chat_*`), 링크(`v2_outbound_links`),
 * 항공권 검색(`v2_flight_searches`), 사용자 활동(`users`). 그래서 카드의 링크는
 * `/v2/r/{clickId}` 가 아니라 원래 주소다 (눌러서 어디로 가는지 바로 볼 수 있다).
 */
@Injectable()
export class V2TestRunsService {
  constructor(
    private readonly repo: V2TestRunsRepository,
    private readonly meta: V2MetaService,
    private readonly answers: V2AnswerService,
  ) {}

  async run(input: TestRunInput, actor: string | null, now = new Date()): Promise<number> {
    const started = Date.now();
    let sessionId = input.sessionId;
    if (sessionId !== null) {
      if (!(await this.repo.sessionExists(sessionId))) throw new NotFoundException(`없는 세션: ${sessionId}`);
    } else {
      sessionId = await this.repo.createSession(input.title ?? input.utterance.slice(0, 100), actor);
    }

    // 카카오와 같은 수의 이전 대화 (발화 하나 = USER + ASSISTANT 두 줄).
    const turns = await this.repo.recentTurns(sessionId, HISTORY_SIZE / 2);
    const history: ChatTurn[] = turns.flatMap((r) => [
      { role: 'USER' as const, content: r.utterance },
      { role: 'ASSISTANT' as const, content: r.reply_text },
    ]);
    const [meta, recentPlaces] = await Promise.all([
      this.meta.get(),
      this.answers.recentPlacesOf(turns.map((r) => ({ role: 'ASSISTANT', place_ids: r.place_ids }))),
    ]);
    const today = seoulToday(now);

    const analysis = await this.answers.analyze({ utterance: input.utterance, today, history, recentPlaces, meta });
    const searchStarted = Date.now();
    const reply = await this.answers.reply(analysis.parsed, {
      meta,
      today,
      now,
      userId: null,
      utterance: input.utterance,
      botName: null,
      record: false,
    });
    const links: IssuedLink[] = (reply.links ?? []).map((l) => ({ ...l, clickId: '', url: l.sourceUrl }));
    const response = reply.render(links);
    const searchMs = Date.now() - searchStarted;

    return this.repo.insertRun({
      sessionId,
      utterance: input.utterance,
      intent: analysis.parsed?.intent ?? null,
      parsedQuery: analysis.parsed,
      replyText: reply.text,
      placeIds: reply.placeIds ?? null,
      trace: { ...reply.trace, history, recentPlaces, links: reply.links ?? [] },
      response,
      analyzeMs: analysis.ms,
      searchMs,
      totalMs: Date.now() - started,
      error: analysis.error,
      createdBy: actor,
    });
  }
}

/** 본문 → 입력. 틀리면 칸마다 이유를 담아 400. */
export function parseTestRunBody(body: unknown): TestRunInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new BadRequestException('본문은 JSON 객체여야 한다');
  const b = body as Record<string, unknown>;
  const problems: string[] = [];
  for (const key of Object.keys(b)) {
    if (!['utterance', 'sessionId', 'title'].includes(key)) problems.push(`${key}: 모르는 칸이다`);
  }
  const utterance = typeof b.utterance === 'string' ? b.utterance.trim() : '';
  if (!utterance) problems.push('utterance: 비어 있을 수 없다');
  else if (utterance.length > MAX_UTTERANCE) problems.push(`utterance: ${MAX_UTTERANCE}자를 넘는다`);
  const sessionId = b.sessionId ?? null;
  if (sessionId !== null && !(typeof sessionId === 'number' && Number.isInteger(sessionId) && sessionId > 0)) {
    problems.push('sessionId: 양의 정수여야 한다');
  }
  const title = b.title ?? null;
  if (title !== null && (typeof title !== 'string' || title.trim().length > 100)) {
    problems.push('title: 100자 이하 문자열이어야 한다');
  }
  if (problems.length) throw new BadRequestException(problems);
  return {
    utterance,
    sessionId: sessionId as number | null,
    title: typeof title === 'string' && title.trim() ? title.trim() : null,
  };
}
