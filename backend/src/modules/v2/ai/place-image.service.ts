import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { findAttractionImage } from '../../attraction/attraction-image';
import { BlankImageRow, V2PlacesRepository } from '../db/places.repository';
import { ancestorNames, norm, RegionRow, V2MetaService } from '../recommend/meta.service';

/** 위키미디어에 사진이 있을 만한 종류. 카페·맛집은 문서가 없어 엉뚱한 사진만 물어 온다. */
export const IMAGE_CATEGORIES = ['ATTRACTION', 'BEACH'];

/**
 * 장소 사이에 두는 간격. 한 곳이 최대 3회(ko → en → commons) 조회한다.
 *
 * v1 실측에서 20초에 60요청(초당 3회)까지는 429 가 없었고, 더 몰아치면 거절이 전부
 * "사진 없음" 으로 보였다 (`docs/attraction-seed/fill-images.sh`). 그 하한에 맞춘 값이다.
 */
const GAP_MS = 1000;
/** 관리 API 한 번이 쓸 시간. nginx 가 120초에 끊으므로 그 전에 이어 할 자리를 돌려준다. */
const BUDGET_MS = 60_000;

export interface ImageFillResult {
  filled: number;
  /** 이번에 찾아봤지만 사진이 없던 곳. 관리 화면에서 직접 넣을 후보다. */
  missing: { id: number; name: string }[];
  /** 다음 호출의 afterId. 끝까지 봤으면 null. */
  nextAfterId: number | null;
}

/**
 * v2 장소의 썸네일을 위키미디어에서 채운다. 찾는 규칙은 v1 과 같은 코드다
 * ([attraction-image.ts](../../attraction/attraction-image.ts)) — 모델에게 주소를 묻지 않는다.
 *
 * **비어 있는 칸만 채운다.** 사람이 넣은 사진은 덮지 않는다.
 */
@Injectable()
export class V2PlaceImageService {
  private readonly logger = new Logger(V2PlaceImageService.name);
  /** 다음 조회를 시작해도 되는 시각. 뒤에서 도는 것과 관리 API 가 같은 간격을 나눠 쓴다. */
  private nextAt = 0;
  private background: Promise<void> = Promise.resolve();

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
  ) {}

  get enabled(): boolean {
    return this.config.attractionImages;
  }

  /**
   * 방금 등록한 장소의 사진을 뒤에서 찾는다. **기다리지 않는다** — 한 지역에 수십 초가
   * 걸려 등록 응답을 붙잡을 수 없다. 서버가 도중에 내려가면 남은 것은 `fill` 이 줍는다.
   */
  enqueue(ids: number[]): void {
    if (!this.enabled || !ids.length) return;
    this.background = this.background.then(async () => {
      try {
        const rows = await this.places.blankImages({ ids, categories: IMAGE_CATEGORIES, limit: ids.length });
        const regions = (await this.meta.get()).regions;
        let filled = 0;
        for (const row of rows) if (await this.fillOne(row, regions)) filled += 1;
        this.logger.log(`images filled=${filled}/${rows.length}`);
      } catch (err) {
        this.logger.warn(`사진 채우기 실패 — 장소는 남는다 err=${(err as Error).message}`);
      }
    });
  }

  /** 장소 하나를 지금 찾는다 (관리 화면 버튼). 이미 사진이 있거나 못 찾으면 false. */
  async findOne(placeId: number): Promise<boolean> {
    const [row] = await this.places.blankImages({ ids: [placeId], categories: IMAGE_CATEGORIES, limit: 1 });
    return row ? this.fillOne(row, (await this.meta.get()).regions) : false;
  }

  /** 사진이 빈 장소를 id 순으로 `limit` 곳. 못 찾은 곳에서 맴돌지 않게 `afterId` 로 이어 간다. */
  async fill(input: { regionId?: number; afterId?: number; limit: number }): Promise<ImageFillResult> {
    const rows = await this.places.blankImages({ ...input, categories: IMAGE_CATEGORIES });
    const regions = (await this.meta.get()).regions;
    const deadline = Date.now() + BUDGET_MS;
    const result: ImageFillResult = { filled: 0, missing: [], nextAfterId: null };
    for (const [i, row] of rows.entries()) {
      if (await this.fillOne(row, regions)) result.filled += 1;
      else result.missing.push({ id: Number(row.id), name: row.name });
      const last = i === rows.length - 1;
      if (last ? rows.length === input.limit : Date.now() >= deadline) {
        result.nextAfterId = Number(row.id);
        break;
      }
    }
    return result;
  }

  private async fillOne(row: BlankImageRow, regions: RegionRow[]): Promise<boolean> {
    const region = regions.find((r) => r.id === Number(row.region_id));
    if (!region) return false;
    await this.pace();
    const found = await findAttractionImage(
      row.name,
      row.name_en ?? latin(row.name_local),
      region.name,
      // 영문 별칭이 없으면 비운다. 한국어 지역명을 영문 검색어에 섞으면 아무것도 안 나온다.
      region.aliases?.find((a) => latin(a)) ?? '',
      this.config.attractionImageTimeoutMs,
    );
    if (!found) return false;
    // "강릉 오죽헌" 처럼 상호에 지역이 들어 있으면 지역 문서가 이름에 포함돼 걸린다.
    if (ancestorNames(region, regions).some((name) => norm(name) === norm(found.title))) return false;
    return this.places.setBlankImage(Number(row.id), found.url, found.pageUrl);
  }

  private async pace(): Promise<void> {
    const at = Math.max(Date.now(), this.nextAt);
    this.nextAt = at + GAP_MS;
    const wait = at - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  }
}

/** 라틴 문자 이름만. 大阪城 같은 현지 문자는 영어판·커먼즈 검색에 쓸 수 없다. */
export function latin(text: string | null | undefined): string | null {
  return text && /^[\p{Script=Latin}\p{M}\d\s.,'’&()-]+$/u.test(text) && /\p{Script=Latin}/u.test(text) ? text : null;
}
