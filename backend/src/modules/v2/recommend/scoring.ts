/**
 * 추천 점수 (DESIGN.md 8장 "점수").
 *
 *   최종점수 = 벡터 유사도 × 0.5 + 태그 점수 × 0.35 + 인기도 × 0.15
 *   verify_status 가 AUTO 이면 × 0.9
 *   태그 점수 = Σ(장소의 태그 score × 가중치) ÷ Σ(가중치)
 *   원한 태그가 하나도 없으면 태그 몫 0.35 는 인기도로 간다 (0.5 : 0.5)
 *   지역·종류만 물은 질문이면 유사도 0.1 : 인기도 0.9 (`isPlainQuery`)
 *
 * 비율은 시작값이다. 테스트 발화로 맞춰 보고 여기서 고친다.
 */
export const SCORE_WEIGHTS = { similarity: 0.5, tags: 0.35, popularity: 0.15 } as const;
/** 조건 없는 질문의 유사도 몫. 나머지는 인기도다. 인기도가 같은 곳끼리 순서를 가를 만큼만 남긴다. */
export const PLAIN_SIMILARITY_WEIGHT = 0.1;
export const AUTO_PENALTY = 0.9;

/** 사용자가 말한 느낌·동행은 1.0, LLM 이 짐작한 느낌은 0.3 (7장 "분석 결과 처리"). */
export const TAG_WEIGHT = { explicit: 1, companion: 1, inferred: 0.3 } as const;

export interface ScoreInput {
  id: number;
  /** 질의와 장소 임베딩의 내적. 임베딩이 없으면 null. */
  similarity: number | null;
  /** 장소의 태그 이름 → 점수. */
  tags: Map<string, number>;
  popularity: number;
  auto: boolean;
}

export interface Scored {
  id: number;
  score: number;
  similarity: number;
  tagScore: number;
}

/** 질의가 원하는 태그와 가중치. 같은 태그가 여러 번 나오면 큰 가중치를 쓴다. */
export function wantedTags(q: {
  explicitTags: string[];
  inferredTags: string[];
  companion: string | null;
}): Map<string, number> {
  const wanted = new Map<string, number>();
  const put = (name: string, w: number) => wanted.set(name, Math.max(wanted.get(name) ?? 0, w));
  for (const t of q.inferredTags) put(t, TAG_WEIGHT.inferred);
  for (const t of q.explicitTags) put(t, TAG_WEIGHT.explicit);
  if (q.companion) put(q.companion, TAG_WEIGHT.companion);
  return wanted;
}

export function tagScore(placeTags: Map<string, number>, wanted: Map<string, number>): number {
  let num = 0;
  let den = 0;
  for (const [name, w] of wanted) {
    num += (placeTags.get(name) ?? 0) * w;
    den += w;
  }
  return den ? num / den : 0;
}

/**
 * 후보 전체를 점수순으로.
 *
 * 벡터 유사도는 좁은 범위(0.2~0.5)에 몰리기 쉬워서, 그대로 더하면 태그·인기도가 순위를
 * 다 정한다. **후보 안에서 최솟값 0, 최댓값 1 로 펴서** 더한다. 임베딩이 없는 장소는 0 이다.
 *
 * "강릉 관광지 추천해줘" 처럼 원한 태그가 없으면 태그 점수가 모두 0 이라 문장 유사도가
 * 순위를 다 정한다. 그런 질문은 유명한 곳을 묻는 것이므로 태그 몫을 인기도에 준다.
 *
 * `plain` 은 지역·종류 말고 조건이 없는 질문이다. 유사도에 담긴 뜻이 없으므로 몫을 더 줄인다.
 * 원한 태그가 있으면 `plain` 이어도 원래 비율이다.
 */
export function rank(inputs: ScoreInput[], wanted: Map<string, number>, plain = false): Scored[] {
  const sims = inputs.map((i) => i.similarity).filter((s): s is number => s !== null);
  const min = sims.length ? Math.min(...sims) : 0;
  const max = sims.length ? Math.max(...sims) : 0;
  const spread = max - min;
  const tagWeight = wanted.size ? SCORE_WEIGHTS.tags : 0;
  const similarityWeight = plain && !wanted.size ? PLAIN_SIMILARITY_WEIGHT : SCORE_WEIGHTS.similarity;
  const popularityWeight = 1 - similarityWeight - tagWeight;

  return inputs
    .map((i) => {
      const similarity =
        i.similarity === null ? 0 : spread > 1e-9 ? (i.similarity - min) / spread : sims.length ? 1 : 0;
      const tags = tagScore(i.tags, wanted);
      let score =
        similarity * similarityWeight +
        tags * tagWeight +
        clamp01(i.popularity) * popularityWeight;
      if (i.auto) score *= AUTO_PENALTY;
      return { id: i.id, score, similarity, tagScore: tags };
    })
    .sort((a, b) => b.score - a.score || a.id - b.id);
}

const clamp01 = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);

/** 두 좌표 사이 거리 (m). 카드에 "1.2km" 를 적을 때 쓴다 — 거르기는 DB 가 한다. */
export function distanceMeters(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** 반경(m) → 위도·경도 폭. 근처 검색이 인덱스로 먼저 거를 때 쓴다 (8장). */
export function boundingBox(lat: number, radiusM: number): { dLat: number; dLng: number } {
  const dLat = radiusM / 111_320;
  const cos = Math.cos((lat * Math.PI) / 180);
  return { dLat, dLng: cos > 1e-6 ? dLat / cos : 180 };
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10}m` : `${(m / 1000).toFixed(1)}km`;
}
