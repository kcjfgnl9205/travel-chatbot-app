import type { Place } from '../model/types'

export interface MapLink {
  label: '카카오맵' | '구글맵'
  url: string
}

/**
 * 지도에서 보는 주소. 카카오로 확인해 등록한 곳(`source=kakao`)은 장소 번호가 있어 상세
 * 페이지로 바로 간다. 해외와 직접 등록한 곳은 번호가 없어 구글맵에서 이름 + 지역으로 찾는다
 * — 챗봇 카드의 해외 링크(서버 `common/maps-url.ts`)와 같은 방식이다.
 */
export function mapLinkOf(
  place: Pick<Place, 'name' | 'regionName' | 'source' | 'sourceId'>,
): MapLink {
  if (place.source === 'kakao' && /^\d+$/.test(place.sourceId ?? '')) {
    return { label: '카카오맵', url: `https://place.map.kakao.com/${place.sourceId}` }
  }
  const query = [place.name, place.regionName].filter(Boolean).join(' ')
  return {
    label: '구글맵',
    url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`,
  }
}
