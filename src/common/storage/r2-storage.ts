import { Inject, Injectable } from '@nestjs/common';

import { AppConfig, CONFIG } from '../../config/app.config';
import { fetchWithTimeout } from '../fetch';
import { encodeSegment, sha256Hex, signV4 } from './sigv4';

/** 업로드 한 번을 기다리는 시간. 5MB 를 R2 에 넣는 데 보통 1초 안쪽이다. */
const PUT_TIMEOUT_MS = 20_000;

/**
 * Cloudflare R2 에 파일을 넣는다. **관리 화면의 사진 업로드가 유일한 쓰임이다.**
 *
 * 다섯 값(R2_*)이 다 있어야 켜진다. 하나라도 비면 `enabled=false` 이고 업로드 경로는
 * 503 이다 — 반쯤 설정된 채 올렸다가 "올라갔는데 주소가 안 열린다" 가 되는 것보다 낫다.
 *
 * ⚠️ **카톡 카드에 나가는 주소는 `R2_PUBLIC_BASE_URL` 쪽이다.** 업로드 엔드포인트
 *    (`*.r2.cloudflarestorage.com`)는 서명 없이는 안 열리므로 카드에 쓰면 사진이 안 나온다.
 *    공개 주소는 버킷에 붙인 사용자 도메인(예: https://img.puzmu.com)을 쓴다 —
 *    r2.dev 주소는 Cloudflare 가 개발용으로만 두고 요청 수를 제한한다.
 */
@Injectable()
export class R2Storage {
  constructor(@Inject(CONFIG) private readonly config: AppConfig) {}

  get enabled(): boolean {
    const c = this.config;
    return Boolean(c.r2AccountId && c.r2AccessKeyId && c.r2SecretAccessKey && c.r2Bucket && c.r2PublicBaseUrl);
  }

  /**
   * `key` 에 넣고 **공개 주소**를 돌려준다. 실패하면 던진다 (R2 가 준 응답 일부를 담아서).
   *
   * 키는 한 번 쓰고 다시 쓰지 않는다는 전제로 1년 캐시를 건다 — 사진을 바꾸면 새 키로
   * 올린다. 같은 키에 덮어쓰면 카카오·브라우저·Cloudflare 캐시에 옛 사진이 남는다.
   */
  async put(key: string, body: Buffer, contentType: string): Promise<string> {
    if (!this.enabled) throw new Error('R2 가 설정되지 않았다');
    const c = this.config;
    const path = key.split('/').map(encodeSegment).join('/');
    const endpoint = (c.r2Endpoint || `https://${c.r2AccountId}.r2.cloudflarestorage.com`).replace(/\/+$/, '');
    const url = new URL(`${endpoint}/${encodeSegment(c.r2Bucket)}/${path}`);

    const headers = signV4(
      {
        method: 'PUT',
        url,
        headers: {
          'content-type': contentType,
          'cache-control': 'public, max-age=31536000, immutable',
        },
        payloadHash: sha256Hex(body),
      },
      {
        accessKeyId: c.r2AccessKeyId,
        secretAccessKey: c.r2SecretAccessKey,
        region: 'auto',
        service: 's3',
      },
      new Date(),
    );

    await fetchWithTimeout(
      url,
      { method: 'PUT', headers, body: new Uint8Array(body) },
      PUT_TIMEOUT_MS,
      async (res) => {
        if (res.ok) return;
        const detail = (await res.text().catch(() => '')).slice(0, 300);
        throw new Error(`R2 PUT ${res.status}: ${detail}`);
      },
    );
    return `${c.r2PublicBaseUrl.replace(/\/+$/, '')}/${path}`;
  }
}
