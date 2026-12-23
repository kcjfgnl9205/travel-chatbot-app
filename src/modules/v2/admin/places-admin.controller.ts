import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';

import { pageOf, paginationOf } from '../../../common/pagination';
import { EnrichUnavailableError, V2PlaceEnrichService } from '../ai/place-enrich.service';
import { V2EmbeddingService } from '../ai/embedding.service';
import { PlaceTagRow, V2PlacesRepository } from '../db/places.repository';
import { V2MetaService } from '../recommend/meta.service';
import { V2CrudRepository } from './crud.repository';
import { V2_ADMIN_PREFIX, V2Admin, filtersOf } from './crud.controller';
import {
  AttractionBody,
  AttractionDto,
  PlaceCreateBody,
  PlaceDto,
  PlaceListDto,
  PlaceUpdateBody,
  StayBody,
  StayDto,
  V2EmbeddingFillDto,
  V2GeneratedTagsDto,
  V2PlaceDetailDto,
  V2PlaceEmbeddingDto,
  V2PlaceFacilitiesBody,
  V2PlaceHoursBody,
  V2PlaceTagsBody,
  V2RegionTagsDto,
} from './places-admin.dto';
import { ATTRACTION_COLUMNS, PLACES, PLACE_COLUMNS, REGIONS, STAY_COLUMNS } from './resources';
import { checkValue, parseBody, toApi } from './resource';

const ID = ApiParam({ name: 'id', description: '장소 id', example: 1 });
const TAG_SOURCES = ['LLM', 'MANUAL', 'API'];
const FACILITY_STATUSES = ['YES', 'NO', 'UNKNOWN'];
const ATTRACTION_CATEGORIES = ['ATTRACTION', 'BEACH'];
/** 임베딩 일괄 생성 한 번에 다룰 최대 장소 수. 관리 화면 요청이 너무 오래 붙잡히지 않게. */
const MAX_FILL = 100;

/**
 * 장소 관리 (`/api/v2/admin/places`). 장소 본문은 다른 표처럼 목록·등록·수정이고,
 * 딸린 것(상세·영업시간·태그·시설)은 통째로 바꾸는 PUT 이다.
 *
 * 태그·임베딩 생성 버튼(`POST …/tags/generate`, `…/embedding`)은 OpenAI 를 부른다.
 */
@Controller(`${V2_ADMIN_PREFIX}/places`)
@V2Admin('v2 관리 · 장소')
export class V2PlacesAdminController {
  constructor(
    private readonly crud: V2CrudRepository,
    private readonly places: V2PlacesRepository,
    private readonly enrich: V2PlaceEnrichService,
    private readonly embeddings: V2EmbeddingService,
    private readonly meta: V2MetaService,
  ) {}

  // ---------------------------------------------------------------- 장소 본문
  @Get()
  @ApiOperation({ summary: '장소 목록', description: PLACES.description })
  @ApiOkResponse({ type: PlaceListDto })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 20 })
  @ApiQuery({ name: 'sort', required: false, enum: Object.keys(PLACES.sorts) })
  @ApiQuery({ name: 'q', required: false, description: '이름 앞부분 일치' })
  @ApiQuery({ name: 'regionId', required: false, description: '지역 id (그 지역에 바로 붙은 장소만)' })
  @ApiQuery({ name: 'category', required: false, description: '카테고리 코드' })
  @ApiQuery({ name: 'isActive', required: false, enum: ['true', 'false'] })
  @ApiQuery({ name: 'verifyStatus', required: false, enum: ['VERIFIED', 'AUTO', 'REJECTED'] })
  async list(@Query() query: Record<string, string>) {
    const page = pageOf(query.page, query.pageSize);
    const sort = PLACES.sorts[query.sort || 'recent'];
    if (!sort) throw new BadRequestException(`sort 는 ${Object.keys(PLACES.sorts).join(' · ')} 중 하나다`);
    const { total, rows } = await this.crud.list(PLACES, {
      filters: filtersOf(PLACE_COLUMNS.filter((c) => c.filter), query),
      q: query.q?.trim() || undefined,
      sort,
      limit: page.limit,
      offset: page.offset,
    });
    return { items: rows.map((r) => toApi(PLACE_COLUMNS, r)), pagination: paginationOf(page, total) };
  }

  @Get(':id')
  @ID
  @ApiOperation({ summary: '장소 하나 (딸린 것 전부)' })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async one(@Param('id', ParseIntPipe) id: number) {
    return this.detail(id);
  }

  @Post()
  @ApiOperation({
    summary: '장소 등록',
    description: '등록한 뒤 태그 생성(`POST /places/{id}/tags/generate`)을 누르면 태그와 임베딩이 만들어진다.',
  })
  @ApiBody({ type: PlaceCreateBody })
  @ApiCreatedResponse({ type: V2PlaceDetailDto })
  @ApiBadRequestResponse({ description: '값이 틀렸다 (없는 지역·카테고리 포함)' })
  @ApiConflictResponse({ description: '같은 출처·출처 id 가 이미 있다' })
  async create(@Body() body: unknown) {
    const values = parseBody(PLACE_COLUMNS, body, 'create');
    if (values.verify_status === 'VERIFIED') values.verified_at = new Date();
    const id = Number(await this.crud.insert(PLACES, values));
    return this.detail(id);
  }

  @Patch(':id')
  @ID
  @ApiOperation({
    summary: '장소 고치기',
    description: '보낸 칸만 바꾼다. verifyStatus 를 VERIFIED 로 바꾸면 verifiedAt 이 지금 시각이 된다.',
  })
  @ApiBody({ type: PlaceUpdateBody })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiBadRequestResponse({ description: '값이 틀렸다' })
  async update(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const before = await this.found(id);
    const values = parseBody(PLACE_COLUMNS, body, 'update');
    if ('category' in values && values.category !== before.category) {
      await this.assertDetailsFit(id, String(values.category));
    }
    if ('verify_status' in values && values.verify_status !== before.verify_status) {
      values.verified_at = values.verify_status === 'VERIFIED' ? new Date() : null;
    }
    await this.crud.update(PLACES, id, values);
    return this.detail(id);
  }

  @Delete(':id')
  @ID
  @ApiOperation({
    summary: '장소 지우기',
    description:
      '딸린 것(태그·시설·영업시간·상세·객실·링크·임베딩)까지 지운다. 클릭·코스 기록이 가리키는 장소는 ' +
      '지울 수 없다 (409) — isActive=false 로 추천에서 빼라.',
  })
  @ApiOkResponse({ type: PlaceDto, description: '지운 장소' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiConflictResponse({ description: '기록이 가리키고 있다' })
  async remove(@Param('id', ParseIntPipe) id: number) {
    const row = await this.found(id);
    const refs = await this.places.referenced(id);
    if (refs.links || refs.courseItems) {
      throw new ConflictException(
        `기록이 가리키는 장소라 지울 수 없다 (링크 ${refs.links}건, 코스 ${refs.courseItems}건). isActive=false 로 두라`,
      );
    }
    await this.places.deleteCascade(id);
    return toApi(PLACE_COLUMNS, row);
  }

  // ---------------------------------------------------------------- 상세
  @Put(':id/stay')
  @ID
  @ApiOperation({ summary: '숙소 상세 저장', description: '카테고리가 STAY 인 장소만. 통째로 바꾼다 (빠진 칸은 비운다).' })
  @ApiBody({ type: StayBody })
  @ApiOkResponse({ type: StayDto })
  @ApiBadRequestResponse({ description: '값이 틀렸거나 숙소가 아니다' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async putStay(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const place = await this.found(id);
    if (place.category !== 'STAY') throw new BadRequestException('숙소(STAY) 장소에만 숙소 상세를 단다');
    await this.places.upsertStay(id, fullRow(STAY_COLUMNS, parseBody(STAY_COLUMNS, body, 'create')));
    return toApi(STAY_COLUMNS, (await this.places.stayOf(id))!);
  }

  @Delete(':id/stay')
  @ID
  @ApiOperation({ summary: '숙소 상세 지우기' })
  @ApiOkResponse({ type: StayDto, description: '지운 상세' })
  @ApiNotFoundResponse({ description: '없는 장소이거나 상세가 없다' })
  async deleteStay(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    const row = await this.places.stayOf(id);
    if (!row) throw new NotFoundException('숙소 상세가 없다');
    await this.places.deleteStay(id);
    return toApi(STAY_COLUMNS, row);
  }

  @Put(':id/attraction')
  @ID
  @ApiOperation({ summary: '관광지 상세 저장', description: '카테고리가 ATTRACTION·BEACH 인 장소만. 통째로 바꾼다.' })
  @ApiBody({ type: AttractionBody })
  @ApiOkResponse({ type: AttractionDto })
  @ApiBadRequestResponse({ description: '값이 틀렸거나 관광지가 아니다' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async putAttraction(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    const place = await this.found(id);
    if (!ATTRACTION_CATEGORIES.includes(String(place.category))) {
      throw new BadRequestException('관광지(ATTRACTION·BEACH) 장소에만 관광지 상세를 단다');
    }
    await this.places.upsertAttraction(id, fullRow(ATTRACTION_COLUMNS, parseBody(ATTRACTION_COLUMNS, body, 'create')));
    return toApi(ATTRACTION_COLUMNS, (await this.places.attractionOf(id))!);
  }

  @Delete(':id/attraction')
  @ID
  @ApiOperation({ summary: '관광지 상세 지우기' })
  @ApiOkResponse({ type: AttractionDto, description: '지운 상세' })
  @ApiNotFoundResponse({ description: '없는 장소이거나 상세가 없다' })
  async deleteAttraction(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    const row = await this.places.attractionOf(id);
    if (!row) throw new NotFoundException('관광지 상세가 없다');
    await this.places.deleteAttraction(id);
    return toApi(ATTRACTION_COLUMNS, row);
  }

  // ---------------------------------------------------------------- 영업시간·태그·시설
  @Put(':id/hours')
  @ID
  @ApiOperation({
    summary: '영업시간 저장',
    description:
      '요일마다 한 줄. open·close 가 둘 다 null 이면 그날 휴무, 00:00~24:00 이면 24시간, ' +
      '보내지 않은 요일은 "모름" 이다. 자정을 넘기면 close 가 open 보다 이르다 (18:00~02:00).',
  })
  @ApiBody({ type: V2PlaceHoursBody })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiBadRequestResponse({ description: '값이 틀렸다' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async putHours(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    await this.found(id);
    await this.places.replaceHours(id, parseHours(body));
    return this.detail(id);
  }

  @Put(':id/tags')
  @ID
  @ApiOperation({
    summary: '태그 저장 (사람이 고침)',
    description: '보낸 태그만 남는다. source 를 비우면 MANUAL — 태그를 다시 생성해도 유지된다. 임베딩은 따로 다시 만든다.',
  })
  @ApiBody({ type: V2PlaceTagsBody })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiBadRequestResponse({ description: '값이 틀렸다 (없는 태그 포함)' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async putTags(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    await this.found(id);
    const meta = await this.meta.get(Date.now(), true);
    await this.places.replaceTags(id, parseTags(body, new Set(meta.tags.map((t) => t.id))));
    return this.detail(id);
  }

  @Put(':id/facilities')
  @ID
  @ApiOperation({ summary: '시설 저장', description: '보낸 시설만 남는다. 확인된 값만 YES·NO 로 넣는다.' })
  @ApiBody({ type: V2PlaceFacilitiesBody })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiBadRequestResponse({ description: '값이 틀렸다 (없는 시설 포함)' })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async putFacilities(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    await this.found(id);
    const meta = await this.meta.get(Date.now(), true);
    await this.places.replaceFacilities(id, parseFacilities(body, new Set(meta.facilities.map((f) => f.id))));
    return this.detail(id);
  }

  // ---------------------------------------------------------------- AI
  @Post(':id/tags/generate')
  @ID
  @HttpCode(200)
  @ApiOperation({
    summary: 'AI 로 태그 다시 생성 + 임베딩',
    description:
      '`v2_tags` 목록에서 LLM 이 고른다 (점수 0.3 이하 버림, 최대 10개). MANUAL 태그는 그대로 두고 ' +
      'LLM 태그만 바꾼다. 끝나면 임베딩을 다시 만든다. 수십 초 걸릴 수 있다.',
  })
  @ApiOkResponse({ type: V2GeneratedTagsDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiBadRequestResponse({ description: 'OpenAI 키가 없다' })
  async generateTags(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    await this.ai(() => this.enrich.generateTags(id));
    let embedding: V2PlaceEmbeddingDto | null = null;
    let embeddingError: string | null = null;
    try {
      await this.enrich.rebuildEmbedding(id);
      embedding = await this.embeddingOf(id);
    } catch (err) {
      embeddingError = String((err as Error)?.message ?? err);
    }
    return { tags: (await this.places.tagsOf([id])).map(tagApi), embedding, embeddingError };
  }

  @Post(':id/embedding')
  @ID
  @HttpCode(200)
  @ApiOperation({ summary: '임베딩 다시 만들기', description: '설명·태그·시설을 고친 뒤에 누른다.' })
  @ApiOkResponse({ type: V2PlaceEmbeddingDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiBadRequestResponse({ description: 'OpenAI 키가 없다' })
  async rebuildEmbedding(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    await this.ai(() => this.enrich.rebuildEmbedding(id));
    return (await this.embeddingOf(id))!;
  }

  @Post('embeddings/fill')
  @HttpCode(200)
  @ApiOperation({
    summary: '임베딩이 없는 장소 채우기',
    description: `지금 설정된 모델의 임베딩이 없는 장소를 limit 개(최대 ${MAX_FILL})까지 만든다. remaining 이 0 이 될 때까지 누른다.`,
  })
  @ApiQuery({ name: 'limit', required: false, example: 50 })
  @ApiOkResponse({ type: V2EmbeddingFillDto })
  @ApiBadRequestResponse({ description: 'OpenAI 키가 없다' })
  async fillEmbeddings(@Query('limit') rawLimit?: string) {
    const limit = Math.min(MAX_FILL, Math.max(1, Number(rawLimit) || 50));
    const result = await this.ai(() => this.enrich.fillMissingEmbeddings(limit));
    return { ...result, remaining: await this.places.countMissingEmbeddings(this.embeddings.model) };
  }

  // ---------------------------------------------------------------- 내부
  private async found(id: number): Promise<Record<string, unknown>> {
    const row = await this.crud.get(PLACES, id);
    if (!row) throw new NotFoundException(`없는 장소: ${id}`);
    return row;
  }

  private async detail(id: number) {
    const place = await this.found(id);
    const [stay, attraction, hours, tags, facilities, links, roomCount, embedding] = await Promise.all([
      this.places.stayOf(id),
      this.places.attractionOf(id),
      this.places.hoursOf(id),
      this.places.tagsOf([id]),
      this.places.facilitiesOf([id]),
      this.places.linksOf(id),
      this.places.roomCount(id),
      this.embeddingOf(id),
    ]);
    return {
      place: toApi(PLACE_COLUMNS, place),
      stay: stay ? toApi(STAY_COLUMNS, stay) : null,
      attraction: attraction ? toApi(ATTRACTION_COLUMNS, attraction) : null,
      hours: hours.map((h) => ({
        dayOfWeek: Number(h.day_of_week),
        open: h.open_time ? String(h.open_time).slice(0, 5) : null,
        close: h.close_time ? String(h.close_time).slice(0, 5) : null,
      })),
      tags: tags.map(tagApi),
      facilities: facilities.map((f) => ({
        facilityId: Number(f.facility_id),
        name: f.name,
        status: f.status,
        source: f.source,
        updatedAt: f.updated_at,
      })),
      links: links.map((l) => ({
        id: Number(l.id),
        merchant: l.merchant,
        url: l.url,
        isActive: Boolean(l.is_active),
        checkedAt: l.checked_at ?? null,
      })),
      roomCount,
      embedding,
    };
  }

  private async embeddingOf(id: number): Promise<V2PlaceEmbeddingDto | null> {
    const [row, changed] = await Promise.all([
      this.places.embeddingOf(id, this.embeddings.model),
      this.places.lastChangedAt(id),
    ]);
    if (!row) return null;
    const created = new Date(row.created_at);
    return {
      model: row.model,
      sourceTxt: row.source_txt,
      createdAt: created.toISOString(),
      stale: Boolean(changed && changed.getTime() > created.getTime()),
    };
  }

  /** 카테고리를 바꿀 때, 이미 달린 상세가 새 카테고리와 맞지 않으면 막는다. */
  private async assertDetailsFit(id: number, category: string): Promise<void> {
    if (category !== 'STAY' && (await this.places.stayOf(id))) {
      throw new BadRequestException('숙소 상세가 달려 있다. 먼저 DELETE /places/{id}/stay');
    }
    if (!ATTRACTION_CATEGORIES.includes(category) && (await this.places.attractionOf(id))) {
      throw new BadRequestException('관광지 상세가 달려 있다. 먼저 DELETE /places/{id}/attraction');
    }
  }

  private async ai<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof EnrichUnavailableError) throw new BadRequestException(err.message);
      throw new ServiceUnavailableException(`OpenAI 호출 실패: ${String((err as Error)?.message ?? err)}`);
    }
  }
}

/** 지역 태그 (`v2_region_tags`). 여행지 추천에 쓴다. */
@Controller(`${V2_ADMIN_PREFIX}/regions`)
@V2Admin('v2 관리 · 지역')
export class V2RegionTagsAdminController {
  constructor(
    private readonly crud: V2CrudRepository,
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
  ) {}

  @Get(':id/tags')
  @ApiParam({ name: 'id', description: '지역 id', example: 1 })
  @ApiOperation({ summary: '지역 태그' })
  @ApiOkResponse({ type: V2RegionTagsDto })
  @ApiNotFoundResponse({ description: '없는 지역' })
  async tags(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    return { tags: (await this.places.regionTagsOf(id)).map(tagApi) };
  }

  @Put(':id/tags')
  @ApiParam({ name: 'id', description: '지역 id', example: 1 })
  @ApiOperation({ summary: '지역 태그 저장', description: '보낸 태그만 남는다. source 를 비우면 MANUAL.' })
  @ApiBody({ type: V2PlaceTagsBody })
  @ApiOkResponse({ type: V2RegionTagsDto })
  @ApiBadRequestResponse({ description: '값이 틀렸다' })
  @ApiNotFoundResponse({ description: '없는 지역' })
  async putTags(@Param('id', ParseIntPipe) id: number, @Body() body: unknown) {
    await this.found(id);
    const meta = await this.meta.get(Date.now(), true);
    await this.places.replaceRegionTags(id, parseTags(body, new Set(meta.tags.map((t) => t.id))));
    return { tags: (await this.places.regionTagsOf(id)).map(tagApi) };
  }

  private async found(id: number): Promise<void> {
    if (!(await this.crud.get(REGIONS, id))) throw new NotFoundException(`없는 지역: ${id}`);
  }
}

// ------------------------------------------------------------------ 본문 검사
function tagApi(t: PlaceTagRow) {
  return {
    tagId: Number(t.tag_id),
    type: t.type,
    name: t.name,
    score: Number(t.score),
    source: t.source,
    updatedAt: t.updated_at,
  };
}

/** PUT 은 통째로 바꾼다 — 보내지 않은 칸은 null 로 채운다. */
function fullRow(columns: typeof STAY_COLUMNS, values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of columns) out[c.column] = c.column in values ? values[c.column] : null;
  return out;
}

function listOf(body: unknown, key: string): unknown[] {
  const value = body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined;
  if (!Array.isArray(value)) throw new BadRequestException(`본문은 { "${key}": [...] } 이어야 한다`);
  return value;
}

const objectAt = (item: unknown, i: number, key: string): Record<string, unknown> => {
  if (!item || typeof item !== 'object' || Array.isArray(item)) {
    throw new BadRequestException(`${key}[${i}]: 객체여야 한다`);
  }
  return item as Record<string, unknown>;
};

const TIME_COL = { column: 't', type: 'time' as const, description: '', nullable: true };

export function parseHours(body: unknown): { day: number; open: string | null; close: string | null }[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  const out = listOf(body, 'hours').map((raw, i) => {
    const item = objectAt(raw, i, 'hours');
    const day = item.dayOfWeek;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 0 || day > 6) {
      problems.push(`hours[${i}].dayOfWeek: 0~6 정수여야 한다`);
    } else if (seen.has(day)) {
      problems.push(`hours[${i}].dayOfWeek: ${day} 이 두 번 나왔다`);
    } else seen.add(day);
    const times = (['open', 'close'] as const).map((k) => {
      const checked = checkValue(TIME_COL, item[k] ?? null);
      if (typeof checked === 'string') {
        problems.push(`hours[${i}].${k}: ${checked}`);
        return null;
      }
      return checked.value as string | null;
    });
    if ((times[0] === null) !== (times[1] === null) && !problems.length) {
      problems.push(`hours[${i}]: open·close 는 둘 다 있거나 둘 다 null(휴무)이어야 한다`);
    }
    return { day: Number(day), open: times[0], close: times[1] };
  });
  if (problems.length) throw new BadRequestException(problems);
  return out;
}

export function parseTags(body: unknown, known: Set<number>): { tagId: number; score: number; source: string }[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  const out = listOf(body, 'tags').map((raw, i) => {
    const item = objectAt(raw, i, 'tags');
    const tagId = Number(item.tagId);
    if (!Number.isInteger(tagId) || !known.has(tagId)) problems.push(`tags[${i}].tagId: 없는 태그다`);
    else if (seen.has(tagId)) problems.push(`tags[${i}].tagId: ${tagId} 가 두 번 나왔다`);
    else seen.add(tagId);
    const score = item.score;
    if (typeof score !== 'number' || !(score > 0.3 && score <= 1)) {
      problems.push(`tags[${i}].score: 0.3 초과 1 이하여야 한다 (0.3 이하는 저장하지 않는다)`);
    }
    const source = item.source ?? 'MANUAL';
    if (typeof source !== 'string' || !TAG_SOURCES.includes(source)) {
      problems.push(`tags[${i}].source: ${TAG_SOURCES.join(' · ')} 중 하나여야 한다`);
    }
    return { tagId, score: Number(score), source: String(source) };
  });
  if (problems.length) throw new BadRequestException(problems);
  return out;
}

export function parseFacilities(body: unknown, known: Set<number>): { facilityId: number; status: string }[] {
  const problems: string[] = [];
  const seen = new Set<number>();
  const out = listOf(body, 'facilities').map((raw, i) => {
    const item = objectAt(raw, i, 'facilities');
    const facilityId = Number(item.facilityId);
    if (!Number.isInteger(facilityId) || !known.has(facilityId)) problems.push(`facilities[${i}].facilityId: 없는 시설이다`);
    else if (seen.has(facilityId)) problems.push(`facilities[${i}].facilityId: ${facilityId} 가 두 번 나왔다`);
    else seen.add(facilityId);
    if (typeof item.status !== 'string' || !FACILITY_STATUSES.includes(item.status)) {
      problems.push(`facilities[${i}].status: ${FACILITY_STATUSES.join(' · ')} 중 하나여야 한다`);
    }
    return { facilityId, status: String(item.status) };
  });
  if (problems.length) throw new BadRequestException(problems);
  return out;
}
