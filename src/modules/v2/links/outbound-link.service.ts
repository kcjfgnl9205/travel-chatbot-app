import { randomBytes } from 'node:crypto';

import { Inject, Injectable } from '@nestjs/common';

import { AppConfig, CONFIG, v2RedirectUrl } from '../../../config/app.config';
import { V2OutboundLinksRepository } from '../db/links.repository';
import { LinkSpec } from '../recommend/link-spec';

/** 카드에 넣을 링크. `url` 은 `/v2/r/{clickId}` 다. */
export interface IssuedLink extends LinkSpec {
  clickId: string;
  url: string;
}

/** 추측할 수 없는 12자 (v1 과 같은 길이·문자셋). */
export const newClickId = (): string => randomBytes(9).toString('base64url');

/**
 * LinkSpec → `v2_outbound_links` 행 + 리다이렉트 주소 (DESIGN.md 13장 "응답을 만들 때").
 *
 * 이 단계에서는 애드픽을 부르지 않는다. 변환은 눌렸을 때 한다.
 */
@Injectable()
export class V2OutboundLinkService {
  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly repo: V2OutboundLinksRepository,
  ) {}

  /** 여러 행을 한 번에 넣는다. `position` 은 카드 안 순서(0부터). */
  async issue(specs: LinkSpec[], ctx: { userId: string | null; messageId: number | null }): Promise<IssuedLink[]> {
    const issued = specs.map((spec) => {
      const clickId = newClickId();
      return { ...spec, clickId, url: v2RedirectUrl(this.config, clickId) };
    });
    await this.repo.insertMany(
      issued.map((l, position) => ({
        clickId: l.clickId,
        userId: ctx.userId,
        messageId: ctx.messageId,
        kind: l.kind,
        placeId: l.placeId,
        flightSearchId: l.flightSearchId,
        merchant: l.merchant,
        position,
        sourceUrl: l.sourceUrl,
        identityUrl: l.identityUrl,
      })),
    );
    return issued;
  }
}
