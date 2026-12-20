import { Controller, Get, NotFoundException, Param, Query, UseGuards } from '@nestjs/common';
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

import { need, oneOf } from '../../common/admin-query';
import { AdminTokenGuard } from '../../common/guards/admin-token.guard';
import { Paginated, pageOf, paginationOf } from '../../common/pagination';
import { text } from '../../common/parse';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import { AdminUserRow, USER_SORTS, UsersRepository } from '../database/repositories/users.repository';
import { AdminUserDetailDto, AdminUserDto, AdminUserPageDto } from './users-admin.dto';

/**
 * 관리 화면 "사용자 관리" — 카톡 채널에 말을 건 사람들(`users`). **읽기만 한다.**
 *
 * 사람은 **우리 DB 의 id(users.id)** 로만 가리킨다. 이름·전화번호는 받지도 저장하지도 않고,
 * 카카오 사용자 키는 관리 화면에 쓸 데가 없어 내보내지 않는다(읽지도 않는다).
 *
 * 그 사람이 한 말은 `/analytics/messages?userId={id}` 가 이미 보여준다 — 여기서 또 만들지 않는다.
 */
@ApiTags('사용자 관리')
@ApiBearerAuth(BEARER_SCHEME)
@ApiSecurity(DEBUG_TOKEN_SCHEME)
@ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' })
@ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' })
@ApiServiceUnavailableResponse({ description: 'DB 를 쓸 수 없다 (0 으로 그리지 말 것)' })
@UseGuards(AdminTokenGuard)
@Controller('api/v1/admin/users')
export class UsersAdminController {
  constructor(private readonly users: UsersRepository) {}

  @Get()
  @ApiOkResponse({ type: AdminUserPageDto })
  @ApiOperation({
    summary: '사용자 목록 (페이지)',
    description:
      '사용자 id · 메시지 수 · 처음 대화 · 마지막 대화.\n\n' +
      '기본은 최근에 대화한 순서(`sort=lastSeen`). 많이 말한 순(`messages`), 새로 온 순(`firstSeen`)도 된다.',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    description: '사용자 id 의 앞부분 (전체를 넣으면 그 사람만)',
    example: '3f2a9c1e',
  })
  @ApiQuery({ name: 'sort', required: false, enum: USER_SORTS, description: '기본 lastSeen. 모두 내림차순' })
  @Paginated()
  async list(
    @Query('q') q?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ): Promise<AdminUserPageDto> {
    const slice = pageOf(page, pageSize);
    const data = need(
      await this.users.adminList({ q: text(q) || undefined, sort: oneOf(sort, USER_SORTS, 'sort') ?? 'lastSeen' }, slice),
    );
    return { items: data.rows.map(toUser), pagination: paginationOf(slice, data.total) };
  }

  @Get(':id')
  @ApiOkResponse({ type: AdminUserDetailDto })
  @ApiNotFoundResponse({ description: '없는 사용자' })
  @ApiOperation({
    summary: '사용자 한 명 — 무엇을 물었고 얼마나 눌렀나',
    description:
      '목록의 칸에 더해 종류별 메시지 수(`domains`)·받은 카드 수·클릭 수.\n\n' +
      '대화 내용은 `/analytics/messages?userId={id}`.',
  })
  @ApiParam({ name: 'id', description: 'users.id' })
  async detail(@Param('id') id: string): Promise<AdminUserDetailDto> {
    const data = await this.users.adminFind(id);
    if (data === undefined) throw new NotFoundException(`사용자 ${id} 를 찾을 수 없다`);
    const { user, domains, recommendations, clicks } = need(data);
    return {
      ...toUser(user),
      domains: Object.fromEntries(domains.map((d) => [d.domain, Number(d.n)])),
      recommendations,
      clicks,
    };
  }
}

function toUser(row: AdminUserRow): AdminUserDto {
  return {
    id: row.id,
    messageCount: Number(row.message_count),
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
  };
}
