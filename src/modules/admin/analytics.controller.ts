import {
  BadRequestException,
  Controller,
  applyDecorators,
  Get,
  NotFoundException,
  Param,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { AdminTokenGuard } from '../../common/guards/admin-token.guard';
import {
  AnalyticsRepository,
  MessageListRow,
  Range,
  TopItemRow,
} from '../database/repositories/analytics.repository';
import { MESSAGE_OUTCOMES } from '../database/repositories/messages.repository';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import {
  DailyDto,
  MessageDetailDto,
  MessageDto,
  MessageListDto,
  OverviewDto,
  PositionsDto,
  TopItemDto,
  TopItemsDto,
  TopPlacesDto,
  TopUsersDto,
  TopUtterancesDto,
} from './analytics.dto';

const DOMAINS = ['hotel', 'flight', 'attraction', 'none'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
/** 한 번에 고를 수 있는 가장 긴 기간. 넘기면 집계가 테이블을 통째로 훑는다. */
const MAX_DAYS = 366;

/** 기간을 받는 경로마다 붙는 스웨거 설명. */
const Period = () =>
  applyDecorators(
    ApiQuery({ name: 'from', required: false, description: '서울 날짜 (포함). 기본: to 의 6일 전', example: '2026-12-13' }),
    ApiQuery({ name: 'to', required: false, description: '서울 날짜 (포함). 기본: 오늘', example: '2026-12-19' }),
  );

/**
 * 관리 화면 통계 API. **읽기만 한다.**
 *
 * 무엇을 볼 수 있나 —
 *
 *   · 언제 누가 무슨 말을 했고 무엇으로 답했나 (`/messages`, `/messages/:id`)
 *   · 기간 요약·일별 추이 (`/overview`, `/daily`)
 *   · 무엇이 많이 눌렸나, 몇 번째 줄이 눌리나 (`/top/items`, `/positions`)
 *   · 많이 물은 지역·문장, 많이 말한 사람 (`/top/places`, `/top/utterances`, `/top/users`)
 *
 * ⚠️ **기간은 서울 날짜다** (`from`·`to` 둘 다 포함, `YYYY-MM-DD`). 안 주면 오늘까지 7일.
 *
 * ⚠️ **클릭은 노출된 날로 센다.** 클릭 이벤트 표가 없고 노출 행의 카운터라서다
 *    ([AnalyticsRepository](../database/repositories/analytics.repository.ts)).
 *
 * ⚠️ **0002 전 발화에는 실패가 없다.** 그때는 검색까지 간 발화만 남았다 — 배포 전
 *    기간의 "못 알아들음" 이 0 인 것은 없었다는 뜻이 아니라 안 적었다는 뜻이다.
 *
 * 관광지별 노출·클릭은 기간으로 못 자르는 누적값이라 여기 없다 —
 * `GET /api/v1/admin/attractions/stats`.
 */
@ApiTags('관리 · 통계')
@ApiBearerAuth(BEARER_SCHEME)
@ApiSecurity(DEBUG_TOKEN_SCHEME)
@ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' })
@ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' })
@ApiServiceUnavailableResponse({ description: 'DB 를 쓸 수 없다 (0 으로 그리지 말 것)' })
@Controller('api/v1/admin/analytics')
@UseGuards(AdminTokenGuard)
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsRepository) {}

  // ------------------------------------------------------------ 요약
  @Get('overview')
  @Period()
  @ApiOkResponse({ type: OverviewDto })
  @ApiOperation({
    summary: '기간 요약',
    description:
      '발화 수·사용자 수·응답 종류별 수, 추천 카드 수와 캐시 적중률, 노출·클릭·CTR.\n\n' +
      '`results.emptyRate` 는 카드를 만들었는데 줄이 0이었던 비율이다. ' +
      '`messages.outcomes.not_understood` 와 함께 보면 "답을 못 준" 비율이 된다.',
  })
  async overview(@Query('from') from?: string, @Query('to') to?: string): Promise<OverviewDto> {
    const range = rangeOf(from, to);
    const data = need(await this.analytics.overview(range.utc));
    const { messages, recs, exposure } = data;
    return {
      period: range.label,
      messages: {
        total: messages.total,
        users: messages.users,
        newUsers: data.newUsers,
        outcomes: Object.fromEntries(data.outcomes.map((r) => [r.outcome, r.n])),
        domains: Object.fromEntries(data.domains.map((r) => [r.domain, r.n])),
      },
      results: {
        recommendations: recs.total,
        withItems: recs.with_items,
        emptyRate: ratio(recs.total - recs.with_items, recs.total),
        cacheHitRate: ratio(recs.cache_hits, recs.total),
        avgLatencyMs: recs.avg_latency === null ? null : Math.round(recs.avg_latency),
      },
      clicks: {
        impressions: exposure.impressions,
        clicks: exposure.clicks,
        clickedItems: exposure.clicked_items,
        ctr: ratio(exposure.clicks, exposure.impressions),
      },
    };
  }

  @Get('daily')
  @Period()
  @ApiOkResponse({ type: DailyDto })
  @ApiOperation({
    summary: '일별 추이 (서울 날짜)',
    description: '**빈 날도 0 으로 채워서** 준다 — 그래프가 빠진 날을 건너뛰어 잇지 않도록.',
  })
  async daily(@Query('from') from?: string, @Query('to') to?: string): Promise<DailyDto> {
    const range = rangeOf(from, to);
    const data = need(await this.analytics.daily(range.utc));
    const msg = new Map(data.messages.map((r) => [r.day, r]));
    const exp = new Map(data.exposure.map((r) => [r.day, r]));
    const fresh = new Map(data.newUsers.map((r) => [r.day, r.n]));

    return {
      period: range.label,
      days: range.days.map((day) => {
        const m = msg.get(day);
        const e = exp.get(day);
        const impressions = e?.impressions ?? 0;
        const clicks = e?.clicks ?? 0;
        return {
          day,
          messages: m?.messages ?? 0,
          users: m?.users ?? 0,
          newUsers: fresh.get(day) ?? 0,
          notUnderstood: m?.not_understood ?? 0,
          recommendations: e?.recommendations ?? 0,
          impressions,
          clicks,
          ctr: ratio(clicks, impressions),
        };
      }),
    };
  }

  // ------------------------------------------------------------ 발화
  @Get('messages')
  @Period()
  @ApiOkResponse({ type: MessageListDto })
  @ApiOperation({
    summary: '발화 목록 — 언제 무슨 말을 했고 무엇으로 답했나',
    description:
      '최신순. 검색까지 간 발화는 `result` 에 추천 카드 요약(줄 수·캐시 여부·응답 시간·' +
      '그 카드에서 나온 클릭 수)이 붙는다. 줄 하나하나는 `/messages/:id`.\n\n' +
      '`result` 가 null 인 search 는 카드가 안 나간 경우다 — 빈손, 남이 먼저 찾는 중, ' +
      '검색 불가. 콜백으로 늦게 나간 카드는 나간 뒤에 붙는다.',
  })
  @ApiQuery({ name: 'outcome', required: false, enum: MESSAGE_OUTCOMES })
  @ApiQuery({ name: 'domain', required: false, enum: DOMAINS })
  @ApiQuery({ name: 'q', required: false, description: '발화에 들어간 글자' })
  @ApiQuery({ name: 'userId', required: false, description: '한 사람의 발화만 (users.id)' })
  @ApiQuery({ name: 'limit', required: false, description: '기본 50, 최대 200' })
  @ApiQuery({ name: 'offset', required: false, description: '기본 0' })
  async messages(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outcome') outcome?: string,
    @Query('domain') domain?: string,
    @Query('q') q?: string,
    @Query('userId') userId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ): Promise<MessageListDto> {
    const range = rangeOf(from, to);
    const size = sizeOf(limit, 50, 200);
    const skip = Math.max(Number(offset) || 0, 0);
    const data = need(
      await this.analytics.messages(range.utc, {
        outcome: oneOf(outcome, MESSAGE_OUTCOMES, 'outcome'),
        domain: oneOf(domain, DOMAINS, 'domain'),
        q: q?.trim() || undefined,
        userId: userId?.trim() || undefined,
        limit: size,
        offset: skip,
      }),
    );
    return {
      period: range.label,
      total: data.total,
      limit: size,
      offset: skip,
      items: data.rows.map(toMessage),
    };
  }

  @Get('messages/:id')
  @ApiOkResponse({ type: MessageDetailDto })
  @ApiNotFoundResponse({ description: '없는 발화' })
  @ApiOperation({
    summary: '발화 한 건 — 나간 카드의 줄과 줄마다의 클릭',
    description: '`items[].url` 은 원본 주소다 (사용자에게는 /r/{clickId} 를 거쳐 제휴 링크로 간다).',
  })
  @ApiParam({ name: 'id', description: 'messages.id' })
  async message(@Param('id') id: string): Promise<MessageDetailDto> {
    const data = await this.analytics.message(id);
    if (data === undefined) throw new NotFoundException(`발화 ${id} 를 찾을 수 없다`);
    const { message, recs, items } = need(data);
    return {
      ...toMessage(message),
      userKey: message.user_key,
      recommendations: recs.map((r) => ({
        id: r.id,
        domain: r.domain,
        place: r.city_slug,
        provider: r.provider,
        itemCount: r.item_count,
        cacheHit: r.cache_hit,
        latencyMs: r.latency_ms,
        createdAt: r.created_at,
        items: items
          .filter((i) => i.recommendation_id === r.id)
          .map((i) => ({
            position: i.position,
            name: i.item_name,
            price: i.price,
            merchant: i.merchant,
            url: i.target_url,
            clicks: i.click_count,
            firstClickedAt: i.first_clicked_at,
            lastClickedAt: i.last_clicked_at,
          })),
      })),
    };
  }

  // ------------------------------------------------------------ 순위
  @Get('top/items')
  @Period()
  @ApiOkResponse({ type: TopItemsDto })
  @ApiOperation({
    summary: '많이 눌린 항목 (호텔·항공권)',
    description:
      '도메인·지역·이름으로 묶는다. 클릭 많은 순, 같으면 노출 많은 순.\n\n' +
      '`avgPosition` 이 크면 아래쪽 줄에서 눌린 것이다 — 같은 CTR 이면 더 끌린 항목이다.',
  })
  @ApiQuery({ name: 'domain', required: false, enum: ['hotel', 'flight'] })
  @ApiQuery({ name: 'limit', required: false, description: '기본 20, 최대 100' })
  async topItems(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('domain') domain?: string,
    @Query('limit') limit?: string,
  ): Promise<TopItemsDto> {
    const range = rangeOf(from, to);
    const rows = need(
      await this.analytics.topItems(
        range.utc,
        oneOf(domain, ['hotel', 'flight'] as const, 'domain'),
        sizeOf(limit, 20, 100),
      ),
    );
    return { period: range.label, items: rows.map(toTopItem) };
  }

  @Get('positions')
  @Period()
  @ApiOkResponse({ type: PositionsDto })
  @ApiOperation({
    summary: '카드 줄 위치별 CTR',
    description: '0 이 첫 줄. 순서를 바꿀지 판단하는 근거다.',
  })
  @ApiQuery({ name: 'domain', required: false, enum: ['hotel', 'flight'] })
  async positions(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('domain') domain?: string,
  ): Promise<PositionsDto> {
    const range = rangeOf(from, to);
    const rows = need(
      await this.analytics.positions(range.utc, oneOf(domain, ['hotel', 'flight'] as const, 'domain')),
    );
    return {
      period: range.label,
      items: rows.map((r) => ({
        position: r.position,
        impressions: r.impressions,
        clicks: r.clicks,
        ctr: ratio(r.clicks, r.impressions),
      })),
    };
  }

  @Get('top/places')
  @Period()
  @ApiOkResponse({ type: TopPlacesDto })
  @ApiOperation({ summary: '많이 검색한 지역', description: '검색까지 간 발화만 센다.' })
  @ApiQuery({ name: 'domain', required: false, enum: ['hotel', 'flight', 'attraction'] })
  @ApiQuery({ name: 'limit', required: false, description: '기본 20, 최대 100' })
  async topPlaces(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('domain') domain?: string,
    @Query('limit') limit?: string,
  ): Promise<TopPlacesDto> {
    const range = rangeOf(from, to);
    const data = need(
      await this.analytics.topPlaces(
        range.utc,
        oneOf(domain, ['hotel', 'flight', 'attraction'] as const, 'domain'),
        sizeOf(limit, 20, 100),
      ),
    );
    return {
      period: range.label,
      items: data.rows.map((r) => ({
        domain: r.domain,
        slug: r.slug,
        name: data.names.get(r.slug) ?? r.slug,
        searches: r.searches,
        users: r.users,
      })),
    };
  }

  @Get('top/utterances')
  @Period()
  @ApiOkResponse({ type: TopUtterancesDto })
  @ApiOperation({
    summary: '자주 나온 문장',
    description:
      '`outcome=not_understood` 를 걸면 **자주 못 알아들은 말**이다 — 인식 규칙을 고칠 ' +
      '목록이 된다. `ask_place` 는 지역 없이 물은 말이다.',
  })
  @ApiQuery({ name: 'outcome', required: false, enum: MESSAGE_OUTCOMES })
  @ApiQuery({ name: 'limit', required: false, description: '기본 30, 최대 200' })
  async topUtterances(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outcome') outcome?: string,
    @Query('limit') limit?: string,
  ): Promise<TopUtterancesDto> {
    const range = rangeOf(from, to);
    const rows = need(
      await this.analytics.topUtterances(
        range.utc,
        oneOf(outcome, MESSAGE_OUTCOMES, 'outcome'),
        sizeOf(limit, 30, 200),
      ),
    );
    return {
      period: range.label,
      items: rows.map((r) => ({
        utterance: r.utterance,
        outcome: r.outcome,
        count: r.n,
        users: r.users,
        lastAt: r.last_at,
      })),
    };
  }

  @Get('top/users')
  @Period()
  @ApiOkResponse({ type: TopUsersDto })
  @ApiOperation({
    summary: '많이 말한 사용자',
    description:
      '`userKey` 는 카카오가 채널별로 주는 익명 키다 — 이름·전화번호는 받지도 저장하지도 않는다. ' +
      '`id` 를 `/messages?userId=` 에 넣으면 그 사람의 대화가 나온다.',
  })
  @ApiQuery({ name: 'limit', required: false, description: '기본 20, 최대 100' })
  async topUsers(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
  ): Promise<TopUsersDto> {
    const range = rangeOf(from, to);
    const rows = need(await this.analytics.topUsers(range.utc, sizeOf(limit, 20, 100)));
    return {
      period: range.label,
      items: rows.map((r) => ({
        id: r.user_id,
        userKey: r.user_key,
        messages: r.messages,
        firstSeenAt: r.first_seen_at,
        lastAt: r.last_at,
      })),
    };
  }
}

// ------------------------------------------------------------ 모양
function toMessage(row: MessageListRow): MessageDto {
  return {
    id: row.id,
    userId: row.user_id,
    createdAt: row.created_at,
    utterance: row.utterance,
    domain: row.domain,
    outcome: row.outcome,
    place: row.parsed_city,
    result: row.recommendation_id
      ? {
          recommendationId: row.recommendation_id,
          provider: row.provider ?? null,
          itemCount: row.item_count ?? 0,
          cacheHit: Boolean(row.cache_hit),
          latencyMs: row.latency_ms ?? null,
          clicks: row.clicks ?? 0,
        }
      : null,
  };
}

function toTopItem(row: TopItemRow): TopItemDto {
  return {
    domain: row.domain,
    place: row.city_slug,
    name: row.item_name,
    merchant: row.merchant,
    impressions: row.impressions,
    clicks: row.clicks,
    ctr: ratio(row.clicks, row.impressions),
    avgPosition: Math.round(Number(row.avg_position) * 10) / 10,
    lastClickedAt: row.last_clicked_at,
  };
}

// ------------------------------------------------------------ 입력
/**
 * 서울 날짜 두 개 → UTC 반열린 구간 + 그 사이의 날짜 목록.
 *
 * ⚠️ `to` 는 **포함**이다. 관리 화면에서 "12월 19일까지" 를 고르면 19일 밤까지 들어가야
 *    한다 — 그래서 UTC 끝은 to 다음 날 서울 자정이다.
 */
export function rangeOf(from?: string, to?: string, now = new Date()) {
  const today = kstDay(now);
  const end = to ? parseDay(to, 'to') : today;
  const start = from ? parseDay(from, 'from') : end - 6 * DAY_MS;
  if (start > end) throw new BadRequestException('from 이 to 보다 늦다');
  const count = (end - start) / DAY_MS + 1;
  if (count > MAX_DAYS) throw new BadRequestException(`기간은 ${MAX_DAYS}일까지다`);

  const days = Array.from({ length: count }, (_, i) => isoDay(start + i * DAY_MS));
  const utc: Range = {
    from: new Date(start - KST_OFFSET_MS),
    to: new Date(end + DAY_MS - KST_OFFSET_MS),
  };
  return { utc, days, label: { from: days[0], to: days[days.length - 1] } };
}

/** 서울 날짜의 자정을 "UTC 자정인 척" 한 ms. 날짜 산수만 하려고 쓴다. */
function kstDay(at: Date): number {
  const shifted = at.getTime() + KST_OFFSET_MS;
  return shifted - (shifted % DAY_MS);
}

function parseDay(raw: string, name: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  const ms = m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
  // Date.UTC 는 2월 30일을 3월 2일로 넘겨버린다. 되돌려 보아 같은지로 거른다.
  if (!m || isoDay(ms) !== raw.trim()) {
    throw new BadRequestException(`${name} 는 YYYY-MM-DD 여야 한다: ${raw}`);
  }
  return ms;
}

function isoDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function sizeOf(raw: string | undefined, fallback: number, max: number): number {
  return Math.min(Math.max(Number(raw) || fallback, 1), max);
}

function oneOf<T extends string>(
  raw: string | undefined,
  allowed: readonly T[],
  name: string,
): T | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  if (!(allowed as readonly string[]).includes(value)) {
    throw new BadRequestException(`${name} 는 ${allowed.join(' | ')} 중 하나다: ${raw}`);
  }
  return value as T;
}

/** 퍼센트, 소수 첫째 자리. 분모가 0 이면 0. 화면마다 반올림이 갈리지 않게 서버에서 한다. */
function ratio(part: number, whole: number): number {
  return whole ? Math.round((part / whole) * 1000) / 10 : 0;
}

/**
 * 레포지토리의 null 은 **DB 를 못 쓴다**는 뜻이다(꺼져 있거나 쿼리 실패).
 * 빈 결과는 빈 배열로 온다 — 0 으로 그려서 "아무도 안 썼다" 로 오해하게 두지 않는다.
 */
function need<T>(value: T | null): T {
  if (value === null) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
  return value;
}
