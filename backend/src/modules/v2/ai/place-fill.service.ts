import { Inject, Injectable, Logger } from '@nestjs/common';

import { clip, text } from '../../../common/parse';
import { AppConfig, CONFIG } from '../../../config/app.config';
import { OpenAiService, parseJsonLoose } from '../../openai/openai.service';
import { FillTarget, NO_CONDITION, V2FillRepository } from '../db/fill.repository';
import { V2PlacesRepository } from '../db/places.repository';
import { ancestorNames, Meta, norm, RegionRow, resolveRegion, subtreeIds, V2MetaService } from '../recommend/meta.service';
import { toBuffer, V2EmbeddingService } from './embedding.service';
import { KakaoPlace, V2KakaoLocalService } from './kakao-local.service';
import { cleanTags, MAX_TAGS, PlaceForText, sourceTextOf } from './place-enrich.service';
import { V2PlaceImageService } from './place-image.service';

export { ancestorNames };

/**
 * 비어 있는 지역을 채운다 (DESIGN.md 11장).
 *
 * **역할을 셋으로 쪼갰다** — 어느 하나가 전부를 하면 틀린 데이터가 조용히 들어온다.
 *
 * | 무엇 | 누가 | 왜 |
 * |---|---|---|
 * | 어디가 갈 만한가 (이름·설명·느낌) | 모델 | 유명한 곳은 이미 알고 있다 |
 * | 실제로 있는가, 어디인가 (주소·좌표) | 카카오 로컬 (국내) | 모델의 좌표는 그럴듯하게 틀린다 |
 * | 순위 | 코드 | 모델이 낸 순서를 인기도로 옮길 뿐이다 |
 *
 * ⚠️ **웹 검색을 쓰지 않는다.** v1 에서 재 본 값으로 도시 하나에 $0.05~0.1 인데,
 *    학습 지식만 쓰면 $0.002 다. 유명한 관광지는 모델이 이미 알고 있어 차이가 그만큼
 *    나지 않는다 — 대신 **최근에 생긴 곳은 모른다.** 그건 관리 화면에서 넣는다.
 *
 * ⚠️ **공식 홈페이지 주소를 모델에게 받지 않는다.** 모델은 그럴듯한 주소를 지어내고
 *    (호텔 예약 링크에서 확인된 것), 지어낸 주소는 404 로 사용자 손에 간다.
 *    `official_url` 은 사람이 넣을 때만 찬다.
 *
 * 들어온 장소는 전부 `verify_status = 'AUTO'` 다. 추천 점수가 깎이고(×0.9)
 * 관리 화면에 "검수 전" 으로 보인다. 카드에는 표시하지 않는다 (18-2).
 */

/** 지금 채울 수 있는 종류. 늘릴 때는 여기 한 줄과 `what` 한 문장이면 된다. */
export const FILL_SPECS = {
  ATTRACTION: {
    label: '관광지',
    what: '명소·자연·전망대·박물관·테마파크처럼 여행자가 일부러 찾아가는 곳',
    detail: 'attraction' as const,
    fixedType: null as string | null,
    stayMinutes: 90,
  },
  BEACH: {
    label: '바다',
    what: '해수욕장·해변·바다가 보이는 산책로처럼 바다를 보러 가는 곳',
    detail: 'attraction' as const,
    // 바다도 v2_attraction_details 를 같이 쓴다 (4장). 종류는 늘 자연이다.
    fixedType: 'NATURE' as string | null,
    stayMinutes: 60,
  },
} as const;

export type FillCategory = keyof typeof FILL_SPECS;

/**
 * 밖에서 만든 것만 받는 종류 (`places/import`). **`FILL_SPECS` 에 넣지 않는 것은 일부러다** —
 * 거기 넣으면 맛집을 물을 때마다 우리 모델이 채우기 시작하는데, 폐업이 잦아 학습 지식이
 * 가장 잘 틀리는 종류다. 웹 검색을 하는 에이전트가 만든 것만 받는다.
 */
const FOOD_SPECS = {
  RESTAURANT: { detail: null, fixedType: null, stayMinutes: 60, kakaoGroup: 'FD6' as const },
  CAFE: { detail: null, fixedType: null, stayMinutes: 60, kakaoGroup: 'CE7' as const },
} as const;

type FoodCategory = keyof typeof FOOD_SPECS;
export type ImportCategory = FillCategory | FoodCategory;

const IMPORT_SPECS = { ...FILL_SPECS, ...FOOD_SPECS };

export const IMPORT_CATEGORIES = Object.keys(IMPORT_SPECS) as ImportCategory[];

export const isImportCategory = (code: string): code is ImportCategory => code in IMPORT_SPECS;

const isFood = (category: ImportCategory): category is FoodCategory => category in FOOD_SPECS;

export const FILL_CATEGORIES = Object.keys(FILL_SPECS) as FillCategory[];

export const isFillCategory = (code: string): code is FillCategory => code in FILL_SPECS;

export const ATTRACTION_TYPES = ['NATURE', 'HISTORY', 'MUSEUM', 'THEMEPARK', 'VIEWPOINT', 'ETC'] as const;

/** 설명은 카드에 안 나가고 임베딩 문장에만 들어간다. 길면 다른 칸이 묻히므로 짧게 받는다. */
const MAX_DESCRIPTION = 120;
const MAX_NAME = 100;
const MAX_NAME_LOCAL = 200;
const MAX_ADDRESS = 255;
const MAX_MENU = 5;

/** 한 번에 받을 장소 수 상한. 지역 하나 몫이다 — 그보다 많으면 지역이 섞였다는 뜻이다. */
export const MAX_IMPORT = 100;

export class FillUnavailableError extends Error {}

const INSTRUCTIONS = `너는 한국인 여행자를 위한 장소 목록을 만드는 사람이다.
- 주어진 지역에서 여행자가 실제로 찾아가는 곳만 고르고, 가장 유명한 곳을 앞에 둔다.
- ⚠️ 확실하지 않으면 넣지 마라. 폐업·폐관했거나 있는지 불확실한 곳은 뺀다.
- ⚠️ 요청한 개수를 억지로 채우지 마라. 확실한 곳이 적으면 적게 내는 편이 낫다.
- 이름은 한국인이 지도에서 검색할 법한 표준 표기로 쓴다 (성산일출봉, 오사카성).
  지역 이름을 앞에 다시 붙이지 않는다.
- 이미 등록된 곳은 다시 내지 않는다.
- 설명은 한 줄로, 어떤 곳인지만 적는다. 광고 문구와 감탄사를 쓰지 않는다.
- 태그는 주어진 목록에서만 고른다. 한 곳에 5~10개, score 는 0~1 이다.
- 입장료·예약 여부·추천 시간대는 확실할 때만 적고 모르면 null 로 둔다.
- 좌표는 그 장소의 실제 위도·경도다. 모르면 지어내지 말고 지역 중심에 가깝게라도 적는다.
- 인사말·설명을 쓰지 말고 결과 JSON 만 낸다.`;

export interface FillProposal {
  name: string;
  nameLocal: string | null;
  /** 영문 이름. 사진 찾기에 쓴다. */
  nameEn: string | null;
  area: string | null;
  description: string | null;
  attractionType: string;
  admissionFee: number | null;
  needBooking: boolean | null;
  bestTime: string | null;
  indoor: boolean | null;
  stayMinutes: number | null;
  /** 1(저렴)~4(고가). 맛집·카페. */
  priceLevel: number | null;
  /** 대표메뉴. 맛집·카페. */
  menu: string[];
  lat: number | null;
  lng: number | null;
  tags: { name: string; score: number }[];
}

/** 뽑아만 본 후보 하나. 화면이 체크박스로 보여주고, 고른 것을 `places/import` 로 돌려보낸다. */
export interface SuggestItem {
  /** `places/import` 의 한 줄 그대로. 국내는 이름·좌표가 카카오 값으로 바뀌어 있다. */
  place: FillProposal;
  /** OK 넣을 수 있다 · DUPLICATE 이미 있다 · DROPPED 확인 못 했다 */
  status: 'OK' | 'DUPLICATE' | 'DROPPED';
  reason: string | null;
  /** 카카오(국내)나 좌표 확인(해외)이 돌려준 값. 화면이 주소를 보여줄 때 쓴다. */
  resolved: { name: string; address: string | null; lat: number; lng: number; source: string; sourceId: string | null } | null;
}

export interface SuggestResult {
  regionId: number;
  regionName: string;
  category: string;
  /** 모델이 말한 지역 중심. 해외면 `import` 에 그대로 같이 보내야 거리로 거를 수 있다. */
  center: { lat: number; lng: number } | null;
  candidates: SuggestItem[];
}

export interface FillResult {
  regionId: number;
  regionName: string;
  category: string;
  /** 모델이 낸 수. */
  found: number;
  /** 실제로 들어간 수. */
  saved: number;
  /** 왜 빠졌나 — 이름별 한 줄. 관리 화면이 그대로 보여준다. */
  dropped: { name: string; reason: string }[];
  /** 이번에 아무것도 하지 않았다 (다른 서버가 돌고 있거나 최근에 끝냈다). */
  skipped: boolean;
}

@Injectable()
export class V2PlaceFillService {
  private readonly logger = new Logger(V2PlaceFillService.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly fills: V2FillRepository,
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
    private readonly openai: OpenAiService,
    private readonly embeddings: V2EmbeddingService,
    private readonly kakaoLocal: V2KakaoLocalService,
    private readonly images: V2PlaceImageService,
  ) {}

  /** 모델이 없으면 아무것도 못 한다. 국내는 카카오 로컬까지 있어야 한다. */
  get enabled(): boolean {
    return this.openai.enabled;
  }

  /**
   * 지역 하나, 종류 하나를 채운다.
   *
   * 끝까지 가거나 중간에 실패하거나, **둘 다 기록을 남긴다** — 남기지 않으면 그
   * 조건은 10분 동안 아무도 다시 못 돈다 (잠금이 `RUNNING` 인 채로 남는다).
   */
  async fillRegion(regionId: number, category: FillCategory): Promise<FillResult> {
    if (!this.enabled) throw new FillUnavailableError('OPENAI_API_KEY 가 없어 장소를 채울 수 없다');
    const meta = await this.meta.get();
    const region = meta.regions.find((r) => r.id === regionId);
    if (!region) throw new FillUnavailableError(`없는 지역: ${regionId}`);

    const domestic = region.country_code === 'KR';
    if (domestic && !this.kakaoLocal.enabled) {
      throw new FillUnavailableError(
        'KAKAO_LOCAL_REST_KEY 가 없어 국내 장소를 확인할 수 없다 (좌표를 모델에게 받지 않는다)',
      );
    }

    const empty: FillResult = {
      regionId,
      regionName: region.name,
      category,
      found: 0,
      saved: 0,
      dropped: [],
      skipped: true,
    };
    const claimed = await this.fills.claim(regionId, category, NO_CONDITION, this.config.v2FillRedoDays);
    if (!claimed) {
      this.logger.log(`fill skipped region=${region.name} category=${category} (이미 돌고 있거나 최근에 끝냈다)`);
      return empty;
    }

    try {
      const result = await this.run(region, category, meta, domestic);
      await this.fills.finish(regionId, category, NO_CONDITION, 'DONE', result.found, result.saved);
      this.logger.log(
        `fill done region=${region.name} category=${category} found=${result.found} saved=${result.saved}`,
      );
      return result;
    } catch (err) {
      await this.fills
        .finish(regionId, category, NO_CONDITION, 'FAILED', 0, 0)
        .catch(() => undefined);
      throw err;
    }
  }

  /**
   * 아직 안 채운 지역을 앞에서부터 `limit` 곳. **한 번에 다 돌지 않는다** — 관리
   * API 는 요청 하나가 끝나야 답하고, 그 앞에 nginx 의 120초가 있다. 운영은
   * `scripts/v2-fill-places.mjs` 로 이것을 반복해서 부른다.
   */
  async fillNext(
    category: FillCategory,
    limit: number,
    countryCode?: string,
  ): Promise<{ results: FillResult[]; remaining: number }> {
    if (!this.enabled) throw new FillUnavailableError('OPENAI_API_KEY 가 없어 장소를 채울 수 없다');
    const targets = await this.fills.pending(category, limit, countryCode);
    const results: FillResult[] = [];
    for (const target of targets) {
      try {
        results.push(await this.fillRegion(target.id, category));
      } catch (err) {
        if (err instanceof FillUnavailableError) throw err;
        this.logger.warn(`fill failed region=${target.name} category=${category} err=${(err as Error).message}`);
        results.push({
          regionId: target.id,
          regionName: target.name,
          category,
          found: 0,
          saved: 0,
          dropped: [{ name: target.name, reason: String((err as Error)?.message ?? err) }],
          skipped: false,
        });
      }
    }
    return { results, remaining: await this.fills.remaining(category, countryCode) };
  }

  /**
   * 모델에게 후보를 받아 **저장하지 않고 돌려준다** (관리 API `places/fill/suggest`).
   *
   * 관리 화면의 "AI 로 뽑기" 버튼이 쓴다. `fillRegion` 은 뽑는 즉시 다 넣어 버리는데,
   * 사람이 보고 고르려면 그 사이에 멈출 자리가 있어야 한다. 그래서 **앞부분(모델 +
   * 검증)만** 돌고, 고른 것을 `places/import` 로 다시 보내면 뒷부분이 돈다.
   *
   * 검증까지 여기서 하는 까닭: 화면에 모델이 말한 이름이 아니라 **카카오가 들고 있는
   * 이름·주소**를 보여줘야 사람이 "이게 그 집이 맞나" 를 판단할 수 있다. 버려질 후보도
   * 빼지 않고 이유를 달아 보낸다 — 왜 세 곳밖에 안 남았는지가 보여야 한다.
   *
   * ⚠️ 기록(`v2_place_fill_logs`)을 남기지 않는다. 뽑아만 보고 안 고를 수 있고, 그걸
   *    "채웠다" 로 적으면 일괄 채우기가 그 지역을 건너뛴다.
   */
  async suggest(input: {
    regionId?: number;
    regionName?: string;
    category: FillCategory;
  }): Promise<SuggestResult> {
    if (!this.enabled) throw new FillUnavailableError('OPENAI_API_KEY 가 없어 후보를 뽑을 수 없다');
    const meta = await this.meta.get();
    const region = this.regionOf(meta, input.regionId, input.regionName);
    const domestic = region.country_code === 'KR';
    if (domestic && !this.kakaoLocal.enabled) {
      throw new FillUnavailableError('KAKAO_LOCAL_REST_KEY 가 없어 국내 장소를 확인할 수 없다');
    }

    const ancestors = ancestorNames(region, meta.regions);
    const existing = await this.fills.existingNames(subtreeIds(region.id, meta.regions), input.category);
    const taken = new Set(existing.map(norm));
    const { proposals, center } = await this.ask(region, input.category, meta, ancestors, existing);

    const candidates: SuggestItem[] = [];
    for (const proposal of proposals) {
      const key = norm(proposal.name);
      if (!key || taken.has(key)) {
        candidates.push({ place: proposal, status: 'DUPLICATE', reason: '이미 등록된 곳', resolved: null });
        continue;
      }
      taken.add(key);
      const located = domestic
        ? await this.locateDomestic(proposal, ancestors)
        : locateOverseas(proposal, center, this.config.v2FillMaxKm);
      if ('reason' in located) {
        candidates.push({ place: proposal, status: 'DROPPED', reason: located.reason, resolved: null });
        continue;
      }
      candidates.push({
        // 화면이 고른 것을 그대로 import 로 돌려보낼 수 있게, 확인된 값으로 바꿔 둔다.
        place: { ...proposal, name: located.name, lat: located.lat, lng: located.lng },
        status: 'OK',
        reason: null,
        resolved: { name: located.name, address: located.address, lat: located.lat, lng: located.lng, source: located.source, sourceId: located.sourceId },
      });
    }

    this.logger.log(
      `suggest region=${region.name} category=${input.category} ` +
        `ok=${candidates.filter((c) => c.status === 'OK').length}/${candidates.length}`,
    );
    return { regionId: region.id, regionName: region.name, category: input.category, center, candidates };
  }

  /**
   * 밖에서 만든 장소를 받는다 (관리 API `places/import`).
   *
   * **모델을 부르지 않을 뿐, 나머지는 `fillRegion` 과 같은 길이다** — 국내는 카카오
   * 로컬로 실존·주소·좌표를 확인하고, 중복을 거르고, 태그와 임베딩을 만든다.
   * 길을 따로 내면 그쪽으로 들어온 장소만 임베딩이 없어 순위가 조용히 달라진다.
   *
   * ⚠️ **들어온 좌표는 국내에서 쓰지 않는다.** 누가 만들었든 확인되지 않은 좌표이고,
   *    국내 지도 링크는 좌표로 핀을 꽂는다. 해외는 그대로 쓰되 중심에서 먼 것만 버린다.
   *
   * 끝나면 그 지역을 `DONE` 으로 적는다. 안 적으면 일괄 채우기가 **이미 채운 지역에
   * 모델을 또 쓴다.**
   */
  async importPlaces(input: {
    regionId?: number;
    regionName?: string;
    category: ImportCategory;
    center?: { lat: number; lng: number } | null;
    places: unknown[];
    dryRun?: boolean;
  }): Promise<FillResult> {
    const meta = await this.meta.get();
    const region = this.regionOf(meta, input.regionId, input.regionName);
    const domestic = region.country_code === 'KR';
    if (domestic && !this.kakaoLocal.enabled) {
      throw new FillUnavailableError('KAKAO_LOCAL_REST_KEY 가 없어 국내 장소를 확인할 수 없다');
    }

    const dryRun = input.dryRun === true;
    const existing = await this.fills.existingNames(subtreeIds(region.id, meta.regions), input.category);
    const proposals = toProposals(input.places, MAX_IMPORT);
    const result = await this.save({
      region,
      category: input.category,
      meta,
      domestic,
      proposals,
      center: input.center ?? null,
      existing,
      dryRun,
    });
    if (!dryRun) {
      await this.fills.markDone(region.id, input.category, NO_CONDITION, result.found, result.saved);
    }
    this.logger.log(
      `import region=${region.name} category=${input.category} found=${result.found} saved=${result.saved}` +
        `${dryRun ? ' (dryRun)' : ''}`,
    );
    return result;
  }

  /**
   * 발화가 들어왔는데 결과가 모자랄 때 (11장). **기다리지 않는다** — 카카오 콜백은
   * 한 번뿐이라 지금 응답에 끼울 수 없고, 다음 질문부터 나온다.
   *
   * 채울 수 있는 조건이면 `true` 를 돌려준다. 카드에 "더 찾아볼게요" 를 적을지가
   * 이 값으로 갈린다 — 못 채우면서 그렇게 적으면 영영 안 오는 약속이 된다.
   */
  startInBackground(region: RegionRow, categories: string[]): boolean {
    if (!this.config.v2FillOnDemand || !this.enabled) return false;
    // 장소는 가장 좁은 지역에 들어간다. 시·도·나라를 채우면 "강릉 카페" 에 안 잡힌다.
    if (region.level !== 'CITY' && region.level !== 'DISTRICT') return false;
    if (region.country_code === 'KR' && !this.kakaoLocal.enabled) return false;
    const targets = categories.filter(isFillCategory);
    if (!targets.length) return false;

    void (async () => {
      for (const category of targets) {
        try {
          await this.fillRegion(region.id, category);
        } catch (err) {
          this.logger.warn(
            `background fill failed region=${region.name} category=${category} err=${(err as Error).message}`,
          );
        }
      }
    })();
    return true;
  }

  // ---------------------------------------------------------------- 내부
  /** id 나 이름으로 지역을 찾는다. 장소를 넣을 수 없는 단계면 여기서 막는다. */
  private regionOf(meta: Meta, regionId?: number, regionName?: string): RegionRow {
    const region = regionId
      ? meta.regions.find((r) => r.id === regionId)
      : resolveRegion(regionName ?? '', meta.regions);
    if (!region) throw new FillUnavailableError(`없는 지역: ${regionId ?? regionName ?? ''}`);
    if (region.level !== 'CITY' && region.level !== 'DISTRICT') {
      throw new FillUnavailableError(
        `${region.name} 은 ${region.level} 이다. 장소는 시·군(CITY)과 여행 동네(DISTRICT)에만 넣는다`,
      );
    }
    return region;
  }

  private async run(region: RegionRow, category: FillCategory, meta: Meta, domestic: boolean): Promise<FillResult> {
    const ancestors = ancestorNames(region, meta.regions);
    const existing = await this.fills.existingNames(subtreeIds(region.id, meta.regions), category);
    const { proposals, center } = await this.ask(region, category, meta, ancestors, existing);
    return this.save({ region, category, meta, domestic, proposals, center, existing, dryRun: false });
  }

  /**
   * 후보를 실제로 넣는다. **모델이 냈든 밖에서 들어왔든 같은 길을 탄다** — 검증·중복·
   * 태그·임베딩이 한쪽에만 걸리면, 그쪽으로 들어온 장소는 순위가 조용히 다르게 나온다.
   */
  private async save(input: {
    region: RegionRow;
    category: ImportCategory;
    meta: Meta;
    domestic: boolean;
    proposals: FillProposal[];
    center: { lat: number; lng: number } | null;
    existing: string[];
    dryRun: boolean;
  }): Promise<FillResult> {
    const { region, category, meta, domestic, proposals, center, existing, dryRun } = input;
    const spec = IMPORT_SPECS[category];
    const ancestors = ancestorNames(region, meta.regions);
    const food = isFood(category);

    const dropped: FillResult['dropped'] = [];
    const taken = new Set(existing.map(norm));
    const saved: { id: number; place: PlaceForText; tags: { tagId: number; score: number; name: string }[] }[] = [];

    for (const [index, proposal] of proposals.entries()) {
      const key = norm(proposal.name);
      if (!key || taken.has(key)) {
        dropped.push({ name: proposal.name, reason: '이미 등록된 곳' });
        continue;
      }
      taken.add(key);

      const located = domestic
        ? food
          ? await this.locateFood(proposal, category, region, meta.regions)
          : await this.locateDomestic(proposal, ancestors)
        : locateOverseas(proposal, center, this.config.v2FillMaxKm);
      if ('reason' in located) {
        dropped.push({ name: proposal.name, reason: located.reason });
        continue;
      }

      const tags = cleanTags(proposal.tags, meta);
      const details: Record<string, unknown> = {};
      if (proposal.area) details.area = proposal.area;
      if (food && proposal.menu.length) details.menu = proposal.menu;

      if (dryRun) {
        saved.push({ id: 0, place: {} as PlaceForText, tags });
        continue;
      }

      const placeId = await this.fills.insertPlace(
        {
          regionId: region.id,
          category,
          name: clip(located.name, MAX_NAME),
          nameLocal: proposal.nameLocal ? clip(proposal.nameLocal, MAX_NAME_LOCAL) : null,
          nameEn: proposal.nameEn ? clip(proposal.nameEn, MAX_NAME_LOCAL) : null,
          description: proposal.description,
          address: located.address ? clip(located.address, MAX_ADDRESS) : null,
          lat: located.lat,
          lng: located.lng,
          stayMinutes: proposal.stayMinutes ?? spec.stayMinutes,
          indoor: proposal.indoor,
          priceLevel: food ? proposal.priceLevel : null,
          popularity: popularityOf(index, proposals.length),
          details: Object.keys(details).length ? details : null,
          source: located.source,
          sourceId: located.sourceId,
        },
        spec.detail === 'attraction'
          ? {
              attractionType: spec.fixedType ?? proposal.attractionType,
              admissionFee: proposal.admissionFee,
              needBooking: proposal.needBooking,
              bestTime: proposal.bestTime,
            }
          : null,
      );
      if (placeId === null) {
        dropped.push({ name: proposal.name, reason: '이미 등록된 곳 (같은 장소 id)' });
        continue;
      }

      if (tags.length) {
        await this.places.replaceTags(
          placeId,
          tags.map((t) => ({ tagId: t.tagId, score: t.score, source: 'LLM' })),
        );
      }
      saved.push({
        id: placeId,
        place: {
          id: placeId,
          name: located.name,
          name_local: proposal.nameLocal,
          category,
          region_id: region.id,
          description: proposal.description,
          address: located.address,
          details: Object.keys(details).length ? details : null,
        },
        tags,
      });
    }

    if (!dryRun) {
      await this.embed(saved, meta);
      this.images.enqueue(saved.map((s) => s.id));
    }
    return {
      regionId: region.id,
      regionName: region.name,
      category,
      found: proposals.length,
      saved: saved.length,
      dropped,
      skipped: false,
    };
  }

  /**
   * 모델에게 후보와 **지역 중심 좌표**를 받는다. 중심은 해외 후보가 엉뚱한 대륙에
   * 꽂히는 것을 거르는 기준이다.
   *
   * ⚠️ 중심을 필드에 두지 않는다 — 관리 화면 일괄과 발화 백그라운드가 같은 서버에서
   *    겹칠 수 있고, 그러면 한쪽의 중심으로 다른 쪽을 걸러 멀쩡한 곳이 버려진다.
   */
  private async ask(
    region: RegionRow,
    category: FillCategory,
    meta: Meta,
    ancestors: string[],
    existing: string[],
  ): Promise<{ proposals: FillProposal[]; center: { lat: number; lng: number } | null }> {
    const spec = FILL_SPECS[category];
    const tagNames = meta.tags.map((t) => t.name);
    const count = Math.max(1, Math.trunc(this.config.v2FillCount));
    const input = [
      `지역: ${[...ancestors].reverse().join(' > ')}`,
      `종류: ${spec.label} — ${spec.what}`,
      `받을 수: 최대 ${count}곳`,
      existing.length ? `이미 등록된 곳(다시 내지 마라): ${existing.slice(0, 60).join(', ')}` : '',
      `태그 목록: ${tagNames.join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n');

    const result = await this.openai.respond({
      instructions: INSTRUCTIONS,
      input,
      model: this.config.v2FillModel,
      effort: this.config.v2FillEffort,
      format: fillFormat(tagNames, count),
      timeoutMs: this.config.v2FillTimeoutMs,
    });
    const raw = parseJsonLoose<{ center?: { lat?: unknown; lng?: unknown }; places?: unknown[] }>(result.text);
    const center = toCenter(raw?.center);
    if (!center) {
      this.logger.warn(`fill: 지역 중심을 못 받았다 region=${region.name} — 거리로 거르지 않는다`);
    }
    return { proposals: toProposals(raw?.places ?? [], count), center };
  }

  /** 국내. 카카오 로컬에서 못 찾으면 버린다 — 그게 실존 확인이다. */
  private async locateDomestic(
    proposal: FillProposal,
    ancestors: string[],
  ): Promise<Located | { reason: string }> {
    return locatedBy(await this.kakaoLocal.find(proposal.name, ancestors));
  }

  /** 국내 맛집·카페. 업종과 시·군까지 맞아야 한다 — 같은 상호가 전국에 있다. */
  private async locateFood(
    proposal: FillProposal,
    category: FoodCategory,
    region: RegionRow,
    regions: RegionRow[],
  ): Promise<Located | { reason: string }> {
    const found = await this.kakaoLocal.find(proposal.name, localNames(region, regions), {
      prefer: FOOD_SPECS[category].kakaoGroup,
    });
    return locatedBy(found);
  }

  /** 들어간 장소의 임베딩. 실패해도 장소는 남는다 — 순위에서 분위기만 안 먹는다. */
  private async embed(
    saved: { id: number; place: PlaceForText; tags: { name: string }[] }[],
    meta: Meta,
  ): Promise<void> {
    if (!saved.length || !this.embeddings.enabled) return;
    const texts = saved.map((s) => sourceTextOf(s.place, meta, s.tags.map((t) => t.name), []));
    try {
      const vectors = await this.embeddings.embed(texts, 30_000);
      await Promise.all(
        saved.map((s, i) =>
          vectors[i]
            ? this.places.saveEmbedding(s.id, this.embeddings.model, texts[i], toBuffer(vectors[i]))
            : Promise.resolve(),
        ),
      );
    } catch (err) {
      this.logger.warn(`fill: 임베딩 실패 — 장소는 남는다 err=${(err as Error).message}`);
    }
  }
}

const locatedBy = (found: KakaoPlace | null): Located | { reason: string } =>
  found
    ? { name: found.name, address: found.address, lat: found.lat, lng: found.lng, source: 'kakao', sourceId: found.placeId }
    : { reason: '카카오 로컬에서 못 찾았다' };

/**
 * 주소로 확인할 지역 이름. 동네와 **그것이 속한 시·군 하나까지만** 올라간다 (홍대는 시·군이
 * 없어 서울). 강릉 맛집을 "강원" 으로 확인하면 속초 가게가 통과한다.
 */
export function localNames(region: RegionRow, regions: RegionRow[]): string[] {
  const names = [region.name];
  let current: RegionRow | undefined = region;
  while (current?.level === 'DISTRICT' && names.length < 5) {
    const parentId: number | null = current.parent_id;
    current = regions.find((r) => r.id === parentId);
    if (current) names.push(current.name);
  }
  return names;
}

interface Located {
  name: string;
  address: string | null;
  lat: number;
  lng: number;
  source: string;
  sourceId: string | null;
}

/**
 * 해외. **모델이 준 좌표를 쓴다** — 카카오맵은 해외 데이터가 거의 없고, 해외 지도
 * 링크는 좌표가 아니라 이름으로 여는 구글맵 검색이라(`linkOf`) 좌표가 조금 틀려도
 * 사용자 손에 가는 주소는 멀쩡하다. 좌표가 쓰이는 곳은 "거기 근처" 검색뿐이다.
 *
 * 그래도 **대륙이 바뀐 좌표**는 걸러야 한다. 지역 중심에서 `maxKm` 보다 멀면 버린다.
 */
export function locateOverseas(
  proposal: FillProposal,
  center: { lat: number; lng: number } | null,
  maxKm: number,
): Located | { reason: string } {
  const { lat, lng } = proposal;
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return { reason: '좌표가 없다' };
  }
  if (center && distanceKm(center, { lat, lng }) > maxKm) {
    return { reason: `지역 중심에서 ${maxKm}km 넘게 떨어졌다` };
  }
  return { name: proposal.name, address: null, lat, lng, source: 'ai', sourceId: null };
}

/** 두 좌표 사이 거리(km). 거르는 데만 쓰므로 구면 근사로 충분하다. */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng) * Math.cos(toRad((a.lat + b.lat) / 2));
  return Math.sqrt(dLat * dLat + dLng * dLng) * 6371;
}

/**
 * 모델이 낸 순서를 인기도로. 1등이 1.0, 꼴찌가 0 보다 조금 크다.
 *
 * 모델에게 점수를 직접 물으면 전부 0.9 를 준다. 순서는 잘 매기므로 순서만 받는다.
 */
export function popularityOf(index: number, total: number): number {
  if (total <= 1) return 1;
  return Math.round(((total - index) / total) * 100) / 100;
}

function toCenter(raw: { lat?: unknown; lng?: unknown } | undefined): { lat: number; lng: number } | null {
  const lat = Number(raw?.lat);
  const lng = Number(raw?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

/** 모델 출력 → 쓸 수 있는 줄. 이름이 없는 줄은 버린다. */
export function toProposals(rows: unknown[], limit: number): FillProposal[] {
  const out: FillProposal[] = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const r = (row ?? {}) as Record<string, unknown>;
    const name = text(r.name);
    if (!name) continue;
    const type = String(r.attractionType ?? '').toUpperCase();
    out.push({
      name: clip(name, MAX_NAME),
      nameLocal: text(r.nameLocal),
      nameEn: text(r.nameEn),
      area: text(r.area),
      description: text(r.description) ? clip(text(r.description)!, MAX_DESCRIPTION) : null,
      attractionType: (ATTRACTION_TYPES as readonly string[]).includes(type) ? type : 'ETC',
      admissionFee: positiveInt(r.admissionFee),
      needBooking: typeof r.needBooking === 'boolean' ? r.needBooking : null,
      bestTime: text(r.bestTime) ? clip(text(r.bestTime)!, 30) : null,
      indoor: typeof r.indoor === 'boolean' ? r.indoor : null,
      stayMinutes: stayMinutes(r.stayMinutes),
      priceLevel: priceLevel(r.priceLevel),
      menu: Array.isArray(r.menu)
        ? r.menu.map(text).filter((m): m is string => m !== null).map((m) => clip(m, 30)).slice(0, MAX_MENU)
        : [],
      lat: finite(r.lat, 90),
      lng: finite(r.lng, 180),
      tags: Array.isArray(r.tags)
        ? (r.tags as { name?: unknown; score?: unknown }[])
            .map((t) => ({ name: String(t?.name ?? ''), score: Number(t?.score) }))
            .filter((t) => t.name && Number.isFinite(t.score))
            .slice(0, MAX_TAGS)
        : [],
    });
    if (out.length >= limit) break;
  }
  return out;
}

/** 0 은 무료고 null 은 모름이다 (4장 "컬럼 규칙"). 음수와 말이 안 되는 값은 모름으로. */
function positiveInt(value: unknown): number | null {
  const n = numeric(value);
  if (!Number.isFinite(n) || n < 0 || n > 10_000_000) return null;
  return Math.round(n);
}

function stayMinutes(value: unknown): number | null {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(1440, Math.round(n));
}

function priceLevel(value: unknown): number | null {
  const n = numeric(value);
  return Number.isInteger(n) && n >= 1 && n <= 4 ? n : null;
}

/** ⚠️ `Number(null)` 과 `Number('')` 은 0 이다. 그대로 쓰면 모르는 입장료가 "무료" 로 저장된다. */
function numeric(value: unknown): number {
  if (typeof value === 'number') return value;
  return typeof value === 'string' && value.trim() ? Number(value) : NaN;
}

function finite(value: unknown, limit: number): number | null {
  const n = numeric(value);
  return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
}

/**
 * 구조화 출력 스키마. 태그 이름은 `enum` 으로 묶어 **목록에 없는 태그가 아예 안
 * 나오게** 한다 (5장 "태그 규칙"). 관광지 종류도 마찬가지다.
 */
export function fillFormat(tagNames: string[], count: number): Record<string, unknown> {
  return {
    type: 'json_schema',
    name: 'v2_place_fill',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['center', 'places'],
      properties: {
        center: {
          type: 'object',
          additionalProperties: false,
          required: ['lat', 'lng'],
          properties: {
            lat: { type: 'number', description: '이 지역 중심의 위도' },
            lng: { type: 'number', description: '이 지역 중심의 경도' },
          },
        },
        places: {
          type: 'array',
          description: `추천 순서대로 최대 ${count}곳. 확실한 곳이 적으면 적게 낸다`,
          items: {
            type: 'object',
            additionalProperties: false,
            required: [
              'name',
              'nameLocal',
              'nameEn',
              'area',
              'description',
              'attractionType',
              'admissionFee',
              'needBooking',
              'bestTime',
              'indoor',
              'stayMinutes',
              'lat',
              'lng',
              'tags',
            ],
            properties: {
              name: { type: 'string', description: '한국인이 지도에서 검색할 표준 표기' },
              nameLocal: { type: ['string', 'null'], description: '현지어 표기 (大阪城). 모르면 null' },
              nameEn: { type: ['string', 'null'], description: '영문 표기 (Osaka Castle). 모르면 null' },
              area: { type: ['string', 'null'], description: '지역 안에서의 위치 (중앙동, 난바). 모르면 null' },
              description: { type: ['string', 'null'], description: '어떤 곳인지 한 줄. 60자 이내' },
              attractionType: { type: 'string', enum: [...ATTRACTION_TYPES] },
              admissionFee: { type: ['integer', 'null'], description: '1인 입장료(원). 무료면 0, 모르면 null' },
              needBooking: { type: ['boolean', 'null'] },
              bestTime: { type: ['string', 'null'], description: '가기 좋은 때 (일출, 노을). 모르면 null' },
              indoor: { type: ['boolean', 'null'], description: '실내면 true, 야외면 false' },
              stayMinutes: { type: ['integer', 'null'], description: '보통 머무는 시간(분)' },
              lat: { type: 'number' },
              lng: { type: 'number' },
              tags: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['name', 'score'],
                  properties: { name: { type: 'string', enum: tagNames }, score: { type: 'number' } },
                },
              },
            },
          },
        },
      },
    },
  };
}

export type { FillTarget };
