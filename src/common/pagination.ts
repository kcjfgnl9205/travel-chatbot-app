import { BadRequestException, applyDecorators } from '@nestjs/common';
import { ApiProperty, ApiQuery } from '@nestjs/swagger';

/**
 * **목록 API 의 페이지네이션 규칙.** 새 목록 API 는 전부 이걸 쓴다.
 * 규칙과 이유는 [docs/PAGINATION.md](../../docs/PAGINATION.md).
 *
 *   요청  ?page=1&pageSize=20          (page 는 1부터)
 *   응답  { items: [...], pagination: { page, pageSize, total, totalPages, hasNext } }
 */

export interface PageOptions {
  /** pageSize 를 안 줬을 때. */
  defaultSize?: number;
  /** pageSize 상한. 넘기면 400. */
  maxSize?: number;
}

/** 요청에서 읽은 페이지. 레포지토리에는 `limit`·`offset` 으로 넘긴다. */
export interface PageRequest {
  page: number;
  pageSize: number;
  limit: number;
  offset: number;
}

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/**
 * `?page`·`?pageSize` → 페이지.
 *
 * ⚠️ **이상한 값은 400 이다. 조용히 고치지 않는다.** `pageSize=1000` 을 100 으로 잘라
 *    주면, 화면은 1000 줄을 받은 줄 알고 "다음 페이지 없음" 으로 그린다 — 데이터가
 *    빠졌는데 아무도 모른다.
 */
export function pageOf(rawPage?: string, rawSize?: string, opts: PageOptions = {}): PageRequest {
  const max = opts.maxSize ?? MAX_PAGE_SIZE;
  const page = intOf(rawPage, 1, 'page');
  const pageSize = intOf(rawSize, opts.defaultSize ?? DEFAULT_PAGE_SIZE, 'pageSize');
  if (page < 1) throw new BadRequestException('page 는 1 이상이다');
  if (pageSize < 1 || pageSize > max) throw new BadRequestException(`pageSize 는 1~${max} 다`);
  return { page, pageSize, limit: pageSize, offset: (page - 1) * pageSize };
}

function intOf(raw: string | undefined, fallback: number, name: string): number {
  const value = raw?.trim();
  if (!value) return fallback;
  if (!/^\d+$/.test(value)) throw new BadRequestException(`${name} 는 정수다: ${raw}`);
  return Number(value);
}

export class PaginationDto {
  @ApiProperty({ description: '지금 페이지 (1부터)', example: 1 })
  page!: number;

  @ApiProperty({ description: '페이지 크기', example: 20 })
  pageSize!: number;

  @ApiProperty({ description: '조건에 맞는 전체 수 (모든 페이지 합)', example: 137 })
  total!: number;

  @ApiProperty({ description: '전체 페이지 수. total 이 0 이면 0', example: 7 })
  totalPages!: number;

  @ApiProperty({ description: '다음 페이지가 있나', example: true })
  hasNext!: boolean;
}

export function paginationOf(req: PageRequest, total: number): PaginationDto {
  const totalPages = Math.ceil(total / req.pageSize);
  return {
    page: req.page,
    pageSize: req.pageSize,
    total,
    totalPages,
    hasNext: req.page < totalPages,
  };
}

/** 스웨거에 `page`·`pageSize` 를 적는다. 컨트롤러 메서드에 `@Paginated()` 로 붙인다. */
export const Paginated = (opts: PageOptions = {}) =>
  applyDecorators(
    ApiQuery({ name: 'page', required: false, description: '1부터. 기본 1', example: 1 }),
    ApiQuery({
      name: 'pageSize',
      required: false,
      description: `한 페이지에 몇 개씩 (n개씩 보기). 기본 ${opts.defaultSize ?? DEFAULT_PAGE_SIZE}, 최대 ${opts.maxSize ?? MAX_PAGE_SIZE}. 넘기면 400`,
      example: opts.defaultSize ?? DEFAULT_PAGE_SIZE,
    }),
  );
