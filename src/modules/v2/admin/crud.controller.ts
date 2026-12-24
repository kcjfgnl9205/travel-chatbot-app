import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Type,
  UseFilters,
  UseGuards,
  applyDecorators,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiCreatedResponse,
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

import { AdminTokenGuard } from '../../../common/guards/admin-token.guard';
import { MAX_PAGE_SIZE, pageOf, paginationOf } from '../../../common/pagination';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../../swagger';
import { V2MetaService } from '../recommend/meta.service';
import { Filters, V2CrudRepository } from './crud.repository';
import { V2AdminExceptionFilter } from './db-exception.filter';
import {
  ColumnDef,
  ResourceDef,
  bodyClass,
  keyOf,
  listClass,
  parseBody,
  responseClass,
  toApi,
} from './resource';

export const V2_ADMIN_PREFIX = 'api/v2/admin';

/** v2 관리 컨트롤러가 다 같이 다는 것 — 문(가드), 오류 변환, 명세의 보안 스키마. */
export function V2Admin(tag: string): ClassDecorator {
  return applyDecorators(
    ApiTags(tag),
    ApiBearerAuth(BEARER_SCHEME),
    ApiSecurity(DEBUG_TOKEN_SCHEME),
    ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' }),
    ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' }),
    ApiServiceUnavailableResponse({ description: 'DB 를 쓸 수 없다' }),
    UseGuards(AdminTokenGuard),
    UseFilters(V2AdminExceptionFilter),
  );
}

/**
 * 표 정의 하나 → 컨트롤러 클래스 하나.
 *
 * `ops` 에 따라 메서드가 다른 클래스를 돌려준다. 열지 않은 동작은 경로 자체가 없다
 * (405 가 아니라 404) — 명세에도 안 나와야 관리 화면이 버튼을 만들지 않는다.
 */
export function crudController(def: ResourceDef): Type<unknown> {
  const Item = responseClass(`${def.name}Dto`, def.columns);
  const List = listClass(`${def.name}ListDto`, Item);
  const pkCol = def.pk ? def.columns.find((c) => c.column === def.pk) : undefined;
  const filterCols = def.columns.filter((c) => c.filter && !c.lookup);
  const maxPageSize = def.maxPageSize ?? MAX_PAGE_SIZE;

  const listQueries = [
    ApiQuery({ name: 'page', required: false, description: '1부터', example: 1 }),
    ApiQuery({ name: 'pageSize', required: false, description: `1~${maxPageSize} (기본 20)`, example: 20 }),
    ApiQuery({
      name: 'sort',
      required: false,
      enum: Object.keys(def.sorts),
      description: `정렬. 기본 ${Object.keys(def.sorts)[0]}`,
    }),
    ...(def.search?.length
      ? [ApiQuery({ name: 'q', required: false, description: `${def.search.join(' · ')} 앞부분 일치` })]
      : []),
    ...filterCols.map((c) =>
      ApiQuery({
        name: keyOf(c),
        required: false,
        description: `${c.description}${c.nullable ? ' (null 로 비어 있는 것)' : ''}`,
        ...(c.values ? { enum: [...c.values] } : {}),
      }),
    ),
  ];
  const idParam = pkCol
    ? ApiParam({ name: 'id', description: pkCol.description, example: pkCol.example ?? 1 })
    : () => undefined;

  // ⚠️ @Inject 를 꼭 단다. 클래스 데코레이터를 소스가 아니라 finish() 에서 붙이므로
  //    TypeScript 가 생성자 타입(design:paramtypes)을 남기지 않는다.
  class ReadController {
    constructor(
      @Inject(V2CrudRepository) readonly repo: V2CrudRepository,
      @Inject(V2MetaService) readonly meta: V2MetaService,
    ) {}

    @Get()
    @ApiOkResponse({ type: List })
    @ApiOperation({ summary: `${def.label} 목록`, description: def.description })
    @applyDecorators(...listQueries)
    async list(@Query() query: Record<string, string>) {
      const page = pageOf(query.page, query.pageSize, { maxSize: maxPageSize });
      const sortKey = query.sort || Object.keys(def.sorts)[0];
      const sort = def.sorts[sortKey];
      if (!sort) throw new BadRequestException(`sort 는 ${Object.keys(def.sorts).join(' · ')} 중 하나다`);
      const { total, rows } = await this.repo.list(def, {
        filters: filtersOf(filterCols, query),
        q: query.q?.trim() || undefined,
        sort,
        limit: page.limit,
        offset: page.offset,
      });
      return { items: rows.map((r) => toApi(def.columns, r)), pagination: paginationOf(page, total) };
    }
  }
  if (!pkCol) return finish(ReadController);

  class GetController extends ReadController {
    @Get(':id')
    @ApiOkResponse({ type: Item })
    @ApiNotFoundResponse({ description: `없는 ${def.label}` })
    @ApiOperation({ summary: `${def.label} 하나` })
    @idParam
    async one(@Param('id') raw: string) {
      return toApi(def.columns, await this.found(idOf(pkCol!, raw)));
    }

    protected async found(id: unknown): Promise<Record<string, unknown>> {
      const row = await this.repo.get(def, id);
      if (!row) throw new NotFoundException(`없는 ${def.label}: ${String(id)}`);
      return row;
    }
  }
  if (def.ops === 'read') return finish(GetController);

  class DeleteController extends GetController {
    @Delete(':id')
    @ApiOkResponse({ type: Item, description: '지운 행' })
    @ApiNotFoundResponse({ description: `없는 ${def.label}` })
    @ApiConflictResponse({ description: '다른 데이터가 가리키고 있어 지울 수 없다' })
    @ApiOperation({ summary: `${def.label} 지우기` })
    @idParam
    async remove(@Param('id') raw: string) {
      const id = idOf(pkCol!, raw);
      const row = await this.found(id);
      await this.repo.remove(def, id);
      // 기준 목록(지역·태그·카테고리…)을 고쳤으면 이 서버에서는 바로 보이게. 다른 서버는 TTL.
      this.meta.invalidate();
      return toApi(def.columns, row);
    }
  }
  if (def.ops === 'read-delete') return finish(DeleteController);

  const Create = bodyClass(`${def.name}CreateBody`, def.columns, 'create');
  const Update = bodyClass(`${def.name}UpdateBody`, def.columns, 'update');

  class FullController extends DeleteController {
    @Post()
    @ApiBody({ type: Create })
    @ApiCreatedResponse({ type: Item })
    @ApiBadRequestResponse({ description: '값이 틀렸다 — message 에 칸마다 이유가 온다' })
    @ApiConflictResponse({ description: '이미 있는 값이다' })
    @ApiOperation({ summary: `${def.label} 등록` })
    async create(@Body() body: unknown) {
      const values = parseBody(def.columns, body, 'create');
      await this.assertUnique(values);
      const id = await this.repo.insert(def, values);
      this.meta.invalidate();
      return toApi(def.columns, await this.found(id));
    }

    @Patch(':id')
    @ApiBody({ type: Update })
    @ApiOkResponse({ type: Item, description: '고친 뒤의 행' })
    @ApiBadRequestResponse({ description: '값이 틀렸다 — message 에 칸마다 이유가 온다' })
    @ApiNotFoundResponse({ description: `없는 ${def.label}` })
    @ApiConflictResponse({ description: '이미 있는 값이다' })
    @ApiOperation({ summary: `${def.label} 고치기`, description: '보낸 칸만 바꾼다.' })
    @idParam
    async update(@Param('id') raw: string, @Body() body: unknown) {
      const id = idOf(pkCol!, raw);
      await this.found(id);
      const values = parseBody(def.columns, body, 'update');
      await this.assertUnique(values, id);
      await this.repo.update(def, id, values);
      this.meta.invalidate();
      return toApi(def.columns, await this.found(id));
    }

    private async assertUnique(values: Record<string, unknown>, except?: unknown): Promise<void> {
      for (const column of def.unique ?? []) {
        if (!(column in values)) continue;
        if (await this.repo.taken(def, column, values[column], except)) {
          throw new ConflictException(`같은 ${column} 이 이미 있다: ${String(values[column])}`);
        }
      }
    }
  }
  return finish(FullController);

  function finish<T extends Type<unknown>>(cls: T): T {
    Object.defineProperty(cls, 'name', { value: `${def.name}AdminController` });
    Controller(`${V2_ADMIN_PREFIX}/${def.path}`)(cls);
    V2Admin(def.tag)(cls);
    return cls;
  }
}

/** `?key=값` → `{ db칸: DB 값 }`. 틀린 값은 400. */
export function filtersOf(columns: ColumnDef[], query: Record<string, string>): Filters {
  const out: Filters = {};
  for (const col of columns) {
    const raw = query[keyOf(col)];
    if (raw === undefined || raw === '') continue;
    if (raw === 'null' && col.nullable) {
      out[col.column] = null;
      continue;
    }
    switch (col.type) {
      case 'int':
        if (!/^-?\d+$/.test(raw)) throw new BadRequestException(`${keyOf(col)} 는 정수다`);
        out[col.column] = Number(raw);
        break;
      case 'bool':
        if (raw !== 'true' && raw !== 'false') throw new BadRequestException(`${keyOf(col)} 는 true·false 다`);
        out[col.column] = raw === 'true';
        break;
      case 'enum':
        if (!col.values?.includes(raw)) {
          throw new BadRequestException(`${keyOf(col)} 는 ${col.values?.join(' · ')} 중 하나다`);
        }
        out[col.column] = raw;
        break;
      default:
        out[col.column] = raw;
    }
  }
  return out;
}

/** 경로의 id → 기본 키 값. */
export function idOf(col: ColumnDef, raw: string): unknown {
  if (col.type === 'int') {
    if (!/^\d+$/.test(raw)) throw new BadRequestException(`id 는 정수다: ${raw}`);
    return Number(raw);
  }
  return raw;
}
