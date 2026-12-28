import { Controller, Get, Header, Query } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';

import { V2PlacesRepository } from '../db/places.repository';
import { CREDITS_PAGE_SIZE, creditsHtml } from './photo-credits';

/** 주소창에 큰 수를 넣어도 DB 가 멀리 건너뛰지 않게 막는다. */
const MAX_PAGE = 1000;

/**
 * `GET /v2/photo-credits` — 사진 출처와 저작권. **로그인 없이 누구나 본다.**
 * 사람이 보는 HTML 이라 API 문서에는 넣지 않는다.
 */
@ApiExcludeController()
@Controller('v2')
export class V2PhotoCreditsController {
  constructor(private readonly places: V2PlacesRepository) {}

  @Get('photo-credits')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'public, max-age=300')
  async page(@Query('page') raw?: string): Promise<string> {
    const n = Number(raw);
    const page = Number.isInteger(n) && n >= 1 && n <= MAX_PAGE ? n : 1;
    // 한 줄 더 읽어 다음 쪽이 있는지 본다.
    const rows = await this.places.photoCredits(CREDITS_PAGE_SIZE + 1, (page - 1) * CREDITS_PAGE_SIZE);
    return creditsHtml(rows.slice(0, CREDITS_PAGE_SIZE), page, rows.length > CREDITS_PAGE_SIZE);
  }
}
