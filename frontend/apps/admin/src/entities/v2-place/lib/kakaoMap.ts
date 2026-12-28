/**
 * 카카오맵 장소 상세 주소. 카카오로 확인해 등록한 곳(`source=kakao`)만 장소 번호가 있다 —
 * 해외와 직접 등록한 곳은 null 이다.
 */
export function kakaoPlaceUrl(place: {
  source: string | null
  sourceId: string | null
}): string | null {
  if (place.source !== 'kakao' || !place.sourceId || !/^\d+$/.test(place.sourceId)) return null
  return `https://place.map.kakao.com/${place.sourceId}`
}
