/**
 * 응답에 넣을 링크 한 줄의 재료. 봇 메시지를 저장한 **뒤에** `v2_outbound_links` 행이
 * 되고(메시지 id 를 가리키므로), 카드에는 `/v2/r/{clickId}` 로 들어간다 (13장).
 */
export interface LinkSpec {
  kind: 'BOOKING' | 'FLIGHT' | 'MAP' | 'OFFICIAL';
  placeId: number | null;
  flightSearchId: number | null;
  /** 판매처. 지도·공식 홈페이지는 null — 애드픽을 거치지 않는다. */
  merchant: string | null;
  /** 사용자에게 열어줄 원본 주소 (날짜·인원 포함). 애드픽 캐시의 키. */
  sourceUrl: string;
  /** 날짜·인원을 뗀 주소. 애드픽 추적 코드용. */
  identityUrl: string | null;
  /** 버튼 글자 (항공권). 장소 줄은 쓰지 않는다. */
  label?: string;
}
