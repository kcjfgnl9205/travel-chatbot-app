import { Inject, Injectable } from '@nestjs/common';

import { FetchTimeoutError, fetchWithTimeout } from '../../../common/fetch';
import { AppConfig, CONFIG, openaiEnabled } from '../../../config/app.config';
import { requestHeaders } from '../../openai/openai.service';

/**
 * OpenAI 임베딩 (`POST /embeddings`). 장소 문장과 사용자 질의를 같은 모델로 벡터로 바꾼다.
 *
 * v1 `OpenAiService` 는 Responses API 하나만 부르므로 여기 따로 둔다. 헤더(프로젝트·조직)는
 * 같은 함수를 써서 v1 과 같은 키·프로젝트로 붙는다.
 *
 * ⚠️ 발화와 장소는 **같은 모델·같은 차원**이어야 비교가 된다. 모델은 V2_EMBEDDING_MODEL
 *    하나로 정하고, 장소 임베딩은 `(place_id, model)` 로 저장해 모델을 바꿀 때 둘이
 *    한동안 같이 있을 수 있게 했다 (DESIGN.md 15장).
 */
@Injectable()
export class V2EmbeddingService {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  get enabled(): boolean {
    return openaiEnabled(this.config);
  }

  get model(): string {
    return this.config.v2EmbeddingModel;
  }

  /** 문장들 → 길이 1 로 맞춘 벡터들 (순서 그대로). */
  async embed(texts: string[], timeoutMs = this.config.v2EmbeddingTimeoutMs): Promise<Float32Array[]> {
    if (!texts.length) return [];
    if (!this.enabled) throw new Error('OPENAI_API_KEY 가 없어 임베딩을 만들 수 없다');
    const url = `${this.config.openaiApiBase.replace(/\/+$/, '')}/embeddings`;
    try {
      return await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: requestHeaders(this.config),
          body: JSON.stringify({ model: this.model, input: texts }),
        },
        timeoutMs,
        async (res) => {
          if (!res.ok) {
            const detail = (await res.text().catch(() => '')).slice(0, 300);
            throw new Error(`openai embeddings HTTP ${res.status}: ${redact(detail, this.config.openaiApiKey)}`);
          }
          const body = (await res.json()) as { data?: { index?: number; embedding?: number[] }[] };
          const rows = [...(body.data ?? [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
          if (rows.length !== texts.length) throw new Error('openai embeddings: 개수가 맞지 않는다');
          return rows.map((r) => normalize(Float32Array.from(r.embedding ?? [])));
        },
      );
    } catch (err) {
      if (err instanceof FetchTimeoutError) throw new Error(`openai embeddings timeout after ${timeoutMs}ms`);
      throw err;
    }
  }
}

function redact(text: string, key: string): string {
  return key ? text.split(key).join('***') : text;
}

/** Float32 배열 → BLOB. */
export const toBuffer = (v: Float32Array): Buffer => Buffer.from(v.buffer, v.byteOffset, v.byteLength);

/**
 * BLOB → Float32 배열.
 *
 * ⚠️ 복사한다. DB 가 준 Buffer 는 큰 버퍼의 일부라 시작 위치가 4의 배수가 아닐 수 있고,
 *    그러면 `new Float32Array(buf.buffer, offset)` 이 RangeError 로 죽는다.
 */
export const toVector = (b: Buffer): Float32Array => new Float32Array(new Uint8Array(b).buffer);

/** 길이를 1 로. 그러면 내적이 곧 코사인 유사도다. */
export function normalize(v: Float32Array): Float32Array {
  let sum = 0;
  for (let i = 0; i < v.length; i += 1) sum += v[i] * v[i];
  const norm = Math.sqrt(sum);
  if (!norm) return v;
  for (let i = 0; i < v.length; i += 1) v[i] /= norm;
  return v;
}

/** 내적. 길이가 다르면(모델이 섞였다) 0 — 비교할 수 없는 것을 비슷하다고 하지 않는다. */
export function dot(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) return 0;
  let sum = 0;
  for (let i = 0; i < a.length; i += 1) sum += a[i] * b[i];
  return sum;
}
