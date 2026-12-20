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
import { maskUserKey } from '../../common/user-key';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import { UserRow } from '../database/rows.types';
import { USER_SORTS, UsersRepository } from '../database/repositories/users.repository';
import { AdminUserDetailDto, AdminUserDto, AdminUserPageDto } from './users-admin.dto';

/**
 * 관리 화면 "사용자 관리" — 카톡 채널에 말을 건 사람들(`users`). **읽기만 한다.**
 *
 * 이름·전화번호는 받지도 저장하지도 않는다. 사람을 가리키는 건 카카오가 채널별로 주는
 * 익명 키뿐이고, 그마저 **앞 6글자만** 내보낸다([user-key.ts](../../common/user-key.ts)).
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
      '기본은 최근에 말을 건 순서(`sort=lastSeen`). 많이 말한 순(`messages`), 새로 온 순(`firstSeen`)도 된다.\n\n' +
      '`userKey` 는 앞 6글자만 온다. 그 6글자를 `q` 에 넣으면 그 사람을 찾는다 ' +
      '(앞부분 일치라 같은 6글자로 시작하는 사람이 함께 나올 수 있다).',
  })
  @ApiQuery({
    name: 'q',
    required: false,
    description: '카카오 키의 앞부분(화면에 보이는 6글자) 또는 users.id',
    example: 'a1B2c3',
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
    // 화면에서 복사해 오면 말줄임표가 같이 붙는다. 그대로 찾으면 아무도 안 나온다.
    const query = text(q)?.replace(/…+$/, '').trim() || undefined;
    const data = need(
      await this.users.adminList({ q: query, sort: oneOf(sort, USER_SORTS, 'sort') ?? 'lastSeen' }, slice),
    );
    return { items: data.rows.map(toUser), pagination: paginationOf(slice, data.total) };
  }

  @Get(':id')
  @ApiOkResponse({ type: AdminUserDetailDto })
  @ApiNotFoundResponse({ description: '없는 사용자' })
  @ApiOperation({
    summary: '사용자 한 명 — 무엇을 물었고 얼마나 눌렀나',
    description: '대화 내용은 `/analytics/messages?userId={id}`.',
  })
  @ApiParam({ name: 'id', description: 'users.id' })
  async detail(@Param('id') id: string): Promise<AdminUserDetailDto> {
    const data = await this.users.adminFind(id);
    if (data === undefined) throw new NotFoundException(`사용자 ${id} 를 찾을 수 없다`);
    const { user, domains, recommendations, clicks, lastUtterance } = need(data);
    return {
      ...toUser(user),
      domains: Object.fromEntries(domains.map((d) => [d.domain, Number(d.n)])),
      recommendations,
      clicks,
      lastUtterance: lastUtterance
        ? { utterance: lastUtterance.utterance, createdAt: lastUtterance.created_at }
        : null,
    };
  }
}

function toUser(row: UserRow): AdminUserDto {
  return {
    id: row.id,
    userKey: maskUserKey(row.kakao_user_key),
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
    messageCount: Number(row.message_count),
  };
}
