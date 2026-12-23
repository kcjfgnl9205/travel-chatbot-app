import { normalize } from '../src/modules/v2/ai/embedding.service';

/**
 * v2 임베딩 대역. 실제 API 대신 글자 두 개씩 묶은 조각을 64칸에 흩어 벡터를 만든다.
 * 겹치는 말이 많으면 내적이 커진다 — 순위 테스트에 쓸 만큼만 그럴듯하다.
 */
export class FakeV2EmbeddingService {
  enabled = true;
  model = 'fake-embedding';
  readonly calls: string[][] = [];
  failNext = false;

  async embed(texts: string[]): Promise<Float32Array[]> {
    this.calls.push(texts);
    if (this.failNext) {
      this.failNext = false;
      throw new Error('embedding unavailable');
    }
    return texts.map(vectorOf);
  }

  reset(): void {
    this.enabled = true;
    this.calls.length = 0;
    this.failNext = false;
  }
}

export function vectorOf(text: string): Float32Array {
  const v = new Float32Array(64);
  const s = text.replace(/\s+/g, '');
  for (let i = 0; i < s.length - 1; i += 1) {
    const code = s.charCodeAt(i) * 31 + s.charCodeAt(i + 1);
    v[code % 64] += 1;
  }
  return normalize(v);
}
