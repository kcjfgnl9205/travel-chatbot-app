import { Controller, Get, Inject, Logger, Param, Res } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { adpickCarries, applySubid } from '../../adpick/adpick.service';
import { AffiliateService } from '../../affiliate/affiliate.service';
import { V2OutboundLinksRepository } from '../db/links.repository';
import { V2_AFFILIATE } from './v2-links.tokens';

/** 없는 clickId. "만료" 라고 하지 않는다 — 이 링크에는 시간 유효기간이 없다 (v1 과 같은 문구). */
const UNKNOWN_HTML = `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>링크 정보를 불러오지 못했어요</title></head>
<body style="font-family:-apple-system,sans-serif;padding:48px 24px;text-align:center">
<h2>링크 정보를 불러오지 못했어요</h2>
<p>잠시 후 다시 열어보시거나, 챗봇에게 같은 내용을 다시 요청해 주세요.</p>
</body></html>`;

/** clickId 모양. 12자 base64url 이지만 길이는 넉넉히 받는다 (DB 칸은 64자). */
const CLICK_ID = /^[A-Za-z0-9_-]{6,64}$/;

/**
 * `GET /v2/r/{clickId}` — 클릭을 세고, 애드픽이 취급하는 판매처면 그 자리에서 커미션
 * 링크로 바꿔 302 한다 (DESIGN.md 13장 "클릭할 때").
 *
 * 바꾸지 못하면(취급 안 함·시간 초과·실패) 원본 주소로 보낸다. 수수료는 없지만
 * 사용자는 예약 페이지에 도착한다.
 */
@ApiTags('v2 리다이렉트')
@Controller('v2')
export class V2RedirectController {
  private readonly logger = new Logger(V2RedirectController.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly links: V2OutboundLinksRepository,
    @Inject(V2_AFFILIATE) private readonly affiliate: AffiliateService,
  ) {}

  @Get('r/:clickId')
  @ApiOperation({
    summary: 'v2 클릭 추적 후 이동',
    description:
      '`v2_outbound_links` 의 click_count 를 올리고 302 로 보낸다. 호텔 예약·항공권 링크는 ' +
      '여기서 애드픽 커미션 링크로 바꾼다 (`v2_affiliate_links` 캐시, ' +
      '`ADPICK_CLICK_TIMEOUT_SECONDS` 를 넘기면 원본 주소). 지도·스카이스캐너는 원본 주소로 보낸다.',
  })
  @ApiParam({ name: 'clickId', description: '응답을 만들 때 링크마다 발급한 12자 키' })
  @ApiResponse({ status: 302, description: '커미션 링크 또는 원본 주소로 이동' })
  @ApiResponse({ status: 404, description: '없는 clickId' })
  async redirect(@Param('clickId') clickId: string, @Res() res: Response): Promise<void> {
    const row = CLICK_ID.test(clickId)
      ? await this.links.registerClick(clickId).catch((err) => {
          this.logger.warn(`v2 click lookup failed clickId=${clickId} err=${err}`);
          return undefined;
        })
      : undefined;
    if (!row) {
      res.status(404).type('html').send(UNKNOWN_HTML);
      return;
    }

    let target = row.source_url;
    let affiliateLinkId: number | null = null;
    // ⚠️ merchant 가 없으면(지도·공식 홈페이지) 바꾸지 않는다. v1 `adpickCarries` 는
    //    판매처를 모르면 true 라서, 그대로 두면 카카오맵 주소가 애드픽으로 간다.
    if (row.merchant && adpickCarries(row.merchant)) {
      const link = await this.affiliate
        .resolveForClick(row.source_url, row.merchant, row.identity_url ?? row.source_url)
        .catch((err) => {
          this.logger.warn(`v2 convert failed clickId=${clickId} err=${err}`);
          return null;
        });
      if (link?.affiliateUrl) {
        target = applySubid(link.affiliateUrl, clickId, this.config);
        affiliateLinkId = link.affiliateLinkId ? Number(link.affiliateLinkId) : null;
      } else {
        this.logger.warn(`v2 애드픽 변환 실패 clickId=${clickId} — 원본 주소로 보낸다`);
      }
    }

    res.redirect(302, target);
    // 기록은 보낸 뒤에. 실패해도 집계 한 건을 잃을 뿐이다.
    void this.links
      .recordTarget(clickId, target, affiliateLinkId)
      .catch((err) => this.logger.warn(`v2 record target failed clickId=${clickId} err=${err}`));
    this.logger.log(`v2 click clickId=${clickId} kind=${row.kind} count=${row.click_count}`);
  }
}
