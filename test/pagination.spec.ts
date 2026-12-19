import { BadRequestException } from '@nestjs/common';

import { pageOf, paginationOf } from '../src/common/pagination';

/** 목록 API 공통 규칙 — docs/PAGINATION.md */
describe('페이지네이션', () => {
  it('안 주면 1페이지·20줄', () => {
    expect(pageOf()).toEqual({ page: 1, pageSize: 20, limit: 20, offset: 0 });
    expect(pageOf('', ' ')).toEqual({ page: 1, pageSize: 20, limit: 20, offset: 0 });
  });

  it('page 는 1부터, offset 은 (page-1)×pageSize', () => {
    expect(pageOf('3', '50')).toEqual({ page: 3, pageSize: 50, limit: 50, offset: 100 });
  });

  it('이상한 값은 조용히 고치지 않고 400', () => {
    for (const [page, size] of [['0', '20'], ['-1', '20'], ['1.5', '20'], ['abc', '20'], ['1', '0'], ['1', '101']]) {
      expect(() => pageOf(page, size)).toThrow(BadRequestException);
    }
    expect(() => pageOf('1', '60', { maxSize: 50 })).toThrow(BadRequestException);
  });

  it('응답 메타 — 전체 페이지 수·다음 페이지 유무', () => {
    expect(paginationOf(pageOf('1', '20'), 41)).toEqual({ page: 1, pageSize: 20, total: 41, totalPages: 3, hasNext: true });
    expect(paginationOf(pageOf('3', '20'), 41)).toMatchObject({ totalPages: 3, hasNext: false });
    expect(paginationOf(pageOf('1', '20'), 0)).toEqual({ page: 1, pageSize: 20, total: 0, totalPages: 0, hasNext: false });
    // 마지막 페이지를 넘어도 에러가 아니다 — 빈 목록과 함께 전체 수를 준다.
    expect(paginationOf(pageOf('9', '20'), 41)).toMatchObject({ page: 9, hasNext: false });
  });
});
