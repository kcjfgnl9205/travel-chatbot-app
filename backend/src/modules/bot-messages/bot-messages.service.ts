import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';

import {
  BotMessageRow,
  BotMessagesRepository,
} from '../database/repositories/bot-messages.repository';
import { setMessageOverrides } from './catalog';

/** 다른 서버에서 고친 문구가 늦어도 이만큼 뒤에는 반영된다. */
export const RELOAD_EVERY_MS = 60_000;

/**
 * DB 에서 고친 문구를 읽어 카드 함수가 쓰도록 끼운다([catalog.ts](./catalog.ts)).
 *
 * 읽는 때: 시작할 때 · 관리 화면에서 저장·되돌릴 때 · 1분마다.
 *
 * ⚠️ **DB 를 못 읽으면 지금 쓰던 문구를 그대로 둔다.** 기본 문구로 되돌리지 않는다 —
 *    DB 가 1초 흔들렸다고 관리자가 고친 문구가 사라졌다 돌아왔다 하면 안 된다.
 *    처음부터 못 읽었으면 기본 문구로 돈다. 봇이 문구 때문에 멈추는 일은 없다.
 */
@Injectable()
export class BotMessagesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BotMessagesService.name);
  private timer: NodeJS.Timeout | null = null;
  /** 마지막으로 읽은 행. 관리 화면이 "누가 언제 고쳤나" 를 여기서 꺼낸다. */
  private rows = new Map<string, BotMessageRow>();

  constructor(private readonly repo: BotMessagesRepository) {}

  async onModuleInit(): Promise<void> {
    if (!this.repo.enabled) return;
    await this.reload();
    this.timer = setInterval(() => void this.reload(), RELOAD_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** DB 에서 다시 읽는다. 읽었으면 true, 못 읽었으면 false(쓰던 문구 유지). */
  async reload(): Promise<boolean> {
    // DB 없이 도는 서버(로컬·테스트)는 늘 기본 문구다. 경고를 찍을 일이 아니다.
    if (!this.repo.enabled) return false;
    const rows = await this.repo.all();
    if (!rows) {
      this.logger.warn('bot messages reload failed — 쓰던 문구를 유지한다');
      return false;
    }
    const dropped = setMessageOverrides(rows.map((r) => ({ key: r.message_key, text: r.text })));
    if (dropped.length) {
      // 목록에서 빠졌거나 검사를 못 통과하는 행. 지우지 않는다 — 사람이 쓴 문구다.
      this.logger.warn(`bot messages ignored (기본 문구 사용) keys=${dropped.join(',')}`);
    }
    this.rows = new Map(rows.map((r) => [r.message_key, r]));
    return true;
  }

  /** 그 문구를 마지막으로 고친 기록. 고친 적 없으면 undefined. */
  rowOf(key: string): BotMessageRow | undefined {
    return this.rows.get(key);
  }
}
