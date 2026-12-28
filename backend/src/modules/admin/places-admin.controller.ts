import {
  BadRequestException,
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { need, oneOf } from '../../common/admin-query';
import { AdminTokenGuard } from '../../common/guards/admin-token.guard';
import { Paginated, pageOf, paginationOf } from '../../common/pagination';
import { text } from '../../common/parse';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import { AdminPlaceRow, PlacesRepository } from '../database/repositories/places.repository';
import { CITY_TABLE } from '../places/city-table';
import { countryFilter, countryName, parseCountry } from '../places/country-names';
import { PlacesService } from '../places/places.service';
import { AdminPlaceDto, AdminPlacePageDto, UpdatePlaceBody } from './places-admin.dto';

const DICTIONARY_SLUGS = new Set(CITY_TABLE.map((c) => c.slug));
const KINDS = ['country', 'city', 'area', 'landmark'] as const;

/**
 * 관리 화면 "도시 관리" — DB 의 지역(`places`)을 보고 **나라를 고친다.**
 *
 * **DB 가 정본이고, 사람이 고친 값이 이긴다.** 도시 사전(city-table.ts)은 카톡 발화에서
 * 도시를 0ms 로 알아보는 지름길이자 처음 등록할 때의 씨앗일 뿐이라 코드에 그대로 둔다.
 * 고친 나라는 같은 도시가 다시 등록돼도 지워지지 않는다(upsert 가 나라를 빈 칸일 때만 채운다).
 *
 * 손볼 곳은 대개 **사전 밖에서 모델이 등록한 곳**이다(`dictionary=false`). 모델이 나라를
 * 틀리게 붙이거나 이상한 지명에 관광지까지 채운 경우가 여기서 보인다.
 *
 * ⚠️ 일부러 없는 것 —
 *   · 삭제: 검색 기록·관광지·별칭이 그 행에 물려 있다. 이상한 곳의 관광지는 관광지 삭제로 지운다.
 *   · 이름 변경: 카톡 검색 캐시·별칭(오사카=오오사카=osaka)이 이름에 얽혀 있다.
 */
@ApiTags('도시 관리')
@ApiBearerAuth(BEARER_SCHEME)
@ApiSecurity(DEBUG_TOKEN_SCHEME)
@ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' })
@ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' })
@UseGuards(AdminTokenGuard)
@Controller('api/v1/admin/places')
export class PlacesAdminController {
  constructor(
    private readonly places: PlacesRepository,
    private readonly resolver: PlacesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: AdminPlacePageDto })
  @ApiOperation({
    summary: '지역 목록 (페이지)',
    description:
      '이름순. 지역마다 나라·부모 도시·관광지 수, 그리고 도시 사전에 있는지(`inDictionary`).\n\n' +
      '검수할 때는 `dictionary=false`(모델이 등록한 곳)나 `country=none`(나라 미상)으로 좁힌다.',
  })
  @ApiQuery({ name: 'q', required: false, description: '이름·슬러그에 들어간 글자', example: '오사' })
  @ApiQuery({
    name: 'country',
    required: false,
    description: '나라. 코드(`JP`)·한국어(`일본`)·영문. `none` 이면 나라 미상만',
    example: 'JP',
  })
  @ApiQuery({ name: 'kind', required: false, enum: KINDS })
  @ApiQuery({
    name: 'dictionary',
    required: false,
    enum: ['true', 'false'],
    description: '`true` 사전에 있는 도시만, `false` 사전 밖(모델이 등록한 곳)만',
  })
  @Paginated()
  async list(
    @Query('q') q?: string,
    @Query('country') country?: string,
    @Query('kind') kind?: string,
    @Query('dictionary') dictionary?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<AdminPlacePageDto> {
    const slice = pageOf(page, pageSize);
    const inside = oneOf(dictionary, ['true', 'false'] as const, 'dictionary');
    const data = need(
      await this.places.adminList(
        {
          q: text(q) || undefined,
          countryCode: countryFilter(country),
          kind: oneOf(kind, KINDS, 'kind'),
          dictionary: inside ? { slugs: [...DICTIONARY_SLUGS], inside: inside === 'true' } : undefined,
        },
        slice,
      ),
    );
    return { items: data.rows.map(toResponse), pagination: paginationOf(slice, data.total) };
  }

  @Get(':id')
  @ApiOkResponse({ type: AdminPlaceDto })
  @ApiNotFoundResponse({ description: '그 지역이 없다' })
  @ApiOperation({ summary: '지역 하나' })
  async detail(@Param('id', ParseIntPipe) id: number): Promise<AdminPlaceDto> {
    return toResponse(found(id, await this.places.adminFind(id)));
  }

  @Patch(':id')
  @ApiOkResponse({ type: AdminPlaceDto, description: '고친 뒤의 지역' })
  @ApiNotFoundResponse({ description: '그 지역이 없다' })
  @ApiOperation({
    summary: '지역의 나라를 고친다',
    description:
      '**나라만 고친다.** 실제로 있는 나라 코드·이름만 받고, `null` 이면 나라 미상으로 되돌린다.\n\n' +
      '고친 값은 같은 도시가 다시 등록돼도 남는다. 바로 반영되도록 지역 해석 메모리도 비운다.\n\n' +
      '⚠️ 나라 행(`kind=country`)은 고치지 않는다 — 나라의 코드가 곧 그 나라다.\n\n' +
      '⚠️ 세부 지역(도톤보리 등)은 따라 바뀌지 않는다. 필요하면 하나씩 고친다.\n\n' +
      '카톡 검색에서 나라가 쓰이는 곳은 "국내인가"(`KR`) 판정 하나다. 도시 사전에 있는 국내 ' +
      '도시는 사전 값이 먼저라, 여기서 고쳐도 국내 판정은 바뀌지 않는다.',
  })
  async update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdatePlaceBody,
  ): Promise<AdminPlaceDto> {
    if (!body || !('countryCode' in body)) {
      throw new BadRequestException('countryCode 가 필요하다 (비우려면 null)');
    }
    const countryCode = parseCountry(body.countryCode);
    const current = found(id, await this.places.adminFind(id));
    if (current.kind === 'country') throw new BadRequestException('나라 행의 나라는 고치지 않는다');

    need(await this.places.setCountry(id, countryCode));
    // 지역 해석기가 Place 를 메모리에 들고 있다. 비우지 않으면 재시작 전까지 옛 나라로 돈다.
    this.resolver.clearMemory();
    return toResponse(found(id, await this.places.adminFind(id)));
  }
}

/** 있다 / 없다(404) / DB 실패(503). */
function found(id: number, row: AdminPlaceRow | undefined | null): AdminPlaceRow {
  if (row === undefined) throw new NotFoundException(`지역 ${id} 를 찾을 수 없다`);
  return need(row);
}

function toResponse(row: AdminPlaceRow): AdminPlaceDto {
  return {
    id: Number(row.id),
    name: row.canonical_name,
    slug: row.slug,
    kind: row.kind,
    countryCode: row.country_code ?? null,
    country: countryName(row.country_code),
    iata: row.iata ?? null,
    parentId: row.parent_id === null || row.parent_id === undefined ? null : Number(row.parent_id),
    parentName: row.parent_name ?? null,
    inDictionary: row.kind === 'city' && DICTIONARY_SLUGS.has(row.slug),
    attractions: Number(row.attractions ?? 0),
    createdAt: row.created_at,
  };
}
