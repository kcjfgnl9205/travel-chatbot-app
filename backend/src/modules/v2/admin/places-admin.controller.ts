import { randomUUID } from 'crypto';

import {
  BadGatewayException,
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Logger,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBadRequestResponse,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiPayloadTooLargeResponse,
  ApiQuery,
} from '@nestjs/swagger';

import { pageOf, paginationOf } from '../../../common/pagination';
import { sniffImage } from '../../../common/storage/image-type';
import { R2Storage } from '../../../common/storage/r2-storage';
import { MAX_IMAGE_BYTES } from '../../attraction/attraction-admin.controller';
import { EnrichUnavailableError, V2PlaceEnrichService } from '../ai/place-enrich.service';
import { V2EmbeddingService } from '../ai/embedding.service';
import {
  FILL_CATEGORIES,
  FillCategory,
  FillUnavailableError,
  IMPORT_CATEGORIES,
  ImportCategory,
  isFillCategory,
  isImportCategory,
  MAX_IMPORT,
  V2PlaceFillService,
} from '../ai/place-fill.service';
import { IMAGE_CATEGORIES, V2PlaceImageService } from '../ai/place-image.service';
import { MAX_RERANK, V2PlaceRankService } from '../ai/place-rank.service';
import { V2FillRepository } from '../db/fill.repository';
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
  V2FillBody,
  V2FillLogDeletedDto,
  V2FillResultDto,
  V2ImageFillDto,
  V2ImportBody,
  V2FillRunDto,
  V2FillStatusDto,
  V2GeneratedTagsDto,
  V2PlaceDetailDto,
  V2PlaceEmbeddingDto,
  V2PlaceFacilitiesBody,
  V2PlaceHoursBody,
  V2PlaceTagsBody,
  V2RegionTagsDto,
  V2RerankBody,
  V2RerankDto,
  V2SuggestBody,
  V2SuggestDto,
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
 * 채우기 한 번에 돌릴 최대 지역 수.
 *
 * 지역 하나가 모델 1회 + (국내면) 장소 확인 열몇 번 + 임베딩 1회라 20~40초다.
 * nginx 가 관리 경로를 120초에 끊으므로 그 안에 끝나는 수로 묶는다.
 */
const MAX_FILL_REGIONS = 3;
/** 사진 찾기 한 번에 볼 장소 수. 한 곳에 1~2초라 nginx 120초 안에 끝난다. */
const MAX_IMAGE_FILL = 30;

/**
 * 장소 관리 (`/api/v2/admin/places`). 장소 본문은 다른 표처럼 목록·등록·수정이고,
 * 딸린 것(상세·영업시간·태그·시설)은 통째로 바꾸는 PUT 이다.
 *
 * 태그·임베딩 생성 버튼(`POST …/tags/generate`, `…/embedding`)은 OpenAI 를 부른다.
 */
@Controller(`${V2_ADMIN_PREFIX}/places`)
@V2Admin('v2 관리 · 장소')
export class V2PlacesAdminController {
  private readonly logger = new Logger(V2PlacesAdminController.name);

  constructor(
    private readonly crud: V2CrudRepository,
    private readonly places: V2PlacesRepository,
    private readonly enrich: V2PlaceEnrichService,
    private readonly embeddings: V2EmbeddingService,
    private readonly meta: V2MetaService,
    private readonly fills: V2PlaceFillService,
    private readonly fillRepo: V2FillRepository,
    private readonly images: V2PlaceImageService,
    private readonly rank: V2PlaceRankService,
    private readonly storage: R2Storage,
  ) {}

  // ---------------------------------------------------------------- 장소 본문
  @Get()
  @ApiOperation({ summary: '장소 목록', description: PLACES.description })
  @ApiOkResponse({ type: PlaceListDto })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 20 })
  @ApiQuery({ name: 'sort', required: false, enum: Object.keys(PLACES.sorts) })
  @ApiQuery({ name: 'q', required: false, description: '이름 앞부분 일치' })
  @ApiQuery({ name: 'countryCode', required: false, description: '나라 코드 (그 나라의 모든 지역)', example: 'KR' })
  @ApiQuery({ name: 'regionId', required: false, description: '지역 id (그 지역에 바로 붙은 장소만)' })
  @ApiQuery({ name: 'category', required: false, description: '카테고리 코드' })
  @ApiQuery({ name: 'isActive', required: false, enum: ['true', 'false'] })
  @ApiQuery({ name: 'verifyStatus', required: false, enum: ['VERIFIED', 'AUTO', 'REJECTED'] })
  @ApiQuery({ name: 'hasImage', required: false, enum: ['true', 'false'], description: '썸네일이 있는 곳만·없는 곳만' })
  async list(@Query() query: Record<string, string>) {
    const page = pageOf(query.page, query.pageSize);
    const sort = PLACES.sorts[query.sort || 'recent'];
    if (!sort) throw new BadRequestException(`sort 는 ${Object.keys(PLACES.sorts).join(' · ')} 중 하나다`);
    const hasImage = query.hasImage || undefined;
    if (hasImage && hasImage !== 'true' && hasImage !== 'false') throw new BadRequestException('hasImage 는 true·false 다');
    const { total, rows } = await this.crud.list(PLACES, {
      filters: {
        ...filtersOf(PLACE_COLUMNS.filter((c) => c.filter), query),
        ...(hasImage === 'false' ? { image_url: null } : {}),
      },
      notNull: hasImage === 'true' ? ['image_url'] : [],
      refs: query.countryCode
        ? [{ column: 'region_id', table: 'v2_regions', match: 'id', where: 'country_code', value: query.countryCode }]
        : [],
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
    // 출처는 그 사진의 것이다. 사진만 바꾸면 남의 출처가 남으므로 비운다. 관리 화면 폼은
    // 안 고친 칸까지 다 보내므로, 출처가 예전 값 그대로 온 것도 "안 고쳤다" 로 본다.
    if ('image_url' in values && values.image_url !== before.image_url) {
      const source = values.image_source;
      if (source === undefined || source === before.image_source) values.image_source = null;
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

  // ---------------------------------------------------------------- 썸네일
  @Post(':id/image')
  @ID
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_IMAGE_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary', description: 'JPEG·PNG·WebP, 5MB 까지' } },
    },
  })
  @ApiOperation({
    summary: '썸네일을 파일로 올려 바꾸기 (Cloudflare R2)',
    description:
      '올린 파일의 공개 주소를 `imageUrl` 로 바로 저장하고 출처는 비운다. R2 가 설정되지 않은 서버면 503, ' +
      'R2 가 거절하면 502. ⚠️ 예전 파일은 지우지 않는다 — 단톡방에 이미 나간 카드가 그 주소를 쓴다.',
  })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiBadRequestResponse({ description: '파일이 없거나 JPEG·PNG·WebP 가 아니다' })
  @ApiPayloadTooLargeResponse({ description: '5MB 를 넘는다' })
  async uploadImage(@Param('id', ParseIntPipe) id: number, @UploadedFile() file?: { buffer: Buffer }) {
    if (!this.storage.enabled) throw new ServiceUnavailableException('사진 업로드 저장소(R2)가 설정되지 않았다');
    if (!file?.buffer?.length) throw new BadRequestException('file 이 필요하다 (multipart/form-data)');
    const type = sniffImage(file.buffer);
    if (!type) throw new BadRequestException('JPEG·PNG·WebP 만 올릴 수 있다');
    // 없는 장소면 올리기 전에 막는다 — 올린 뒤에 알면 주인 없는 파일이 남는다.
    await this.found(id);
    // 사진마다 새 키다. 같은 키에 덮어쓰면 카카오·Cloudflare 캐시에 옛 사진이 남는다.
    const key = `v2-place/${id}/${randomUUID()}.${type.ext}`;
    let url: string;
    try {
      url = await this.storage.put(key, file.buffer, type.contentType);
    } catch (err) {
      this.logger.warn(`r2 upload failed place=${id} key=${key} err=${err}`);
      throw new BadGatewayException('사진 저장소(R2)에 올리지 못했다');
    }
    await this.places.setImage(id, url);
    return this.detail(id);
  }

  @Post(':id/image/find')
  @ID
  @HttpCode(200)
  @ApiOperation({
    summary: '이 장소의 썸네일을 위키미디어에서 찾기',
    description: '비어 있을 때만 넣는다. 못 찾으면 `imageUrl` 이 null 인 채로 온다. 관광지·바다만 된다.',
  })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  @ApiBadRequestResponse({ description: '관광지·바다가 아니거나 ATTRACTION_IMAGES 가 꺼져 있다' })
  async findImage(@Param('id', ParseIntPipe) id: number) {
    const place = await this.found(id);
    if (!this.images.enabled) throw new BadRequestException('ATTRACTION_IMAGES 가 꺼져 있다');
    if (!IMAGE_CATEGORIES.includes(String(place.category))) {
      throw new BadRequestException('관광지·바다만 위키미디어에서 찾는다. 다른 종류는 직접 올린다');
    }
    await this.images.findOne(id);
    return this.detail(id);
  }

  @Delete(':id/image')
  @ID
  @ApiOperation({ summary: '썸네일 빼기', description: '카드에 사진 없이 나간다. 올린 파일은 지우지 않는다.' })
  @ApiOkResponse({ type: V2PlaceDetailDto })
  @ApiNotFoundResponse({ description: '없는 장소' })
  async clearImage(@Param('id', ParseIntPipe) id: number) {
    await this.found(id);
    await this.places.setImage(id, null);
    return this.detail(id);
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

  @Post('images/fill')
  @HttpCode(200)
  @ApiOperation({
    summary: '썸네일이 없는 관광지·바다에 사진 채우기',
    description:
      `위키미디어에서 찾는다 (무료, 모델을 안 부른다). 빈 칸만 채우고 사람이 넣은 사진은 안 덮는다. 한 번에 최대 ${MAX_IMAGE_FILL}곳이고, ` +
      'nextAfterId 가 null 이 될 때까지 afterId 로 넘겨 다시 부른다 (`scripts/v2-fill-images.mjs`). 새로 등록된 장소는 서버가 알아서 찾는다.',
  })
  @ApiQuery({ name: 'regionId', required: false, description: '이 지역에 바로 붙은 장소만' })
  @ApiQuery({ name: 'afterId', required: false, description: '이 id 다음부터' })
  @ApiQuery({ name: 'limit', required: false, example: 20 })
  @ApiOkResponse({ type: V2ImageFillDto })
  @ApiBadRequestResponse({ description: 'ATTRACTION_IMAGES 가 꺼져 있거나 값이 틀렸다' })
  async fillImages(
    @Query('regionId') rawRegionId?: string,
    @Query('afterId') rawAfterId?: string,
    @Query('limit') rawLimit?: string,
  ) {
    if (!this.images.enabled) throw new BadRequestException('ATTRACTION_IMAGES 가 꺼져 있다');
    const limit = Math.min(MAX_IMAGE_FILL, Math.max(1, Math.trunc(Number(rawLimit)) || 20));
    return this.images.fill({ regionId: idParam('regionId', rawRegionId), afterId: idParam('afterId', rawAfterId), limit });
  }

  // ---------------------------------------------------------------- 장소 채우기 (11장)
  /**
   * ⚠️ 경로를 `fill` 로 둔 것은 일부러다. `:id` 는 한 토막이라 두 토막인 `fill/next`,
   *    `fill/status` 와 겹치지 않고, `fill` 자체는 POST 라 `GET :id` 와도 안 겹친다.
   */
  @Post('fill')
  @HttpCode(200)
  @ApiOperation({
    summary: '지역 하나를 모델로 채우기',
    description:
      '모델이 그 지역의 장소를 추천 순서대로 내고, 국내는 카카오 로컬로 실존·주소·좌표를 확인한 것만 저장한다. ' +
      '태그와 임베딩까지 한 번에 만든다. 이미 돌고 있거나 최근에 끝낸 지역이면 skipped=true 다.',
  })
  @ApiBody({ type: V2FillBody })
  @ApiOkResponse({ type: V2FillResultDto })
  @ApiBadRequestResponse({ description: '모르는 종류·지역이거나 키가 없다' })
  async fillRegion(@Body() body: unknown) {
    const { regionId, category } = fillArgs(body);
    return this.fill(() => this.fills.fillRegion(regionId, category));
  }

  @Post('fill/next')
  @HttpCode(200)
  @ApiOperation({
    summary: '아직 안 채운 지역을 이어서 채우기',
    description:
      `안 채운 지역을 앞에서부터 limit 곳(최대 ${MAX_FILL_REGIONS}) 돌린다. 여행 동네를 시·군보다 먼저 돌린다 — ` +
      '같은 장소는 한 번만 들어가므로 좁은 지역이 먼저 가져가야 "해운대 관광지" 가 빈손이 되지 않는다. ' +
      'remaining 이 0 이 될 때까지 다시 부른다 (`scripts/v2-fill-places.mjs`).',
  })
  @ApiQuery({ name: 'category', required: false, enum: FILL_CATEGORIES, example: 'ATTRACTION' })
  @ApiQuery({ name: 'limit', required: false, example: 2 })
  @ApiQuery({ name: 'countryCode', required: false, description: '이 나라만 (예: KR)' })
  @ApiOkResponse({ type: V2FillRunDto })
  @ApiBadRequestResponse({ description: '모르는 종류이거나 키가 없다' })
  async fillNext(
    @Query('category') rawCategory?: string,
    @Query('limit') rawLimit?: string,
    @Query('countryCode') countryCode?: string,
  ) {
    const category = fillCategory(rawCategory ?? 'ATTRACTION');
    const limit = Math.min(MAX_FILL_REGIONS, Math.max(1, Number(rawLimit) || 2));
    return this.fill(() => this.fills.fillNext(category, limit, country(countryCode)));
  }

  @Post('fill/suggest')
  @HttpCode(200)
  @ApiOperation({
    summary: 'AI 로 후보만 뽑기 (저장하지 않는다)',
    description:
      '관리 화면의 "AI 로 뽑기" 버튼. 모델이 그 지역 후보를 내고 국내는 카카오 로컬로 확인한 뒤, ' +
      '**저장하지 않고** 돌려준다. 사람이 고른 것을 `places/import` 로 다시 보내면 그때 들어간다. ' +
      '넣을 수 없는 후보도 빼지 않고 이유를 달아 보낸다 — 왜 몇 곳밖에 안 남았는지가 보여야 한다. ' +
      '기록(fill_logs)을 남기지 않으므로 뽑아만 보고 말아도 된다.',
  })
  @ApiBody({ type: V2SuggestBody })
  @ApiOkResponse({ type: V2SuggestDto })
  @ApiBadRequestResponse({ description: '모르는 지역·종류이거나 키가 없다' })
  async suggest(@Body() body: unknown) {
    const raw = (body ?? {}) as Record<string, unknown>;
    const regionId = Number(raw.regionId);
    const regionName = typeof raw.regionName === 'string' ? raw.regionName.trim() : '';
    if (!Number.isInteger(regionId) && !regionName) {
      throw new BadRequestException('regionId 나 regionName 중 하나는 있어야 한다');
    }
    return this.fill(() =>
      this.fills.suggest({
        regionId: Number.isInteger(regionId) && regionId > 0 ? regionId : undefined,
        regionName: regionName || undefined,
        category: fillCategory(raw.category),
      }),
    );
  }

  @Post('import')
  @HttpCode(200)
  @ApiOperation({
    summary: '밖에서 만든 장소를 받기',
    description:
      '모델을 부르지 않을 뿐 채우기와 **같은 길**을 탄다 — 국내는 카카오 로컬로 실존·주소·좌표를 확인하고, ' +
      '중복을 거르고, 태그와 임베딩을 만든다. 맛집·카페도 받는다. ⚠️ 국내는 보낸 좌표를 쓰지 않는다(지도 링크가 좌표로 핀을 꽂는다). ' +
      '끝나면 그 지역을 DONE 으로 적어서 일괄 채우기가 모델을 또 쓰지 않게 한다. ' +
      '`?dryRun=true` 면 아무것도 저장하지 않고 몇 곳이 살아남는지만 돌려준다.',
  })
  @ApiQuery({ name: 'dryRun', required: false, description: '저장하지 않고 검증만' })
  @ApiBody({ type: V2ImportBody })
  @ApiOkResponse({ type: V2FillResultDto })
  @ApiBadRequestResponse({ description: '모르는 지역·종류이거나 장소 목록이 비었다' })
  async importPlaces(@Body() body: unknown, @Query('dryRun') dryRun?: string) {
    const input = importArgs(body);
    return this.fill(() => this.fills.importPlaces({ ...input, dryRun: dryRun === 'true' }));
  }

  @Post('popularity/rerank')
  @HttpCode(200)
  @ApiOperation({
    summary: '시·군 하나의 인기 순위를 다시 매기기',
    description:
      '인기도는 받기·채우기 한 번 안에서만 매겨져서, 같은 시·군이라도 동네마다 1.0 짜리 1등이 따로 생긴다. ' +
      '조건 없는 질문("강릉 관광지")은 인기도가 점수의 90% 라 그 동점자들이 순서를 흐린다. ' +
      '이 버튼은 **시·군 아래 전부**(동네 포함)를 모델에게 주고 순서만 받아 인기도를 1.0 → 0 쪽으로 다시 쓴다. ' +
      '모델은 이미 등록된 번호 중에서만 고르므로 새 장소가 들어오지 않는다. ' +
      `한 번에 ${MAX_RERANK}곳까지. \`?dryRun=true\` 면 저장하지 않고 순서만 돌려준다.`,
  })
  @ApiQuery({ name: 'dryRun', required: false, description: '저장하지 않고 순서만' })
  @ApiBody({ type: V2RerankBody })
  @ApiOkResponse({ type: V2RerankDto })
  @ApiBadRequestResponse({ description: '모르는 지역·종류이거나 시·군이 아니거나 키가 없다' })
  async rerank(@Body() body: unknown, @Query('dryRun') dryRun?: string) {
    const input = rerankArgs(body);
    return this.fill(() => this.rank.rerank({ ...input, dryRun: dryRun === 'true' }));
  }

  /**
   * ⚠️ 경로가 `fill/logs` 인 것은 두 토막이어야 하기 때문이다. `DELETE fill` 로 두면
   *    위의 `DELETE :id` 가 먼저 잡아 `id=fill` 로 400 을 낸다 (Nest 는 등록 순서다).
   */
  @Delete('fill/logs')
  @ApiOperation({
    summary: '채우기 기록 지우기 (다시 돌릴 수 있게)',
    description:
      '그 지역·종류의 v2_place_fill_logs 줄을 지운다. DONE 이 남아 있으면 일괄 채우기가 영영 건너뛴다. ' +
      '**장소는 지우지 않는다** — 장소를 빼려면 DELETE places/{id} 를 먼저 한다.',
  })
  @ApiQuery({ name: 'regionId', required: true, example: 3 })
  @ApiQuery({ name: 'category', required: false, enum: IMPORT_CATEGORIES, example: 'ATTRACTION' })
  @ApiOkResponse({ type: V2FillLogDeletedDto })
  @ApiBadRequestResponse({ description: '지역 id 가 없거나 모르는 종류다' })
  async clearFillLog(@Query('regionId') rawRegionId?: string, @Query('category') rawCategory?: string) {
    const regionId = Number(rawRegionId);
    if (!Number.isInteger(regionId) || regionId <= 0) throw new BadRequestException('regionId 가 필요하다');
    const category = importCategory(rawCategory ?? 'ATTRACTION');
    return { deleted: await this.fillRepo.clear(regionId, category) };
  }

  @Get('fill/status')
  @ApiOperation({ summary: '채우기 진행 상황', description: '지역 몇 곳 중 몇 곳을 끝냈고 장소가 몇 개인가.' })
  @ApiQuery({ name: 'category', required: false, enum: IMPORT_CATEGORIES, example: 'ATTRACTION' })
  @ApiQuery({ name: 'countryCode', required: false })
  @ApiOkResponse({ type: V2FillStatusDto })
  async fillStatus(@Query('category') rawCategory?: string, @Query('countryCode') countryCode?: string) {
    const category = importCategory(rawCategory ?? 'ATTRACTION');
    const totals = await this.fillRepo.totals(category, country(countryCode));
    return { category, ...totals, remaining: totals.regions - totals.done };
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

  /** 채우기 중 올라온 예외를 관리 화면이 읽을 수 있는 상태 코드로. */
  private async fill<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof FillUnavailableError) throw new BadRequestException(err.message);
      throw new ServiceUnavailableException(`장소 채우기 실패: ${String((err as Error)?.message ?? err)}`);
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
/** 쿼리의 id. 비우면 undefined, 틀리면 400 — 조용히 무시하면 한 지역만 보려다 전부를 돈다. */
function idParam(name: string, raw: string | undefined): number | undefined {
  if (raw === undefined || raw === '') return undefined;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) throw new BadRequestException(`${name}: 양의 정수여야 한다`);
  return id;
}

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

/** `POST places/fill` 의 몸통. 모르는 지역·종류는 400 으로 돌려보낸다. */
export function fillArgs(body: unknown): { regionId: number; category: FillCategory } {
  const raw = (body ?? {}) as Record<string, unknown>;
  const regionId = Number(raw.regionId);
  if (!Number.isInteger(regionId) || regionId <= 0) throw new BadRequestException('regionId: 지역 id 가 필요하다');
  return { regionId, category: fillCategory(raw.category) };
}

export function fillCategory(value: unknown): FillCategory {
  const code = String(value ?? '').toUpperCase();
  if (!isFillCategory(code)) {
    throw new BadRequestException(`category: ${FILL_CATEGORIES.join(' · ')} 중 하나여야 한다`);
  }
  return code;
}

/** 받기와 기록은 맛집·카페까지 된다. 우리 모델로 채우는 것(`fillCategory`)만 좁다. */
export function importCategory(value: unknown): ImportCategory {
  const code = String(value ?? '').toUpperCase();
  if (!isImportCategory(code)) {
    throw new BadRequestException(`category: ${IMPORT_CATEGORIES.join(' · ')} 중 하나여야 한다`);
  }
  return code;
}

/** 나라 코드는 두 글자뿐이다. 빈 값이면 전부. */
function country(value: string | undefined): string | undefined {
  const code = (value ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : undefined;
}

/** `POST places/import` 의 몸통. 지역은 id 나 이름 중 하나면 된다. */
export function importArgs(body: unknown): {
  regionId?: number;
  regionName?: string;
  category: ImportCategory;
  center: { lat: number; lng: number } | null;
  places: unknown[];
} {
  const raw = (body ?? {}) as Record<string, unknown>;
  const regionId = Number(raw.regionId);
  const regionName = typeof raw.regionName === 'string' ? raw.regionName.trim() : '';
  if (!Number.isInteger(regionId) && !regionName) {
    throw new BadRequestException('regionId 나 regionName 중 하나는 있어야 한다');
  }
  const places = Array.isArray(raw.places) ? raw.places : null;
  if (!places?.length) throw new BadRequestException('places: 장소가 하나도 없다');
  if (places.length > MAX_IMPORT) {
    throw new BadRequestException(`places: 한 번에 ${MAX_IMPORT}곳까지다 (지역 하나 몫)`);
  }
  return {
    regionId: Number.isInteger(regionId) && regionId > 0 ? regionId : undefined,
    regionName: regionName || undefined,
    category: importCategory(raw.category),
    center: centerOf(raw.center),
    places,
  };
}

/** `POST places/popularity/rerank` 의 몸통. 종류를 비우면 서비스가 관광지·바다로 센다. */
export function rerankArgs(body: unknown): {
  regionId?: number;
  regionName?: string;
  categories?: string[];
} {
  const raw = (body ?? {}) as Record<string, unknown>;
  const regionId = Number(raw.regionId);
  const regionName = typeof raw.regionName === 'string' ? raw.regionName.trim() : '';
  if (!Number.isInteger(regionId) && !regionName) {
    throw new BadRequestException('regionId 나 regionName 중 하나는 있어야 한다');
  }
  if (raw.categories !== undefined && !Array.isArray(raw.categories)) {
    throw new BadRequestException('categories: 배열이어야 한다');
  }
  return {
    regionId: Number.isInteger(regionId) && regionId > 0 ? regionId : undefined,
    regionName: regionName || undefined,
    categories: Array.isArray(raw.categories) ? raw.categories.map(importCategory) : undefined,
  };
}

/** 지역 중심. 말이 안 되는 값이면 없는 것으로 본다 — 거리로 안 거를 뿐이다. */
function centerOf(value: unknown): { lat: number; lng: number } | null {
  const raw = (value ?? {}) as Record<string, unknown>;
  const lat = Number(raw.lat);
  const lng = Number(raw.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}
