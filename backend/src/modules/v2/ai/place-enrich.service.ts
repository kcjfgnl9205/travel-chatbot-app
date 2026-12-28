import { Inject, Injectable, Logger } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../../config/app.config';
import { OpenAiService, parseJsonLoose } from '../../openai/openai.service';
import { V2PlacesRepository } from '../db/places.repository';
import { V2Db } from '../db/v2-db.service';
import { Meta, V2MetaService, ancestorNames } from '../recommend/meta.service';
import { V2EmbeddingService, toBuffer } from './embedding.service';

/** 이 점수 이하는 저장하지 않는다 (5장 "태그 규칙"). */
export const MIN_TAG_SCORE = 0.3;
export const MAX_TAGS = 10;
export const TAG_FORMAT_NAME = 'v2_place_tags';

const TAG_INSTRUCTIONS = `너는 여행 장소에 느낌 태그를 다는 사람이다.
- 주어진 태그 목록에서만 고른다. 목록에 없는 이름을 만들지 않는다.
- 장소마다 5~10개. 확신이 없으면 적게 고른다.
- score 는 0~1: 0.9~1.0 이 목적이면 가장 먼저 추천할 곳, 0.7~0.8 잘 어울림, 0.4~0.6 무난함.
- 시설(수영장, 주차 등)은 태그가 아니다. 설명에 없는 사실을 짐작하지 않는다.`;

export interface PlaceForText {
  id: number;
  name: string;
  name_local: string | null;
  category: string;
  region_id: number;
  description: string | null;
  address: string | null;
  details: Record<string, unknown> | null;
}

export class EnrichUnavailableError extends Error {}

/**
 * 관리 화면 버튼 뒤의 일: LLM 태그 달기, 임베딩 만들기 (5장, 8장).
 */
@Injectable()
export class V2PlaceEnrichService {
  private readonly logger = new Logger(V2PlaceEnrichService.name);

  constructor(
    @Inject(CONFIG) private readonly config: AppConfig,
    private readonly db: V2Db,
    private readonly places: V2PlacesRepository,
    private readonly meta: V2MetaService,
    private readonly openai: OpenAiService,
    private readonly embeddings: V2EmbeddingService,
  ) {}

  private async place(placeId: number): Promise<PlaceForText | undefined> {
    return this.db.one<PlaceForText>(
      `SELECT id, name, name_local, category, region_id, description, address, details
         FROM v2_places WHERE id = ?`,
      [placeId],
    );
  }

  /** LLM 으로 태그를 다시 단다. MANUAL 태그는 그대로 둔다. 저장한 LLM 태그를 돌려준다. */
  async generateTags(placeId: number): Promise<{ name: string; score: number }[] | null> {
    if (!this.openai.enabled) throw new EnrichUnavailableError('OPENAI_API_KEY 가 없어 태그를 만들 수 없다');
    const place = await this.place(placeId);
    if (!place) return null;
    const meta = await this.meta.get();
    const names = meta.tags.map((t) => t.name);
    if (!names.length) return [];

    const result = await this.openai.respond({
      instructions: TAG_INSTRUCTIONS,
      input: `태그 목록: ${names.join(', ')}\n\n장소:\n${describe(place, meta)}`,
      model: this.config.v2TagModel,
      effort: this.config.v2AnalyzeEffort,
      format: tagFormat(names),
      timeoutMs: 60_000,
    });
    const raw = parseJsonLoose<{ tags?: { name?: unknown; score?: unknown }[] }>(result.text);
    const tags = cleanTags(raw?.tags ?? [], meta);
    await this.places.regenerateTags(
      placeId,
      tags.map((t) => ({ tagId: t.tagId, score: t.score })),
    );
    this.logger.log(`v2 tags place=${placeId} → ${tags.map((t) => `${t.name}:${t.score}`).join(', ')}`);
    return tags.map(({ name, score }) => ({ name, score }));
  }

  /** 임베딩 문장을 만들어 저장한다. 태그·시설이 바뀐 뒤에 다시 부른다. */
  async rebuildEmbedding(placeId: number): Promise<{ model: string; sourceTxt: string } | null> {
    if (!this.embeddings.enabled) throw new EnrichUnavailableError('OPENAI_API_KEY 가 없어 임베딩을 만들 수 없다');
    const place = await this.place(placeId);
    if (!place) return null;
    const [meta, tags, facilities] = await Promise.all([
      this.meta.get(),
      this.places.tagsOf([placeId]),
      this.places.facilitiesOf([placeId]),
    ]);
    const sourceTxt = sourceTextOf(
      place,
      meta,
      tags.map((t) => t.name),
      facilities.filter((f) => f.status === 'YES').map((f) => f.name),
    );
    const [vector] = await this.embeddings.embed([sourceTxt], 30_000);
    await this.places.saveEmbedding(placeId, this.embeddings.model, sourceTxt, toBuffer(vector));
    return { model: this.embeddings.model, sourceTxt };
  }

  /** 임베딩이 없는 장소를 `limit` 개까지 채운다. 하나가 실패해도 나머지는 한다. */
  async fillMissingEmbeddings(limit: number): Promise<{ done: number[]; failed: { id: number; error: string }[] }> {
    const ids = await this.places.missingEmbeddings(this.embeddings.model, limit);
    const done: number[] = [];
    const failed: { id: number; error: string }[] = [];
    for (const id of ids) {
      try {
        await this.rebuildEmbedding(id);
        done.push(id);
      } catch (err) {
        if (err instanceof EnrichUnavailableError) throw err;
        failed.push({ id, error: String((err as Error)?.message ?? err) });
      }
    }
    return { done, failed };
  }
}

/** 장소를 모델이 읽을 글로. */
function describe(place: PlaceForText, meta: Meta): string {
  const region = meta.regions.find((r) => r.id === Number(place.region_id));
  const category = meta.categories.find((c) => c.code === place.category);
  return [
    `이름: ${place.name}${place.name_local ? ` (${place.name_local})` : ''}`,
    `종류: ${category?.name ?? place.category}`,
    region ? `지역: ${region.name}` : '',
    place.address ? `주소: ${place.address}` : '',
    place.description ? `설명: ${place.description}` : '',
    place.details && Object.keys(place.details).length ? `기타: ${JSON.stringify(place.details)}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * 임베딩 문장 (`v2_place_embeddings.source_txt`). 질의의 rewrittenQuery 와 비교되므로
 * 사람이 검색할 때 쓰는 말(지역·종류·느낌)이 들어가야 한다.
 *
 * 지역은 위 지역까지 적는다 ("강원 강릉 경포"). 검색은 하위 지역까지 내려가므로, 동네 이름만
 * 적으면 "강릉 바다" 에서 경포해수욕장이 강릉에 바로 붙은 해변보다 덜 비슷하게 나온다.
 */
export function sourceTextOf(place: PlaceForText, meta: Meta, tags: string[], facilities: string[]): string {
  const category = meta.categories.find((c) => c.code === place.category);
  const menu = Array.isArray(place.details?.menu) ? place.details.menu.join(', ') : '';
  return [
    `${regionPath(Number(place.region_id), meta)} ${category?.name ?? place.category} ${place.name}`.trim() + '.',
    place.description ?? '',
    menu ? `대표메뉴: ${menu}.` : '',
    tags.length ? `${tags.join(', ')}.` : '',
    facilities.length ? `시설: ${facilities.join(', ')}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** 넓은 지역부터 이어 쓴 이름. 나라는 뺀다. 이미 들어 있는 이름은 되풀이하지 않는다 ("제주 제주시" → "제주시"). */
function regionPath(regionId: number, meta: Meta): string {
  const region = meta.regions.find((r) => r.id === regionId);
  if (!region) return '';
  const countries = new Set(meta.regions.filter((r) => r.level === 'COUNTRY').map((r) => r.name));
  const names = ancestorNames(region, meta.regions).filter((n) => !countries.has(n));
  return names
    .filter((n, i) => !names.slice(0, i).some((narrower) => narrower.includes(n)))
    .reverse()
    .join(' ');
}

function tagFormat(names: string[]): Record<string, unknown> {
  return {
    type: 'json_schema',
    name: TAG_FORMAT_NAME,
    strict: true,
    schema: {
      type: 'object',
      additionalProperties: false,
      required: ['tags'],
      properties: {
        tags: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['name', 'score'],
            properties: { name: { type: 'string', enum: names }, score: { type: 'number' } },
          },
        },
      },
    },
  };
}

/** 모르는 이름·낮은 점수를 버리고, 겹치면 큰 점수, 점수순 MAX_TAGS 개. */
export function cleanTags(
  raw: { name?: unknown; score?: unknown }[],
  meta: Meta,
): { tagId: number; name: string; score: number }[] {
  const byName = new Map(meta.tags.map((t) => [t.name, t]));
  const best = new Map<number, { tagId: number; name: string; score: number }>();
  for (const item of Array.isArray(raw) ? raw : []) {
    const tag = typeof item?.name === 'string' ? byName.get(item.name) : undefined;
    const score = Number(item?.score);
    if (!tag || !Number.isFinite(score) || score <= MIN_TAG_SCORE) continue;
    const rounded = Math.round(Math.min(1, score) * 100) / 100;
    if ((best.get(tag.id)?.score ?? -1) < rounded) best.set(tag.id, { tagId: tag.id, name: tag.name, score: rounded });
  }
  return [...best.values()].sort((a, b) => b.score - a.score || a.tagId - b.tagId).slice(0, MAX_TAGS);
}
