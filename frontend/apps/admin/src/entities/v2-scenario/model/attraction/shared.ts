import type { KakaoBubble, KakaoListItem } from '../types'

/** 되묻는 말 끝에 붙는 예시 문장(`EXAMPLES.place`). */
export const PLACE_EXAMPLE = '예) 강릉 바다 보이는 카페 추천해줘'

/** 카드 밑 안내. 서버(`placesNotice`)가 이 차례로 붙인다. */
export const FILLING = '지금 더 찾아보고 있어요. 잠시 뒤에 다시 물어봐 주세요.'
export const WIDENED = '가까운 곳이 적어 5.0km 안에서 찾았어요.'
export const UNCONFIRMED = '"확인 필요" 표시는 시설 정보가 확인되지 않은 곳이에요.'

/** 썸네일 자리 그림. 사례는 문서라 실제 사진을 부르지 않는다. */
const PHOTO = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48"><path fill="#bae6fd" d="M0 0h48v48H0z"/><circle cx="35" cy="13" r="5" fill="#fde68a"/><path fill="#6ee7b7" d="M0 40 16 20l12 14 7-8 13 14v8H0z"/></svg>',
)}`

/** 사진이 있는 줄. 줄을 누르면 지도가 열린다(국내 카카오맵, 해외 구글맵). */
export function withPhoto(title: string, description: string): KakaoListItem {
  return { title, description, imageUrl: PHOTO }
}

/** 장소 추천은 목록 카드 + (있으면) 안내 + 멘션이다. */
export function placesReply(
  header: string,
  items: KakaoListItem[],
  notices: string[] = [],
): KakaoBubble[] {
  const notice: KakaoBubble[] = notices.length ? [{ kind: 'text', text: notices.join('\n') }] : []
  return [{ kind: 'listCard', header, items }, ...notice, { kind: 'mention' }]
}
