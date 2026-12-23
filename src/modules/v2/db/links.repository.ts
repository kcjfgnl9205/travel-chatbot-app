import { Injectable } from '@nestjs/common';

import { BaseRepository } from '../../database/repositories/base.repository';
import { MysqlService } from '../../database/mysql.service';
import { AffiliateLinkRow } from '../../database/rows.types';
import { V2Db } from './v2-db.service';

export interface OutboundLinkInput {
  clickId: string;
  userId: string | null;
  messageId: number | null;
  kind: 'BOOKING' | 'FLIGHT' | 'MAP' | 'OFFICIAL';
  placeId: number | null;
  flightSearchId: number | null;
  merchant: string | null;
  position: number;
  sourceUrl: string;
  identityUrl: string | null;
}

export interface ClickedLink {
  click_id: string;
  kind: OutboundLinkInput['kind'];
  merchant: string | null;
  source_url: string;
  identity_url: string | null;
  click_count: number;
}

/** 응답에 넣은 링크와 클릭 (DESIGN.md 13장). */
@Injectable()
export class V2OutboundLinksRepository {
  constructor(private readonly db: V2Db) {}

  async insertMany(links: OutboundLinkInput[]): Promise<void> {
    if (!links.length) return;
    await this.db.execute(
      `INSERT INTO v2_outbound_links
         (click_id, user_id, message_id, kind, place_id, flight_search_id, merchant, position, source_url, identity_url)
       VALUES ?`,
      [
        links.map((l) => [
          l.clickId, l.userId, l.messageId, l.kind, l.placeId, l.flightSearchId,
          l.merchant, l.position, l.sourceUrl, l.identityUrl,
        ]),
      ],
    );
  }

  /**
   * 클릭 한 번을 세고 그 줄을 돌려준다. 없는 clickId 면 undefined.
   *
   * UPDATE 가 잡은 행 잠금이 커밋까지 가므로 동시에 눌러도 숫자가 섞이지 않는다.
   */
  async registerClick(clickId: string): Promise<ClickedLink | undefined> {
    return this.db.transaction(async (tx) => {
      const result = await tx.execute(
        `UPDATE v2_outbound_links
            SET click_count = click_count + 1,
                first_clicked_at = COALESCE(first_clicked_at, UTC_TIMESTAMP(3)),
                last_clicked_at = UTC_TIMESTAMP(3)
          WHERE click_id = ?`,
        [clickId],
      );
      if (!result.affectedRows) return undefined;
      const [row] = await tx.select<ClickedLink>(
        `SELECT click_id, kind, merchant, source_url, identity_url, click_count
           FROM v2_outbound_links WHERE click_id = ?`,
        [clickId],
      );
      return row;
    });
  }

  /** 실제로 보낸 주소와 쓴 커미션 링크. */
  async recordTarget(clickId: string, targetUrl: string, affiliateLinkId: number | null): Promise<void> {
    await this.db.execute(
      `UPDATE v2_outbound_links
          SET target_url = ?, affiliate_link_id = COALESCE(?, affiliate_link_id)
        WHERE click_id = ?`,
      [targetUrl, affiliateLinkId, clickId],
    );
  }
}

/**
 * `v2_affiliate_links` — 커미션 링크 캐시. v1 `AffiliateLinksRepository` 와 **같은 모양의
 * 메서드**(findUsable · upsertMany)를 준다. 그래서 v1 `AffiliateService`(캐시 → 애드픽
 * 변환 → 저장, 클릭 시간 제한)를 이 표로 그대로 돌린다 ([v2-links.module.ts](../links/v2-links.module.ts)).
 *
 * v1 처럼 실패를 삼킨다(BaseRepository). 캐시를 못 읽으면 변환하고, 못 쓰면 다음에 또
 * 변환할 뿐이다 — 클릭한 사람을 멈춰 세울 이유가 아니다.
 *
 * ⚠️ id 는 숫자(자동 증가)지만 문자열로 돌려준다. v1 서비스가 id 를 문자열로 다룬다.
 */
@Injectable()
export class V2AffiliateLinksRepository extends BaseRepository {
  protected readonly tableName = 'v2_affiliate_links';

  constructor(db: MysqlService) {
    super(db);
  }

  async findUsable(sourceUrls: string[]): Promise<Map<string, AffiliateLinkRow & { affiliate_url: string }>> {
    const usable = new Map<string, AffiliateLinkRow & { affiliate_url: string }>();
    if (!sourceUrls.length) return usable;
    const rows = await this.select<AffiliateLinkRow>(
      `SELECT id, source_url, affiliate_url, status, expires_at
         FROM v2_affiliate_links
        WHERE source_url_hash IN (${hashes(sourceUrls)}) AND status = 'ok'`,
      sourceUrls,
      'select v2 affiliate links',
    );
    const now = Date.now();
    for (const row of rows ?? []) {
      if (!row.affiliate_url) continue;
      const expires = row.expires_at ? Date.parse(String(row.expires_at)) : NaN;
      if (Number.isFinite(expires) && expires <= now) continue;
      usable.set(row.source_url, { ...row, id: String(row.id), affiliate_url: row.affiliate_url });
    }
    return usable;
  }

  async upsertMany(links: Record<string, unknown>[], ttlDays: number): Promise<Map<string, AffiliateLinkRow>> {
    const saved = new Map<string, AffiliateLinkRow>();
    if (!links.length) return saved;
    const expiresAt = ttlDays > 0 ? new Date(Date.now() + ttlDays * 86_400_000) : null;
    const rows: Record<string, unknown>[] = links.map((l) => ({ ...l, expires_at: expiresAt }));
    const update = Object.keys(rows[0]).filter((c) => c !== 'partner' && c !== 'source_url');
    const { sql, params } = this.insertSql(rows, { update });
    if (!(await this.execute(sql, params, 'upsert v2 affiliate links'))) return saved;

    const urls = rows.map((r) => String(r.source_url));
    const result = await this.select<AffiliateLinkRow>(
      `SELECT id, partner, merchant, source_url, affiliate_url, p_data, status, expires_at
         FROM v2_affiliate_links WHERE source_url_hash IN (${hashes(urls)})`,
      urls,
      'select upserted v2 affiliate links',
    );
    for (const row of result ?? []) saved.set(row.source_url, { ...row, id: String(row.id) });
    return saved;
  }
}

/** `UNHEX(SHA2(?, 256))` 를 url 수만큼. 생성 칸 정의와 같은 식이어야 인덱스를 탄다. */
function hashes(urls: string[]): string {
  return urls.map(() => 'UNHEX(SHA2(?, 256))').join(', ');
}
