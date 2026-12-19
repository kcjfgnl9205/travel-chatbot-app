import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  BadGatewayException,
  Inject,
  Logger,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiPayloadTooLargeResponse,
  ApiForbiddenResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { Period, need, oneOf, rangeOf, ratio } from '../../common/admin-query';
import { AdminTokenGuard } from '../../common/guards/admin-token.guard';
import { Paginated, pageOf, paginationOf } from '../../common/pagination';
import { AppConfig, CONFIG } from '../../config/app.config';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import { R2Storage } from '../../common/storage/r2-storage';
import { sniffImage } from '../../common/storage/image-type';

import { text } from '../../common/parse';
import {
  AdminAttractionRow,
  AttractionPeriodRow,
  AttractionsRepository,
} from '../database/repositories/attractions.repository';
import { PAGE_SIZE } from '../kakao/paging';
import { COUNTRY_TABLE, lookupCountry } from '../places/country-table';
import { Place } from '../places/places.types';
import { AttractionImageService } from './attraction-image.service';
import { AttractionService } from './attraction.service';
import { PlacesService } from '../places/places.service';
import { httpsOnly } from './providers/db.provider';
import {
  AttractionCityPageDto,
  AttractionCountryListDto,
  AttractionDailyDto,
  AttractionDto,
  AttractionOrderDto,
  AttractionPageDto,
  AttractionPeriodDto,
  AttractionPeriodItemDto,
  CreateAttractionBody,
  DeletedDto,
  FillImagesDto,
  MovedDto,
  ReorderBody,
  UpdateAttractionBody,
} from './attraction-admin.dto';

/** 올릴 수 있는 사진 크기. 카드 썸네일이라 이보다 클 이유가 없다. */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** multer 가 메모리에 받아 준 파일 중 우리가 쓰는 칸만 (@types/multer 를 들이지 않으려고). */
interface UploadedImage {
  buffer: Buffer;
  size: number;
  mimetype: string;
  originalname: string;
}

/**
 * 관광지 관리 API. **관리 화면이 쓰는 CRUD 다.**
 *
 * 0008 까지 이 목록은 구글 Places 가 주고 모델이 순서를 정했다. 0009 부터 **사람이
 * 넣는다** — 그래서 넣을 창구가 필요하고, 그게 이 컨트롤러다.
 *
 * ⚠️ **진단·배치와 같은 토큰을 쓴다(DEBUG_TOKEN).** 운영자만 부르는 경로이고, 토큰을
 *    하나 더 두면 운영에서 관리할 비밀이 하나 더 생긴다. 비어 있으면 이 경로는 404 다 —
 *    토큰을 안 정한 서버에 관리 API 가 열려 있는 것보다 없는 게 낫다.
 *
 * ⚠️ **캐시를 비우지 않는다.** 목록이 있는 도시는 질문할 때마다 DB 를 읽는다
 *    ([AttractionService.peek](./attraction.service.ts)). 고치면 다음 질문부터
 *    바로 반영된다.
 *
 * **관리 화면의 탭 셋에 맞춰 나뉜다** ([docs/ATTRACTION.md](../../../docs/ATTRACTION.md)) —
 *
 *   ① 목록·편집   `GET /` · `GET /:id` · `POST /` · `PATCH /:id` · `DELETE /:id`
 *   ② 노출 순서   `GET /countries` · `GET /cities?country=` · `GET /order?cityId=` · `POST /reorder`
 *   ③ 많이 눌린 곳 `GET /stats?from&to` · `GET /:id/daily`
 *
 * ⚠️ **고정 경로(countries·cities·order·stats)를 `:id` 보다 먼저 선언한다.** 뒤에 두면 `:id` 가
 *    먼저 잡아 "cities" 를 숫자로 바꾸려다 400 을 낸다.
 *
 * ⚠️ **모델이 채운 행이 섞여 있다.** 아무도 안 넣은 도시는 빈손으로 두지 않고 모델이
 *    초안을 만들어 넣는다([attraction-backfill.ts](./attraction-backfill.ts)).
 *    `source='ai'` 로 표시되고 `GET …?source=ai` 로 모아 볼 수 있다 — 모델은
 *    폐관한 곳을 그럴듯하게 섞으므로 **가끔 훑어보는 것이 전제다.**
 */
@ApiTags('관광지 관리')
@ApiBearerAuth(BEARER_SCHEME)
@ApiSecurity(DEBUG_TOKEN_SCHEME)
@ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' })
@ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' })
@UseGuards(AdminTokenGuard)
@Controller('api/v1/admin/attractions')
export class AttractionAdminController {
  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly attractions: AttractionsRepository,
    private readonly places: PlacesService,
    private readonly images: AttractionImageService,
    private readonly service: AttractionService,
    private readonly storage: R2Storage,
  ) {}

  private readonly logger = new Logger(AttractionAdminController.name);

  // ------------------------------------------------------- ① 목록·편집
  @Get()
  @ApiOkResponse({ type: AttractionPageDto })
  @ApiOperation({
    summary: '등록된 관광지 전부 (페이지)',
    description:
      '도시 이름 → 노출 순서(rank) → 이름 순. 필터는 전부 선택이다 — 아무것도 안 주면 ' +
      '모든 도시의 관광지를 본다. 나라(`country`) → 도시(`cityId`) 순으로 좁히면 된다.\n\n' +
      '카드에 **실제로 나가는 순서**(최대 개수·사진 여부까지)는 `GET /order` 가 답한다.',
  })
  @ApiQuery({ name: 'cityId', required: false, type: Number, description: '`GET /cities` 의 id', example: 3 })
  @ApiQuery({
    name: 'city',
    required: false,
    description: '도시 이름·별칭·슬러그. cityId 가 있으면 무시한다',
    example: '오사카',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    description:
      '나라. 코드(`JP`)·한국어 이름(`일본`)·영문(`japan`) 아무거나. ' +
      '`none` 이면 나라를 모르는 도시만. `GET /countries` 의 code 를 넘기면 된다',
    example: 'JP',
  })
  @ApiQuery({ name: 'q', required: false, description: '이름(한글·영문)에 들어간 글자', example: '성' })
  @ApiQuery({
    name: 'source',
    required: false,
    enum: ['manual', 'ai'],
    description:
      '`ai` 만 넘기면 **모델이 채운 것만** 본다. 검수 화면이 쓰는 필터다 — ' +
      '모델은 폐관한 곳을 그럴듯하게 섞으므로 가끔 훑어야 한다',
  })
  @Paginated()
  async list(
    @Query('cityId') cityId?: string,
    @Query('city') city?: string,
    @Query('q') q?: string,
    @Query('source') source?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('country') country?: string,
  ): Promise<AttractionPageDto> {
    const slice = pageOf(page, pageSize);
    const filter = {
      countryCode: countryFilter(country),
      cityId: (await this.cityFilter(cityId, city))?.id,
      q: text(q) || undefined,
      source: oneOf(source, ['manual', 'ai'] as const, 'source'),
    };
    const data = need(await this.attractions.listAll(filter, slice));
    return { items: data.rows.map(toResponse), pagination: paginationOf(slice, data.total) };
  }

  // ------------------------------------------------------- 나라 → 도시 고르기
  @Get('countries')
  @ApiOkResponse({ type: AttractionCountryListDto })
  @ApiOperation({
    summary: '관광지가 등록된 나라',
    description:
      '나라 → 도시 고르기의 첫 단계다. 관광지가 많은 나라부터. 고른 `code` 를 ' +
      '`GET /cities?country=` · `GET /?country=` · `GET /stats?country=` 에 넘긴다.\n\n' +
      '나라를 모르는 도시들은 `code: null` 한 줄로 묶여 나온다 — 그 줄을 고르면 `country=none` 이다.\n\n' +
      '⚠️ **페이지가 없다.** 드롭다운용이고, 나라는 많아야 수십이다.',
  })
  async countries(): Promise<AttractionCountryListDto> {
    const rows = need(await this.attractions.countries());
    return {
      items: rows.map((r) => ({
        code: r.country_code ?? null,
        name: countryName(r.country_code),
        cities: Number(r.cities),
        total: Number(r.total),
        ai: Number(r.ai),
      })),
    };
  }

  @Get('cities')
  @ApiOkResponse({ type: AttractionCityPageDto })
  @ApiOperation({
    summary: '관광지가 등록된 도시 (페이지)',
    description:
      '도시 고르기용이다. 이름순, 도시마다 등록 수와 그중 모델이 채운 수. ' +
      '`country` 로 나라 안의 도시만 볼 수 있다 (나라 → 도시).',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    description:
      '나라. 코드(`JP`)·한국어 이름(`일본`)·영문(`japan`) 아무거나. ' +
      '`none` 이면 나라를 모르는 도시만. `GET /countries` 의 code 를 넘기면 된다',
    example: 'JP',
  })
  @ApiQuery({ name: 'q', required: false, description: '도시 이름·슬러그에 들어간 글자', example: '오사' })
  @Paginated()
  async cities(
    @Query('q') q?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('country') country?: string,
  ): Promise<AttractionCityPageDto> {
    const slice = pageOf(page, pageSize);
    const filter = { q: text(q) || undefined, countryCode: countryFilter(country) };
    const data = need(await this.attractions.cities(filter, slice));
    return {
      items: data.rows.map((r) => ({
        id: Number(r.id),
        name: r.canonical_name,
        slug: r.slug,
        countryCode: r.country_code ?? null,
        total: Number(r.total),
        ai: Number(r.ai),
      })),
      pagination: paginationOf(slice, data.total),
    };
  }

  @Get('order')
  @ApiOkResponse({ type: AttractionOrderDto })
  @ApiNotFoundResponse({ description: '그 도시를 모른다 (여기서는 새로 등록하지 않는다)' })
  @ApiOperation({
    summary: '한 도시의 관광지가 카드에 나가는 순서',
    description:
      '사용자가 "오사카 관광지" 를 물었을 때 **실제로 나가는 목록**을 그대로 계산한다 — ' +
      '검색 경로와 같은 코드를 탄다. 거기에 등록됐지만 안 나가는 것까지 끝에 붙여 ' +
      '"왜 안 보이지" 를 화면에서 바로 알 수 있게 한다.\n\n' +
      '- `position` 카드에서 몇 번째 (1부터)\n' +
      '- `cardPage` 몇 번째 카드 (한 장에 `pageSize` 줄, 다음 장은 "더 보기")\n' +
      '- `shown=false` 최대 개수(`cardLimit`)를 넘었다\n' +
      '- `imageShown=false` 사진이 비었거나 http 라 사진 없이 나간다\n\n' +
      '순서를 바꾸려면 `POST /reorder` 에 이 목록의 id 를 원하는 순서로 보낸다.\n\n' +
      '⚠️ **페이지가 없다.** 순서를 끌어다 바꾸는 화면이라 한 도시를 통째로 받아야 하고, ' +
      '한 도시는 많아야 수십 곳이다.',
  })
  @ApiQuery({ name: 'cityId', required: false, type: Number, description: '`GET /cities` 의 id', example: 3 })
  @ApiQuery({ name: 'city', required: false, description: '도시 이름·별칭·슬러그', example: '오사카' })
  async order(
    @Query('cityId') cityId?: string,
    @Query('city') city?: string,
  ): Promise<AttractionOrderDto> {
    const place = await this.cityFilter(cityId, city);
    if (!place) throw new BadRequestException('cityId 나 city 가 필요하다');

    const [rows, preview] = await Promise.all([
      this.attractions.listByCity(place.id),
      this.places.parentOf(place).then((parent) => this.service.preview(place, parent)),
    ]);
    const all = need(rows);
    const positions = new Map(preview.map((a, i) => [a.id, i]));

    return {
      city: { id: place.id, name: place.canonicalName, slug: place.slug },
      cardLimit: this.config.resultMaxItems,
      pageSize: PAGE_SIZE,
      total: all.length,
      shownCount: preview.length,
      items: all.map((row) => {
        const at = positions.get(Number(row.id));
        const shown = at !== undefined;
        return {
          id: Number(row.id),
          name: row.name,
          area: row.area ?? null,
          imageUrl: row.image_url ?? null,
          rank: Number(row.rank ?? 0),
          source: row.source ?? 'manual',
          shown,
          position: shown ? at + 1 : null,
          cardPage: shown ? Math.floor(at / PAGE_SIZE) + 1 : null,
          imageShown: httpsOnly(row.image_url) !== null,
        };
      }),
    };
  }

  // ------------------------------------------------------- ③ 많이 눌린 곳
  @Get('stats')
  @ApiOkResponse({ type: AttractionPeriodDto })
  @ApiOperation({
    summary: '기간 동안 많이 눌린 관광지',
    description:
      '많이 눌린 순 → 노출 순. 기간은 서울 날짜로 고르고 기본은 최근 7일이다 ' +
      '(통계 API 와 같은 규칙).\n\n' +
      '⚠️ **하루 단위 기록은 0005 마이그레이션을 적용한 날부터 쌓인다.** 그 전 기간을 ' +
      '고르면 비어 있다. 등록 이후 누적값은 `GET /:id` 의 impressions·clicks 에 있다.\n\n' +
      '⚠️ **클릭은 누른 날로 센다.** 월요일에 본 카드를 화요일에 누르면 화요일 클릭이다.\n\n' +
      '⚠️ **기간 안에 한 번도 안 나간 곳은 빠진다.** "안 눌리는 곳"(고칠 대상)과 "아직 ' +
      '안 나간 곳"(아닌 것)이 같은 줄로 보이면 안 된다.',
  })
  @Period()
  @ApiQuery({ name: 'cityId', required: false, type: Number, description: '`GET /cities` 의 id' })
  @ApiQuery({
    name: 'city',
    required: false,
    description: '도시 이름·별칭·슬러그. 나라·도시를 다 안 주면 전체에서 뽑는다',
    example: '후쿠오카',
  })
  @ApiQuery({
    name: 'country',
    required: false,
    description:
      '나라. 코드(`JP`)·한국어 이름(`일본`)·영문(`japan`) 아무거나. ' +
      '`none` 이면 나라를 모르는 도시만. `GET /countries` 의 code 를 넘기면 된다',
    example: 'JP',
  })
  @Paginated()
  async stats(
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('cityId') cityId?: string,
    @Query('city') city?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('country') country?: string,
  ): Promise<AttractionPeriodDto> {
    const range = rangeOf(from, to);
    const slice = pageOf(page, pageSize);
    const countryCode = countryFilter(country);
    const place = await this.cityFilter(cityId, city);
    const data = need(
      await this.attractions.periodStats(
        range.label.from,
        range.label.to,
        { cityId: place?.id, countryCode },
        slice,
      ),
    );
    return {
      ...range.label,
      country: countryCode === undefined ? null : countryCode ?? 'none',
      city: place?.canonicalName ?? null,
      items: data.rows.map(toPeriodResponse),
      pagination: paginationOf(slice, data.total),
    };
  }

  @Get(':id/daily')
  @ApiOkResponse({ type: AttractionDailyDto })
  @ApiNotFoundResponse({ description: '그 관광지가 없다' })
  @ApiOperation({
    summary: '관광지 한 곳의 날짜별 노출·클릭',
    description: '기간의 **모든 날**을 돌려준다 — 기록이 없는 날은 0 이다. 그래프를 그대로 그리면 된다.',
  })
  @Period()
  async daily(
    @Param('id', ParseIntPipe) id: number,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<AttractionDailyDto> {
    const range = rangeOf(from, to);
    const [found, rows] = await Promise.all([
      this.attractions.findDetail(id),
      this.attractions.dailyOf(id, range.label.from, range.label.to),
    ]);
    const row = this.found(id, found);
    const byDay = new Map(need(rows).map((r) => [r.day, r]));

    const days = range.days.map((day) => {
      const impressions = Number(byDay.get(day)?.impressions ?? 0);
      const clicks = Number(byDay.get(day)?.clicks ?? 0);
      return { day, impressions, clicks, ctr: ratio(clicks, impressions) };
    });
    const impressions = days.reduce((n, d) => n + d.impressions, 0);
    const clicks = days.reduce((n, d) => n + d.clicks, 0);
    return {
      id: row.id,
      name: row.name,
      city: row.city_name,
      ...range.label,
      totals: { impressions, clicks, ctr: ratio(clicks, impressions) },
      days,
    };
  }

  // ------------------------------------------------------- 한 곳
  @Get(':id')
  @ApiOkResponse({ type: AttractionDto })
  @ApiNotFoundResponse({ description: '그 관광지가 없다' })
  @ApiOperation({ summary: '관광지 한 곳 (수정 화면)' })
  async detail(@Param('id', ParseIntPipe) id: number): Promise<AttractionDto> {
    return toResponse(this.found(id, await this.attractions.findDetail(id)));
  }

  // ------------------------------------------------------------------ 생성
  @Post()
  @ApiOperation({
    summary: '관광지 한 곳 등록',
    description:
      '도시가 `places` 에 없으면 먼저 등록한다(사전에 있으면 0원, 없으면 모델 1회).\n\n' +
      '⚠️ **같은 도시에 같은 이름은 두 번 안 들어간다.** DB 유니크 인덱스가 막는다 — ' +
      '관리 화면에서 두 번 저장해도 카드에 같은 줄이 두 번 나가지 않는다.',
  })
  @ApiCreatedResponse({ type: AttractionDto, description: '등록된 관광지' })
  async create(
    @Body() body: CreateAttractionBody,
  ): Promise<AttractionDto> {
    const place = await this.resolveCity(body.city);
    const name = text(body.name);
    if (!name) throw new BadRequestException('name 이 필요하다');

    const row = await this.attractions.create({
      cityId: place.id,
      name,
      // 카드에는 안 나간다 — 사진을 찾을 때만 쓴다.
      nameEn: text(body.nameEn) || null,
      area: text(body.area) || null,
      imageUrl: this.checkedImage(body.imageUrl),
      rank: Number.isFinite(body.rank) ? Number(body.rank) : 0,
    });
    if (!row) {
      // 유니크 위반이 거의 전부다. DB 가 꺼져 있어도 여기로 온다 — 둘을 가르려면
      // 에러 코드를 올려야 하는데, BaseRepository 가 전부 null 로 삼킨다.
      throw new BadRequestException(
        `등록하지 못했다. 같은 이름이 이미 있거나(${place.canonicalName} · ${name}) DB 가 꺼져 있다`,
      );
    }
    return toResponse({ ...row, city_name: place.canonicalName, country_code: place.countryCode });
  }

  // ------------------------------------------------------------------ 수정
  @Patch(':id')
  @ApiOkResponse({ type: AttractionDto, description: '고친 뒤의 관광지' })
  @ApiOperation({
    summary: '관광지 수정',
    description:
      '**준 칸만 고친다.** 안 준 칸은 그대로다.\n\n' +
      '사진(`imageUrl`)을 다른 주소로 바꾸면 출처(`imageSource`)는 비워진다 — 예전 사진의 ' +
      '위키미디어 문서가 새 사진의 출처로 남지 않게.\n\n' +
      '⚠️ `null` 은 "비움" 이라 다르다 — `area: null` 은 위치를 지우고, ' +
      '`area` 를 아예 안 주면 그대로 둔다.',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateAttractionBody,
  ): Promise<AttractionDto> {

    // ⚠️ undefined(안 건드림)와 null(비움)을 갈라야 한다. 한데 묶으면 이름만 고치려던
    //    요청이 사진을 지운다.
    const patch: Record<string, unknown> = {};
    if (body.name !== undefined) {
      const name = text(body.name);
      if (!name) throw new BadRequestException('name 을 빈 값으로 바꿀 수 없다');
      patch.name = name;
    }
    if (body.nameEn !== undefined) patch.name_en = text(body.nameEn) || null;
    if (body.area !== undefined) patch.area = text(body.area) || null;
    if (body.imageUrl !== undefined) patch.image_url = this.checkedImage(body.imageUrl);
    if (body.rank !== undefined) {
      if (!Number.isFinite(body.rank)) throw new BadRequestException('rank 는 숫자여야 한다');
      patch.rank = Number(body.rank);
    }
    if (!Object.keys(patch).length) throw new BadRequestException('고칠 칸이 없다');

    // ⚠️ 사진이 바뀌면 출처도 비운다. image_source 는 위키미디어에서 찾은 사진의 문서
    //    주소(저작자 표시 단서)라, 사람이 다른 사진으로 바꾼 뒤에도 남아 있으면 엉뚱한
    //    사진의 출처가 된다. 같은 주소를 다시 보낸 것뿐이면 출처를 지키려고 먼저 읽는다.
    if ('image_url' in patch) {
      const current = this.found(id, await this.attractions.findDetail(id));
      if ((current.image_url ?? null) !== patch.image_url) patch.image_source = null;
    }

    const row = await this.attractions.update(id, patch);
    if (!row) throw new NotFoundException(`관광지 ${id} 를 찾을 수 없다`);
    // 도시 이름까지 붙은 모양으로 돌려준다 — 목록의 한 줄을 그대로 바꿔 끼울 수 있게.
    return toResponse(this.found(id, await this.attractions.findDetail(id)));
  }

  // ------------------------------------------------------------------ 삭제
  @Delete(':id')
  @ApiOkResponse({ type: DeletedDto })
  @ApiOperation({
    summary: '관광지 삭제',
    description:
      '⚠️ **노출·클릭 기록도 같이 사라진다.** 누적 카운터는 이 행의 컬럼이고, 하루 단위 ' +
      '기록(attraction_daily)도 이 행을 따라 지워진다 — 기간 통계에서도 빠진다. ' +
      '한동안 노출되던 곳이면 지우기 전에 `GET /:id/daily` 로 확인해두는 편이 좋다.\n\n' +
      '지운 뒤 그 관광지의 `/a/{id}` 링크는 404 다 — 단톡방에 남은 옛 카드를 누르면 ' +
      '"없어진 관광지예요" 가 뜬다.',
  })
  async remove(
    @Param('id', ParseIntPipe) id: number,
  ): Promise<DeletedDto> {
    const rows = await this.attractions.remove(id);
    if (rows === null) throw new BadRequestException('DB 를 쓸 수 없다');
    if (!rows.length) throw new NotFoundException(`관광지 ${id} 를 찾을 수 없다`);
    return { deleted: rows.length };
  }

  // ------------------------------------------------------------------ 정렬
  @Post('reorder')
  @ApiCreatedResponse({ type: MovedDto })
  @ApiOperation({
    summary: '한 도시의 노출 순서를 다시 매긴다',
    description:
      '관리 화면의 드래그 정렬용이다. **배열 위치가 곧 rank 다**(0이 첫째).\n\n' +
      '한 도시의 목록을 통째로 보내는 것을 전제한다 — 일부만 보내면 보낸 것들이 ' +
      '앞으로 당겨지고 나머지 순서가 겹친다.',
  })
  async reorder(
    @Body() body: ReorderBody,
  ): Promise<MovedDto> {
    const ids = Array.isArray(body?.ids) ? body.ids.map(Number).filter(Number.isFinite) : [];
    if (!ids.length) throw new BadRequestException('ids 가 필요하다');
    return { moved: await this.attractions.reorder(ids) };
  }

  @Post(':id/image')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: { type: 'string', format: 'binary', description: 'JPEG·PNG·WebP, 5MB 까지' },
      },
    },
  })
  @ApiCreatedResponse({ type: AttractionDto, description: '사진이 바뀐 뒤의 관광지' })
  @ApiNotFoundResponse({ description: '그 관광지가 없다' })
  @ApiPayloadTooLargeResponse({ description: '5MB 를 넘는다' })
  @ApiOperation({
    summary: '관광지 사진을 파일로 올려 바꾼다 (Cloudflare R2)',
    description:
      '`multipart/form-data` 의 `file` 칸 하나. 올린 파일을 R2 에 넣고 그 공개 주소를 ' +
      '`imageUrl` 로 바로 저장한다 — 따로 PATCH 할 필요가 없다. 출처(`imageSource`)는 비워진다.\n\n' +
      '- **JPEG·PNG·WebP 만** 받는다. 파일 이름·Content-Type 이 아니라 **내용**으로 판정한다\n' +
      '- **5MB 까지.** 넘으면 413\n' +
      '- R2 가 설정되지 않은 서버면 503, R2 가 거절하면 502\n\n' +
      '⚠️ **예전 사진 파일은 지우지 않는다.** 이미 단톡방에 나간 카드가 그 주소로 사진을 ' +
      '그리고 있어서, 지우면 옛 카드의 사진이 깨진다.',
  })
  async uploadImage(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file?: UploadedImage,
  ): Promise<AttractionDto> {
    if (!this.storage.enabled) {
      throw new ServiceUnavailableException('사진 업로드 저장소(R2)가 설정되지 않았다');
    }
    if (!file?.buffer?.length) throw new BadRequestException('file 이 필요하다 (multipart/form-data)');
    const type = sniffImage(file.buffer);
    if (!type) throw new BadRequestException('JPEG·PNG·WebP 만 올릴 수 있다');

    // 없는 관광지면 올리기 전에 막는다 — 올린 뒤에 알면 주인 없는 파일이 남는다.
    const current = this.found(id, await this.attractions.findDetail(id));

    // 사진마다 새 키다. 같은 키에 덮어쓰면 카카오·Cloudflare 캐시에 옛 사진이 남는다.
    // 버킷 하나를 같이 쓰므로 도메인마다 맨 앞 폴더로 가른다. 관광지는 attraction/.
    const key = `attraction/${id}/${randomUUID()}.${type.ext}`;
    let url: string;
    try {
      url = await this.storage.put(key, file.buffer, type.contentType);
    } catch (err) {
      this.logger.warn(`r2 upload failed attraction=${id} key=${key} err=${err}`);
      throw new BadGatewayException('사진 저장소(R2)에 올리지 못했다');
    }

    const row = await this.attractions.update(id, { image_url: url, image_source: null });
    if (!row) throw new NotFoundException(`관광지 ${id} 를 찾을 수 없다`);
    return toResponse({ ...row, city_name: current.city_name, country_code: current.country_code });
  }

  @Post('images')
  @ApiOperation({
    summary: '한 도시에서 사진이 빈 관광지를 위키미디어로 채운다',
    description:
      '**비어 있는 칸만 채운다** — 사람이 골라 넣은 사진은 건드리지 않는다.\n\n' +
      '한국어판 → 영어판 → 위키미디어 커먼즈 순으로 찾고, 찾은 문서 주소를 ' +
      '`image_source` 에 같이 남긴다. ⚠️ 위키미디어 사진은 대부분 저작자 표시가 ' +
      '필요한 라이선스라, 그 링크가 출처를 밝힐 유일한 단서다.\n\n' +
      '⚠️ **전부 채워지지는 않는다.** 위키미디어에 사진이 없는 장소가 있다 — ' +
      '지하상가·백화점처럼 관광지로 촬영된 적 없는 곳이 특히 그렇다. ' +
      '카카오 listCard 는 이미지가 없는 줄을 사진 없이 그리므로 카드는 깨지지 않는다.\n\n' +
      '⚠️ 느리다(빈 곳 하나당 최대 3회 조회). 관리 화면에서 도시 단위로 부른다.',
  })
  @ApiCreatedResponse({ type: FillImagesDto, description: '채운 수와 못 채운 수' })
  async fillImages(
    @Body() body: { city?: string },
  ): Promise<FillImagesDto> {
    const place = await this.resolveCity(body?.city ?? '');
    // 영어판·커먼즈 검색어에 쓸 도시명. 슬러그가 이미 영문이다 (ho-chi-minh → ho chi minh).
    const result = await this.images.fillCity(
      place.id,
      place.canonicalName,
      place.slug.replace(/-/g, ' '),
    );
    return { city: place.canonicalName, ...result };
  }

  // ------------------------------------------------------------------ 내부
  /**
   * 읽기 경로의 도시 필터. `cityId` 가 먼저, 없으면 `city` 이름. 둘 다 없으면 null(전체).
   *
   * 이름은 검색 경로와 같은 해석기로 푼다(엄격 모드 — 지명이 아닌 글자는 등록하지 않고
   * 404). 화면은 되도록 `GET /cities` 에서 고른 `cityId` 를 넘기는 편이 빠르고 확실하다.
   */
  private async cityFilter(rawId?: string, rawName?: string): Promise<Place | null> {
    const idText = text(rawId);
    if (idText) {
      const id = Number(idText);
      if (!Number.isInteger(id) || id <= 0) throw new BadRequestException(`cityId 는 양의 정수다: ${rawId}`);
      const place = await this.places.findById(id);
      if (!place) throw new NotFoundException(`도시 ${id} 를 찾을 수 없다`);
      return place;
    }
    const name = text(rawName);
    if (!name) return null;
    const place = await this.places.resolve(name, null, { strict: true });
    if (!place) throw new NotFoundException(`도시를 알아볼 수 없다: ${rawName}`);
    return place;
  }

  /** 레포지토리 상세 조회의 세 갈래 — 있다 / 없다(404) / DB 실패(503). */
  private found(id: number, row: AdminAttractionRow | undefined | null): AdminAttractionRow {
    if (row === undefined) throw new NotFoundException(`관광지 ${id} 를 찾을 수 없다`);
    return need(row);
  }

  /**
   * 도시 이름 → `places` 행. 없으면 만든다.
   *
   * 검색 경로와 **같은 해석기를 쓴다.** 관리 화면에서 "오사카" 로 넣은 것과 사용자가
   * "오사카 관광지" 로 물은 것이 같은 행에 닿아야 목록이 보인다 — 여기서 갈리면
   * 등록은 되는데 카드가 비는, 원인을 찾기 어려운 상태가 된다.
   */
  private async resolveCity(raw: string) {
    const name = text(raw);
    if (!name) throw new BadRequestException('city 가 필요하다');

    const place = await this.places.resolve(name);
    if (!place) throw new BadRequestException(`도시를 알아볼 수 없다: ${raw}`);
    return place;
  }

  /**
   * 사진 주소 검사.
   *
   * ⚠️ **등록 시점에 막는다.** 카카오는 http 이미지를 조용히 안 그려서, 통과시키면
   *    운영자는 "왜 사진이 안 나오지" 를 카드를 보고서야 알게 된다.
   */
  private checkedImage(raw: string | null | undefined): string | null {
    const url = text(raw);
    if (!url) return null;
    const checked = httpsOnly(url);
    if (!checked) {
      throw new BadRequestException('imageUrl 은 https 주소여야 한다 (카카오가 http 를 막는다)');
    }
    return checked;
  }

}

/**
 * `?country=` → 저장소 조건. 비면 undefined(안 거름), `none` 이면 null(나라 모름).
 *
 * 코드(`JP`)·한국어(`일본`)·영문(`japan`)을 다 받는다 — 나라 사전과 같은 표기 규칙이다.
 * 사전에 없는 나라라도 두 글자 코드면 그대로 쓴다(모델이 판정한 나라).
 * ⚠️ 알아볼 수 없는 값은 400 이다. 조용히 빈 목록을 주면 "그 나라엔 없다" 로 읽힌다.
 */
export function countryFilter(raw: string | undefined): string | null | undefined {
  const value = text(raw);
  if (!value) return undefined;
  if (value.toLowerCase() === 'none') return null;
  if (/^[a-z]{2}$/i.test(value)) return value.toUpperCase();
  const entry = lookupCountry(value);
  if (!entry) throw new BadRequestException(`나라를 알아볼 수 없다: ${raw} (JP·일본·japan·none)`);
  return entry.code;
}

/**
 * 도시 사전에는 나오는데 나라 사전에는 없는 나라. **관리 화면 이름표로만 쓴다.**
 *
 * ⚠️ 나라 사전에 넣으면 안 된다. 거기 있으면 카톡 검색이 그 말을 **나라**로 읽는다 —
 *    홍콩·싱가포르·룩셈부르크·몰타·몰디브는 도시 사전에 도시로 있어서, 나라로 잡히는
 *    순간 그 도시 행이 죽는다([country-table.ts](../places/country-table.ts) 주석).
 *    나머지도 검색 동작이 바뀌는 일이라 이름표와 섞지 않는다.
 */
const ADMIN_ONLY_NAMES: Record<string, string> = {
  HK: '홍콩',
  MO: '마카오',
  SG: '싱가포르',
  LU: '룩셈부르크',
  MT: '몰타',
  MV: '몰디브',
  MM: '미얀마',
  IE: '아일랜드',
  EE: '에스토니아',
  RU: '러시아',
  AR: '아르헨티나',
  CL: '칠레',
  QA: '카타르',
  IL: '이스라엘',
};

/** 나라 코드 → 한국어 이름. 사전에 없으면 코드 그대로, 모르면 '나라 미상'. */
export function countryName(code: string | null | undefined): string {
  if (!code) return '나라 미상';
  return COUNTRY_TABLE.find((c) => c.code === code)?.nameKo ?? ADMIN_ONLY_NAMES[code] ?? code;
}

/** DB 행 → 관리 화면이 받는 모양. snake_case 를 밖으로 내보내지 않는다. */
function toResponse(row: AdminAttractionRow): AttractionDto {
  return {
    id: Number(row.id),
    name: row.name,
    nameEn: row.name_en ?? null,
    area: row.area ?? null,
    imageUrl: row.image_url ?? null,
    imageSource: row.image_source ?? null,
    rank: Number(row.rank ?? 0),
    // 어디서 왔는지. 관리 화면이 'AI' 배지를 붙여 검수 대상을 드러낸다.
    source: row.source ?? 'manual',
    cityId: Number(row.city_id),
    city: row.city_name,
    countryCode: row.country_code ?? null,
    country: countryName(row.country_code),
    impressions: Number(row.impression_count ?? 0),
    clicks: Number(row.click_count ?? 0),
    lastClickedAt: row.last_clicked_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 기간 통계 한 줄. ctr 은 서버에서 계산한다 — 화면마다 반올림이 갈리지 않게. */
function toPeriodResponse(row: AttractionPeriodRow): AttractionPeriodItemDto {
  const impressions = Number(row.impressions ?? 0);
  const clicks = Number(row.clicks ?? 0);
  return {
    id: Number(row.id),
    name: row.name,
    area: row.area ?? null,
    cityId: Number(row.city_id),
    city: row.city_name,
    countryCode: row.country_code ?? null,
    country: countryName(row.country_code),
    impressions,
    clicks,
    ctr: ratio(clicks, impressions),
    lastClickedAt: row.last_clicked_at ?? null,
  };
}
