import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';

import { burnPasswordCheck, hashPassword, verifyPassword } from '../../common/auth/password';
import { authSecretOf, signToken, verifyToken } from '../../common/auth/token';
import { bearerOf } from '../../common/guards/admin-token.guard';
import { AppConfig, CONFIG } from '../../config/app.config';
import { AccountRow, AccountsRepository } from '../database/repositories/accounts.repository';
import { BEARER_SCHEME } from '../../swagger';
import { AttemptLimiter } from './attempt-limiter';
import { AccountDto, LoginBody, LoginDto, SignupBody } from './auth.dto';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * 관리 화면 계정 — 가입·로그인·내 정보.
 *
 * **가입은 누구나 된다. 대신 가입하면 일반(user)이다.** 관리 API 는 admin 만 쓰고,
 * admin 으로 올리는 API 는 일부러 없다 — DB 에서 손으로 바꾼다
 * ([0004_accounts.sql](../../../db/mysql/0004_accounts.sql)). API 로 열어두면 그 API 를
 * 지키는 문제가 또 생긴다.
 *
 * 로그인하면 토큰(JWT)을 준다. 관리 API 는 `Authorization: Bearer <토큰>` 으로 부른다
 * ([AdminTokenGuard](../../common/guards/admin-token.guard.ts)).
 */
@ApiTags('계정')
@Controller('api/v1/auth')
export class AuthController {
  /** 로그인 실패: IP 하나당 15분에 10번. 성공하면 그 IP 의 기록을 지운다. */
  private readonly loginFailures = new AttemptLimiter(10, 15 * 60 * 1000);
  /** 가입: IP 하나당 1시간에 10번. */
  private readonly signups = new AttemptLimiter(10, 60 * 60 * 1000);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly accounts: AccountsRepository,
  ) {}

  @Post('signup')
  @ApiOperation({
    summary: '가입 — 일반(user) 계정이 만들어진다',
    description:
      '관리 API 를 쓰려면 DB 에서 role 을 admin 으로 바꿔야 한다:\n\n' +
      "`update accounts set role = 'admin' where email = '...';`",
  })
  @ApiCreatedResponse({ type: AccountDto })
  @ApiConflictResponse({ description: '이미 가입한 이메일' })
  @ApiTooManyRequestsResponse({ description: '같은 곳에서 가입을 너무 많이 시도했다' })
  async signup(@Body() body: SignupBody, @Req() req: Request): Promise<AccountDto> {
    this.ensureEnabled();
    const ip = clientIp(req);
    this.ensureNotBlocked(this.signups, ip);
    const { email, password } = credentials(body);

    this.signups.hit(ip);
    const created = await this.accounts.create(email, await hashPassword(password));
    if (created === 'duplicate') throw new ConflictException('이미 가입한 이메일이다');
    if (!created) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
    return toAccount(created);
  }

  @Post('login')
  @HttpCode(200)
  @ApiOperation({
    summary: '로그인 — 관리 API 에 쓸 토큰을 받는다',
    description:
      '받은 `accessToken` 을 `Authorization: Bearer …` 로 붙인다. Swagger 에서는 오른쪽 위 ' +
      '**Authorize → access-token** 에 넣는다.\n\n' +
      '**일반(user) 계정도 로그인은 된다.** 관리 API 만 403 이다 — 화면이 "권한 없음" 을 ' +
      '보여줄 수 있게 `account.role` 을 같이 준다.\n\n' +
      '이메일이 없을 때와 비밀번호가 틀렸을 때 **같은 401** 이다. 가입 여부가 새지 않게.',
  })
  @ApiOkResponse({ type: LoginDto })
  @ApiUnauthorizedResponse({ description: '이메일이나 비밀번호가 틀렸다' })
  @ApiTooManyRequestsResponse({ description: '실패가 너무 많다. 잠시 뒤에 다시 한다' })
  async login(@Body() body: LoginBody, @Req() req: Request): Promise<LoginDto> {
    const secret = this.ensureEnabled();
    const ip = clientIp(req);
    this.ensureNotBlocked(this.loginFailures, ip);
    const { email, password } = credentials(body);

    const account = await this.accounts.findByEmail(email);
    if (account === null) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
    const ok = account
      ? await verifyPassword(password, account.password_hash)
      : (await burnPasswordCheck(password), false);
    if (!account || !ok) {
      this.loginFailures.hit(ip);
      throw new UnauthorizedException('이메일이나 비밀번호가 틀렸다');
    }

    this.loginFailures.clear(ip);
    void this.accounts.touchLogin(account.id);
    const ttl = this.config.authTokenTtlMs;
    return {
      accessToken: signToken(secret, account.id, ttl),
      tokenType: 'Bearer',
      expiresIn: Math.floor(ttl / 1000),
      account: toAccount(account),
    };
  }

  @Get('me')
  @ApiBearerAuth(BEARER_SCHEME)
  @ApiOperation({
    summary: '지금 로그인한 계정',
    description: '화면을 새로 열었을 때 토큰이 아직 살아 있는지, 권한이 무엇인지 확인한다.',
  })
  @ApiOkResponse({ type: AccountDto })
  @ApiUnauthorizedResponse({ description: '토큰이 없거나 틀렸거나 만료됐다' })
  async me(@Req() req: Request): Promise<AccountDto> {
    const secret = this.ensureEnabled();
    const token = bearerOf(req);
    const claims = token ? verifyToken(secret, token) : null;
    if (!claims) throw new UnauthorizedException('토큰이 없거나 틀렸거나 만료됐다');

    const account = await this.accounts.findById(claims.sub);
    if (account === null) throw new ServiceUnavailableException('DB 를 쓸 수 없다');
    if (!account) throw new UnauthorizedException('없는 계정이다');
    return toAccount(account);
  }

  // ------------------------------------------------------------ 내부
  /** 서명 키가 없으면 로그인이 꺼진 서버다 — 관리 API 와 같은 규칙으로 404. */
  private ensureEnabled(): Buffer {
    const secret = authSecretOf(this.config);
    if (!secret) throw new NotFoundException();
    return secret;
  }

  private ensureNotBlocked(limiter: AttemptLimiter, ip: string): void {
    const wait = limiter.blockedFor(ip);
    if (wait) {
      throw new HttpException(
        `시도가 너무 많다. ${Math.ceil(wait / 60)}분 뒤에 다시 한다`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}

function credentials(body: SignupBody | undefined): { email: string; password: string } {
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!EMAIL.test(email) || email.length > 255) {
    throw new BadRequestException('email 이 이메일 꼴이 아니다');
  }
  if (password.length < 8 || password.length > 200) {
    throw new BadRequestException('password 는 8~200자다');
  }
  return { email, password };
}

/**
 * 요청한 사람의 IP. Cloudflare → nginx → 앱 순서라 `req.ip` 는 nginx 다.
 * nginx 가 넘겨주는 CF-Connecting-IP(Cloudflare 가 본 방문자) → X-Real-IP 순으로 본다.
 */
function clientIp(req: Request): string {
  return req.header('cf-connecting-ip') ?? req.header('x-real-ip') ?? req.ip ?? 'unknown';
}

function toAccount(row: AccountRow): AccountDto {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}
