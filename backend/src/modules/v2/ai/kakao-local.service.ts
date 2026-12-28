import { Inject, Injectable, Logger } from '@nestjs/common';

import { FetchTimeoutError, fetchWithTimeout } from '../../../common/fetch';
import { AppConfig, CONFIG, kakaoLocalEnabled } from '../../../config/app.config';
import { editDistance, norm } from '../recommend/meta.service';

/**
 * 카카오 로컬 키워드 검색. **국내 장소가 실제로 있는지, 어디에 있는지를 여기서 정한다.**
 *
 * 모델은 "강릉에 뭐가 있나" 는 잘 알지만 좌표는 그럴듯하게 틀린다. 국내 지도 링크는
 * 좌표로 핀을 꽂는 주소라(`linkOf` 의 `map.kakao.com/link/map/이름,위도,경도`) 틀린
 * 좌표가 그대로 사용자 손에 간다 — 그리고 사용자는 **현장에서야** 그걸 안다.
 *
 * 그래서 국내는 이름만 모델에게 받고 좌표·주소·실존은 전부 이쪽이 답한다.
 * 여기서 못 찾은 후보는 **버린다.** 폐업·오타·모델이 지어낸 곳이 한 번에 걸러진다.
 *
 * ⚠️ **해외에는 쓰지 않는다.** 카카오맵은 해외 데이터가 거의 없어서 오사카성을 물으면
 *    빈손이거나 엉뚱한 국내 상호가 나온다. 해외 좌표는 모델이 주고, 지역 중심에서
 *    먼 것만 버린다 ([place-fill.service.ts](./place-fill.service.ts)).
 *
 * https://developers.kakao.com/docs/latest/ko/local/dev-guide#search-by-keyword
 */

const KEYWORD_URL = 'https://dapi.kakao.com/v2/local/search/keyword.json';

/** 한 번에 받아 볼 후보 수. 이름이 맞는 첫 줄만 쓰므로 많이 받을 이유가 없다. */
const SIZE = 5;
/** 음식점·카페는 주차장·지점이 앞에 섞여 나온다. 카카오 상한까지 받는다. */
const FOOD_SIZE = 15;

/** 관광명소·문화시설. 같은 이름의 음식점·학원보다 먼저 본다. */
const PREFERRED_GROUPS = new Set(['AT4', 'CT1']);

/**
 * 음식점(FD6)·카페(CE7)를 찾을 때의 엄격한 기준. 관광지 기준을 그대로 쓰면 "테라로사" 에
 * 주차장이, 강릉 맛집에 속초 지점이 들어온다 (주소에 "강원" 만 있어도 통과한다).
 *
 * - 업종이 음식점이나 카페인 것만. `prefer` 와 같은 업종을 먼저 본다 (빵집은 둘 중 어디든 있다)
 * - 이름은 품는 관계만. 한 글자 차이는 다른 가게다 (할매국밥 / 할배국밥)
 * - 주소는 넘겨받은 지역 이름이 그대로 들어 있어야 한다. 넓은 지역은 부르는 쪽이 뺀다
 */
export interface FoodMatch {
  prefer: 'FD6' | 'CE7';
}
const FOOD_GROUPS = new Set(['FD6', 'CE7']);

export interface KakaoPlace {
  /** 카카오가 가진 상호. 모델이 준 이름 대신 이것을 저장한다 — 지도와 글자가 맞는다. */
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  /** 카카오 장소 id. `v2_places.source_id` 가 되어 같은 곳이 두 번 들어가는 것을 막는다. */
  placeId: string;
  categoryName: string | null;
}

interface Document {
  id?: string;
  place_name?: string;
  category_name?: string;
  category_group_code?: string;
  address_name?: string;
  road_address_name?: string;
  x?: string;
  y?: string;
}

@Injectable()
export class V2KakaoLocalService {
  private readonly logger = new Logger(V2KakaoLocalService.name);

  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  get enabled(): boolean {
    return kakaoLocalEnabled(this.config);
  }

  /**
   * 이름으로 한 곳을 찾는다. `regionNames` 는 좁은 지역부터 넓은 지역 순이다
   * (애월 → 제주시 → 제주도). 주소에 그중 하나라도 들어 있어야 받아들인다.
   *
   * 못 찾으면 `null` 이고, 부르는 쪽은 그 후보를 버린다.
   */
  async find(name: string, regionNames: string[], food?: FoodMatch): Promise<KakaoPlace | null> {
    if (!this.enabled) throw new Error('KAKAO_LOCAL_REST_KEY 가 없어 국내 장소를 확인할 수 없다');
    const queries = regionNames.length ? [`${regionNames[0]} ${name}`, name] : [name];
    for (const query of queries) {
      const documents = await this.search(query, food ? FOOD_SIZE : SIZE);
      const picked = food ? pickFood(documents, name, regionNames, food) : pick(documents, name, regionNames);
      if (picked) return picked;
    }
    return null;
  }

  private async search(query: string, size: number): Promise<Document[]> {
    const url = `${KEYWORD_URL}?query=${encodeURIComponent(query)}&size=${size}`;
    try {
      return await fetchWithTimeout(
        url,
        { headers: { authorization: `KakaoAK ${this.config.kakaoLocalRestKey}` } },
        this.config.kakaoLocalTimeoutMs,
        async (res) => {
          if (!res.ok) {
            const detail = (await res.text().catch(() => '')).slice(0, 200);
            throw new Error(`kakao local HTTP ${res.status}: ${detail}`);
          }
          const body = (await res.json()) as { documents?: Document[] };
          return body.documents ?? [];
        },
      );
    } catch (err) {
      if (err instanceof FetchTimeoutError) {
        this.logger.warn(`kakao local timeout query=${query}`);
        return [];
      }
      throw err;
    }
  }
}

/**
 * 받아들일 줄 하나를 고른다. **이름과 지역이 둘 다 맞아야 한다.**
 *
 * 지역을 보는 이유: "중앙시장", "해수욕장" 같은 이름은 전국에 널려 있다. 강릉을 물었는데
 * 제천 중앙시장이 들어오면 카드에는 강릉으로 나가고 지도는 제천을 연다.
 */
export function pick(documents: Document[], wanted: string, regionNames: string[]): KakaoPlace | null {
  const matched = documents.filter((d) => nameMatches(d.place_name, wanted) && inRegion(d, regionNames));
  if (!matched.length) return null;
  const best =
    matched.find((d) => PREFERRED_GROUPS.has(d.category_group_code ?? '')) ?? matched[0];
  return toPlace(best);
}

/** 음식점·카페 한 곳. 기준은 `FoodMatch` 에 있다. */
export function pickFood(
  documents: Document[],
  wanted: string,
  regionNames: string[],
  food: FoodMatch,
): KakaoPlace | null {
  const target = norm(wanted);
  const areas = regionNames.map(norm).filter((n) => n.length >= 2);
  if (!target) return null;
  const scored = documents.flatMap((d) => {
    const name = norm(d.place_name ?? '');
    const address = norm(`${d.address_name ?? ''} ${d.road_address_name ?? ''}`);
    const area = areas.findIndex((n) => address.includes(n));
    if (!name || !(name.includes(target) || target.includes(name))) return [];
    if (!FOOD_GROUPS.has(d.category_group_code ?? '') || area < 0) return [];
    // 작을수록 좋다: 좁은 지역 → 이름이 똑같은 것 → 물어본 업종. 같으면 카카오 순서.
    return [{ d, rank: area * 4 + (name === target ? 0 : 2) + (d.category_group_code === food.prefer ? 0 : 1) }];
  });
  if (!scored.length) return null;
  return toPlace(scored.reduce((a, b) => (b.rank < a.rank ? b : a)).d);
}

function toPlace(best: Document): KakaoPlace | null {
  const lat = Number(best.y);
  const lng = Number(best.x);
  if (!best.id || !best.place_name || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return {
    name: best.place_name,
    address: best.road_address_name || best.address_name || null,
    lat,
    lng,
    placeId: best.id,
    categoryName: best.category_name ?? null,
  };
}

/**
 * 모델이 말한 이름과 카카오 상호가 같은 곳인가.
 *
 * 글자까지 같기를 바라면 거의 다 버리게 된다 — 카카오는 "경포해수욕장" 을
 * "경포해변" 으로, "오죽헌" 을 "강릉 오죽헌" 으로 들고 있다. 한쪽이 다른 쪽을
 * 품고 있거나, 짧은 이름이 한 글자쯤 어긋난 정도면 같은 곳으로 본다.
 */
export function nameMatches(got: string | undefined, wanted: string): boolean {
  const a = norm(got ?? '');
  const b = norm(wanted);
  if (!a || !b) return false;
  if (a.includes(b) || b.includes(a)) return true;
  const longer = Math.max(a.length, b.length);
  return longer >= 4 && editDistance(a, b) <= (longer >= 8 ? 2 : 1);
}

/** 주소에 지역 이름이 들어 있는가. 좁은 지역이 안 맞으면 위 지역으로 올라가며 본다. */
function inRegion(doc: Document, regionNames: string[]): boolean {
  if (!regionNames.length) return true;
  const address = norm(`${doc.address_name ?? ''} ${doc.road_address_name ?? ''}`);
  if (!address) return false;
  return regionNames.some((name) => {
    const n = norm(name);
    // "제주도" 는 주소에 "제주특별자치도" 로 들어 있다. 접미사를 떼고도 본다.
    const trimmed = n.replace(/(특별자치도|특별시|광역시|자치도|자치시|도|시|군|구|읍|면|동)$/, '');
    return (n.length >= 2 && address.includes(n)) || (trimmed.length >= 2 && address.includes(trimmed));
  });
}
