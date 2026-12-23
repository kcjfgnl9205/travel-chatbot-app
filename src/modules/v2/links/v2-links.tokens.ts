/**
 * v2 용 AffiliateService 인스턴스. v1 서비스 코드를 그대로 쓰되 캐시 테이블만
 * `v2_affiliate_links` 로 바꾼 것이라, v1 의 `AffiliateService` 토큰과 섞이지 않게 따로 둔다.
 */
export const V2_AFFILIATE = Symbol('V2_AFFILIATE');
