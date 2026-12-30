import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { OpenAiService, parseJsonLoose } from '../../openai/openai.service';
import { RankableRow, V2PlacesRepository } from '../db/places.repository';
import { ancestorNames, Meta, RegionRow, resolveRegion, subtreeIds, V2MetaService } from '../recommend/meta.service';
import { FillUnavailableError, popularityOf } from './place-fill.service';

/**
 * 시·군 하나의 **인기 순위를 다시 매긴다** (DESIGN.md 8장 "점수", 11장).
 *
 * 인기도는 받기(`import`)·채우기(`fill`) 한 번 안에서만 매겨진다 — 그 요청의 1등이
 * 1.0 이다. 그래서 강릉을 넣고 경포·안목·주문진을 따로 넣으면 **1.0 짜리가 지역·종류마다
 * 하나씩** 생긴다. 조건 없는 질문("강릉 관광지")은 인기도가 점수의 90% 라, 그 동점자들
 * 사이의 순서를 0.1 짜리 유사도가 정하게 된다 — 주문진 1등이 오죽헌을 앞선다.
 *
 * 그래서 등록이 끝난 뒤 **시·군 아래 전부를 한 줄로 다시 세운다.** 모델에게는 이미 등록된
 * 번호만 주고 **순서만** 받는다 (새 장소를 낼 수 없다). 나중에 몇 곳을 더 넣어도 이걸
 * 한 번 더 돌리면 축이 다시 하나가 된다.
 */

/** 한 번에 줄 세울 장소 수. 시·군 하나에 이보다 많으면 인기도 높은 쪽부터 자른다. */
export const MAX_RERANK = 200;

/** 기본으로 같이 세우는 종류. 관광지를 물으면 바다도 함께 나가므로 한 축이어야 한다 (8장). */
export const RERANK_CATEGORIES = ['ATTRACTION', 'BEACH'];

const INSTRUCTIONS = `너는 한국인 여행자가 어디를 많이 찾는지 아는 사람이다.
- 주어진 장소를 인기 순서대로 줄 세운다. 여행자가 많이 찾는 곳이 앞이다.
- 주어진 번호만 쓴다. 빠뜨리지도, 지어내지도, 두 번 쓰지도 않는다.
- 같은 시·군이면 동네가 달라도 한 줄로 세운다. 동네끼리 묶지 않는다.
- 종류를 섞어서 센다. 바다가 그 지역 대표면 바다가 1등이다.
- 이름값으로 판단한다. 가까운 순서나 적힌 차례가 아니다.
- 결과 JSON 만 낸다.`;

export interface RerankedPlace {
  id: number;
  name: string;
  category: string;
  regionName: string;
  /** 다시 매긴 인기도. dryRun 이면 저장하지 않은 값이다. */
  popularity: number;
}

export interface RerankResult {
  regionId: number;
  regionName: string;
  categories: string[];
  /** 줄 세운 장소 수. */
  total: number;
  /** 모델이 자리를 정해 준 수. total 보다 적으면 나머지는 원래 순서로 뒤에 붙었다. */
  ordered: number;
  dryRun: boolean;
  /** 새 순서. 1등이 맨 앞이다. */
  places: RerankedPlace[];
}

@Injectable()
export class V2PlaceRankService {
  private readonly logger = new Logger(V2PlaceRankService.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
    private readonly openai: OpenAiService,
  ) {}

  async rerank(input: {
    regionId?: number;
    regionName?: string;
    categories?: string[];
    dryRun?: boolean;
  }): Promise<RerankResult> {
    if (!this.openai.enabled) throw new FillUnavailableError('OPENAI_API_KEY 가 없어 순위를 매길 수 없다');
    const meta = await this.meta.get();
    const found = input.regionId
      ? meta.regions.find((r) => r.id === input.regionId)
      : resolveRegion(input.regionName ?? '', meta.regions);
    if (!found) throw new FillUnavailableError(`없는 지역: ${input.regionId ?? input.regionName ?? ''}`);
    const region = cityOf(found, meta.regions);

    const categories = input.categories?.length ? input.categories : RERANK_CATEGORIES;
    const rows = await this.places.rankable(subtreeIds(region.id, meta.regions), categories, MAX_RERANK);
    const dryRun = input.dryRun === true;

    // 한 곳뿐이면 줄 세울 것이 없다. 모델을 부르지 않는다 — 빈 지역에도 돈이 든다.
    if (rows.length < 2) {
      return { ...head(region, categories, rows.length, 0, dryRun), places: rows.map((r) => scored(r, 0, rows.length)) };
    }

    const order = await this.ask(region, categories, rows, meta);
    const ranked = applyRerank(rows, order);
    const places = ranked.map((row, i) => scored(row, i, ranked.length));
    if (!dryRun) {
      await this.places.setPopularities(places.map((p) => ({ id: p.id, popularity: p.popularity })));
    }
    this.logger.log(
      `rerank region=${region.name} categories=${categories.join(',')} ` +
        `total=${ranked.length} ordered=${order.length}${dryRun ? ' (dryRun)' : ''} → ${places[0]?.name}`,
    );
    return { ...head(region, categories, ranked.length, order.length, dryRun), places };
  }

  private async ask(
    region: RegionRow,
    categories: string[],
    rows: RankableRow[],
    meta: Meta,
  ): Promise<string[]> {
    const result = await this.openai.respond({
      instructions: INSTRUCTIONS,
      input: rankInput(region, categories, rows, meta),
      model: this.config.v2FillModel,
      effort: this.config.v2FillEffort,
      format: rankFormat(rows.map((r) => String(r.id))),
      timeoutMs: this.config.v2FillTimeoutMs,
    });
    const raw = parseJsonLoose<{ order?: unknown[] }>(result.text);
    return Array.isArray(raw?.order) ? raw.order.map((v) => String(v)) : [];
  }
}

const head = (region: RegionRow, categories: string[], total: number, ordered: number, dryRun: boolean) => ({
  regionId: region.id,
  regionName: region.name,
  categories,
  total,
  ordered,
  dryRun,
});

const scored = (row: RankableRow, index: number, total: number): RerankedPlace => ({
  id: Number(row.id),
  name: row.name,
  category: row.category,
  regionName: row.region_name,
  popularity: popularityOf(index, total),
});

/**
 * 인기도 축은 **시·군 하나**다. 동네를 받으면 그 위 시·군으로 올려 잡는다 — 경포만 다시
 * 세워 봐야 강릉 전체와 견줄 수 없고, "강릉 관광지" 는 동네 것까지 모아 답하기 때문이다.
 */
export function cityOf(region: RegionRow, regions: RegionRow[]): RegionRow {
  if (region.level === 'CITY') return region;
  if (region.level === 'DISTRICT') {
    const parent = regions.find((r) => r.id === region.parent_id);
    if (parent?.level === 'CITY') return parent;
    // 홍대처럼 시·군을 건너뛰고 시(서울)에 붙은 동네도 있다. 그때는 그 위가 축이다.
    if (parent) return parent;
  }
  throw new FillUnavailableError(`${region.name} 은 ${region.level} 이다. 순위는 시·군(CITY) 단위로 매긴다`);
}

/** 모델에게 주는 글. 번호·이름·동네만 준다 — 설명을 주면 긴 쪽이 유명해 보인다. */
export function rankInput(region: RegionRow, categories: string[], rows: RankableRow[], meta: Meta): string {
  const label = (code: string) => meta.categories.find((c) => c.code === code)?.name ?? code;
  return [
    `지역: ${[...ancestorNames(region, meta.regions)].reverse().join(' > ')}`,
    `종류: ${categories.map(label).join(', ')}`,
    '장소:',
    ...rows.map((r) => `${r.id}. ${r.name} (${r.region_name}, ${label(r.category)})`),
  ].join('\n');
}

/** 구조화 출력. 번호를 `enum` 으로 묶어 **없는 장소가 아예 안 나오게** 한다. */
export function rankFormat(ids: string[]): Record<string, unknown> {
  return {
    type: 'json_schema',
    name: 'v2_place_rank',
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['order'],
      properties: {
        order: {
          type: 'array',
          description: '인기 순서대로 전부. 1등이 맨 앞이다',
          items: ids.length ? { type: 'string', enum: ids } : { type: 'string' },
        },
      },
    },
  };
}

/**
 * 모델이 준 순서를 실제 줄로. **빠뜨린 장소는 버리지 않고** 원래 순서(인기도순)대로 뒤에
 * 붙인다 — 목록에서 빠졌다고 인기도를 0 으로 떨어뜨리면 멀쩡한 곳이 카드에서 사라진다.
 */
export function applyRerank(rows: RankableRow[], order: string[]): RankableRow[] {
  const byId = new Map(rows.map((r) => [String(r.id), r]));
  const out: RankableRow[] = [];
  const taken = new Set<string>();
  for (const id of order) {
    const row = byId.get(id);
    if (!row || taken.has(id)) continue;
    taken.add(id);
    out.push(row);
  }
  for (const row of rows) if (!taken.has(String(row.id))) out.push(row);
  return out;
}
