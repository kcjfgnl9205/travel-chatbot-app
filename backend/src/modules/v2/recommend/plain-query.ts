import { CategoryRow, RegionRow, ancestorNames, norm } from './meta.service';

/** 종류를 부르는 다른 말. 종류 이름(`v2_categories.name`)은 따로 더한다. */
const CATEGORY_WORDS = [
  '관광지', '관광', '관광명소', '명소', '여행지', '볼거리', '가볼만한곳', '가볼곳', '갈만한곳', '갈곳', '놀거리',
  '바다', '해변', '해수욕장', '바닷가', '맛집', '음식점', '식당', '먹거리', '카페', '숙소', '숙박',
];

/** 조건이 아닌 말. "유명한" 은 인기도로 답하면 되므로 여기 둔다. */
const FILLER_WORDS = [
  '추천', '알려', '소개', '찾아', '보여', '말해', '어디', '어디야', '어디가', '어때', '뭐', '뭐가', '있어', '있나요', '있을까', '있을까요',
  '해', '해줘', '해주세요', '해줄래', '줘', '주세요', '줄래', '부탁해', '부탁해요', '좀', '곳', '장소', '여행', '국내', '여기', '한번',
  '가볼', '가볼만한', '갈', '갈만한', '만한', '좋은', '유명한', '인기', '인기있는', '있는', '대표', '대표적인', '및', '그리고',
];

/** "추천해줘" · "알려주세요" 처럼 뒤가 여러 모양으로 바뀌는 말. */
const FILLER_STEM = /^(추천|알려|소개|찾아|보여|부탁)/;
const PARTICLE = /(에서는|에서|으로|이랑|에는|에|의|을|를|은|는|이|가|로|과|와|도)$/;

/**
 * "강릉 바다 추천해 주세요" 처럼 **지역과 종류 말고는 아무 조건이 없는** 질문인가.
 *
 * 이런 질문에서 문장 유사도는 뜻이 아니라 장소 글에 지역·종류 이름이 얼마나 들어 있는지를
 * 잰다. 후보끼리 차이가 거의 없는 값을 0~1 로 펴므로 대표 해변이 꼴찌가 되기도 한다.
 *
 * ⚠️ 모르는 말이 하나라도 남으면 false 다. "제주 흑돼지 맛집" 의 "흑돼지" 는 태그에 없어서
 *    유사도로만 찾을 수 있다 — 조건을 놓치느니 원래 비율로 두는 편이 낫다.
 */
export function isPlainQuery(
  text: string,
  region: RegionRow | null,
  meta: { regions: RegionRow[]; categories: CategoryRow[] },
): boolean {
  const known = new Set([...CATEGORY_WORDS, ...FILLER_WORDS, ...meta.categories.map((c) => c.name)].map(norm));
  if (region) {
    for (const name of [...ancestorNames(region, meta.regions), ...(region.aliases ?? [])]) {
      // 지역 이름이 두 낱말일 수 있다 ("전주 한옥마을").
      for (const word of [name, ...name.split(/\s+/)]) if (word) known.add(norm(word));
    }
  }
  const words = text.split(/[\s.,!?~·'"()]+/).map(norm).filter(Boolean);
  if (!words.length) return false;
  return words.every((w) => known.has(w) || FILLER_STEM.test(w) || known.has(w.replace(PARTICLE, '')));
}
