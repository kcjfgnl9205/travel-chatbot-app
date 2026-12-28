import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiSecurity,
  ApiServiceUnavailableResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Request } from 'express';

import { need } from '../../common/admin-query';
import { AdminTokenGuard, adminActorOf } from '../../common/guards/admin-token.guard';
import { BEARER_SCHEME, DEBUG_TOKEN_SCHEME } from '../../swagger';
import { BotMessagesRepository } from '../database/repositories/bot-messages.repository';
import { BotMessagesService } from './bot-messages.service';
import {
  MESSAGE_CATALOG,
  MESSAGE_FORMATS,
  MessageDef,
  checkMessage,
  currentText,
  isCustomized,
  messageDef,
  normalize,
  previewOf,
} from './catalog';
import {
  BotMessageBody,
  BotMessageDto,
  BotMessageListDto,
  BotMessagePreviewDto,
} from './bot-messages-admin.dto';

/**
 * 관리 화면 "봇 문구 관리" — 카톡 봇이 보내는 고정 안내 문구를 고친다.
 *
 * 고칠 수 있는 문구는 정해져 있다([catalog.ts](./catalog.ts)). 날짜 되묻기·항공권 노선 안내처럼
 * 조건에 따라 문장을 조립하는 문구는 여기 없다.
 *
 * 저장하면 **바로** 봇에 반영된다(재시작 없음). 되돌리면 기본 문구로 돌아간다.
 */
@ApiTags('봇 문구 관리')
@ApiBearerAuth(BEARER_SCHEME)
@ApiSecurity(DEBUG_TOKEN_SCHEME)
@ApiForbiddenResponse({ description: '로그인은 됐지만 관리자(admin)가 아니다' })
@ApiUnauthorizedResponse({ description: '로그인 토큰·X-Debug-Token 이 없거나 틀렸다' })
@ApiServiceUnavailableResponse({ description: 'DB 를 쓸 수 없다' })
@UseGuards(AdminTokenGuard)
@Controller('api/v1/admin/messages')
export class BotMessagesAdminController {
  constructor(
    private readonly repo: BotMessagesRepository,
    private readonly service: BotMessagesService,
  ) {}

  @Get()
  @ApiOkResponse({ type: BotMessageListDto })
  @ApiOperation({
    summary: '봇 문구 전체',
    description:
      '고칠 수 있는 문구 전부(25개 안팎이라 페이지를 나누지 않는다). `group` 으로 묶어 보여준다.\n\n' +
      '편집 화면에는 `caution`(고칠 때 지킬 것)과 `placeholders`(쓸 수 있는 빈칸)를 꼭 같이 보여준다.',
  })
  async list(): Promise<BotMessageListDto> {
    // 다른 서버에서 방금 고친 것까지 보이게 읽고 시작한다. 못 읽어도 지금 값으로 보여준다.
    await this.service.reload();
    return { items: MESSAGE_CATALOG.map((m) => this.toDto(m)) };
  }

  @Post(':key/preview')
  @HttpCode(200)
  @ApiOkResponse({ type: BotMessagePreviewDto })
  @ApiBadRequestResponse({ description: '저장할 수 없는 문구 — message 에 이유가 줄마다 온다' })
  @ApiNotFoundResponse({ description: '없는 문구 키' })
  @ApiParam({ name: 'key', example: 'search.started' })
  @ApiOperation({
    summary: '저장하지 않고 미리보기',
    description: '저장할 때와 같은 검사를 한다. 통과하면 예시 값으로 채운 모양을 준다.',
  })
  preview(@Param('key') key: string, @Body() body: BotMessageBody): BotMessagePreviewDto {
    const found = defOf(key);
    const text = validated(found, body);
    const preview = previewOf(found, text);
    return { preview, length: preview.length, maxLength: MESSAGE_FORMATS[found.format].max };
  }

  @Patch(':key')
  @ApiOkResponse({ type: BotMessageDto, description: '고친 뒤의 문구' })
  @ApiBadRequestResponse({ description: '저장할 수 없는 문구 — message 에 이유가 줄마다 온다' })
  @ApiNotFoundResponse({ description: '없는 문구 키' })
  @ApiParam({ name: 'key', example: 'search.started' })
  @ApiOperation({
    summary: '문구 고치기',
    description:
      '저장하면 바로 봇에 반영된다.\n\n' +
      '거부하는 경우(400): 비었다 · 그 문구에 없는 빈칸을 썼다 · 꼭 있어야 할 빈칸이 빠졌다 · ' +
      '예시 값으로 채웠을 때 카카오 글자 수를 넘는다.\n\n' +
      '기본 문구와 똑같이 저장하면 "고친 것" 으로 남지 않고 기본 문구로 돌아간다.',
  })
  async update(
    @Param('key') key: string,
    @Body() body: BotMessageBody,
    @Req() req: Request,
  ): Promise<BotMessageDto> {
    const found = defOf(key);
    const text = validated(found, body);
    // 기본 문구와 같으면 행을 남기지 않는다 — 나중에 기본 문구가 바뀌면 그걸 따라가야 한다.
    if (text === normalize(found.defaultText)) need(await this.repo.remove(key));
    else need(await this.repo.save(key, text, adminActorOf(req)));
    await this.reloadAfterWrite();
    return this.toDto(found);
  }

  @Delete(':key')
  @ApiOkResponse({ type: BotMessageDto, description: '되돌린 뒤의 문구 (= 기본 문구)' })
  @ApiNotFoundResponse({ description: '없는 문구 키' })
  @ApiParam({ name: 'key', example: 'search.started' })
  @ApiOperation({ summary: '기본 문구로 되돌리기', description: '고친 적 없는 문구도 그대로 성공한다.' })
  async reset(@Param('key') key: string): Promise<BotMessageDto> {
    const found = defOf(key);
    need(await this.repo.remove(key));
    await this.reloadAfterWrite();
    return this.toDto(found);
  }

  /** 저장은 됐는데 다시 읽기를 못 했으면 503 — "저장됨" 으로 보이는데 봇은 옛 문구를 쓰면 안 된다. */
  private async reloadAfterWrite(): Promise<void> {
    if (!(await this.service.reload())) need(null);
  }

  private toDto(found: MessageDef): BotMessageDto {
    const text = currentText(found.key);
    const customized = isCustomized(found.key);
    const row = customized ? this.service.rowOf(found.key) : undefined;
    return {
      key: found.key,
      group: found.group,
      label: found.label,
      when: found.when,
      caution: found.caution,
      format: MESSAGE_FORMATS[found.format].label,
      maxLength: MESSAGE_FORMATS[found.format].max,
      placeholders: found.placeholders.map((p) => ({ ...p })),
      required: found.required.map((g) => [...g]),
      text,
      defaultText: found.defaultText,
      customized,
      preview: previewOf(found, text),
      updatedBy: row?.updated_by ?? null,
      updatedAt: row?.updated_at ?? null,
    };
  }
}

function defOf(key: string): MessageDef {
  const found = messageDef(key);
  if (!found) throw new NotFoundException(`없는 문구 키다: ${key}`);
  return found;
}

/** body 를 검사해 저장할 모양으로. 틀리면 400 (이유를 줄마다). */
function validated(found: MessageDef, body: BotMessageBody | undefined): string {
  if (typeof body?.text !== 'string') throw new BadRequestException('text(문자열)가 필요하다');
  const problems = checkMessage(found, body.text);
  if (problems.length) throw new BadRequestException(problems);
  return normalize(body.text);
}
