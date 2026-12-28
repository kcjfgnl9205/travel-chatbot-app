import { createHash, createHmac } from 'node:crypto';

/**
 * AWS Signature V4 — S3 호환 저장소(Cloudflare R2)에 요청 하나를 서명한다.
 *
 * SDK(@aws-sdk/client-s3)를 들이지 않고 직접 쓴 이유는 로그인 토큰(auth/token.ts)과 같다 —
 * 필요한 건 PUT 한 종류이고, 그걸 위해 패키지 수십 개를 들이는 것보다 서명 60줄이 낫다.
 *
 * ⚠️ **AWS 문서의 예제 서명과 글자 하나까지 같아야 한다.** 틀리면 R2 가 403
 *    SignatureDoesNotMatch 를 주는데, 어디가 틀렸는지는 알려주지 않는다. 그래서
 *    [sigv4.spec.ts](../../../test/sigv4.spec.ts)가 공식 예제 두 개로 확인한다.
 */
export interface SigV4Credentials {
  accessKeyId: string;
  secretAccessKey: string;
  /** R2 는 'auto' */
  region: string;
  service: string;
}

export interface SigV4Request {
  method: string;
  url: URL;
  /** 보낼 헤더. 전부 서명에 들어간다. host·x-amz-date·x-amz-content-sha256 은 여기서 붙인다. */
  headers: Record<string, string>;
  /** 본문 sha256 (hex). */
  payloadHash: string;
}

/** 서명된 헤더 전체 (Authorization 포함). `host` 는 fetch 가 URL 로 붙이므로 돌려주지 않는다. */
export function signV4(req: SigV4Request, cred: SigV4Credentials, now: Date): Record<string, string> {
  const amzDate = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const day = amzDate.slice(0, 8);
  const scope = `${day}/${cred.region}/${cred.service}/aws4_request`;

  const headers: Record<string, string> = {
    ...lower(req.headers),
    'x-amz-content-sha256': req.payloadHash,
    'x-amz-date': amzDate,
  };
  const signing: Record<string, string> = { ...headers, host: req.url.host };
  const names = Object.keys(signing).sort();
  const signedHeaders = names.join(';');

  const canonical = [
    req.method.toUpperCase(),
    canonicalPath(req.url),
    canonicalQuery(req.url),
    names.map((n) => `${n}:${signing[n].trim().replace(/\s+/g, ' ')}\n`).join(''),
    signedHeaders,
    req.payloadHash,
  ].join('\n');

  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonical)].join('\n');
  let key: Buffer = hmac(`AWS4${cred.secretAccessKey}`, day);
  for (const part of [cred.region, cred.service, 'aws4_request']) key = hmac(key, part);
  const signature = createHmac('sha256', key).update(toSign).digest('hex');

  return {
    ...headers,
    authorization:
      `AWS4-HMAC-SHA256 Credential=${cred.accessKeyId}/${scope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

export function sha256Hex(data: string | Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

/**
 * 경로 한 조각을 S3 방식으로 인코딩한다 — 영숫자와 `-._~` 말고는 전부 `%XX`.
 * `encodeURIComponent` 는 `!'()*` 를 남겨서 그대로 쓰면 서명이 어긋난다.
 */
export function encodeSegment(segment: string): string {
  return encodeURIComponent(segment).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
}

/** URL 의 경로는 이미 인코딩돼 있다. 한 번 풀고 S3 규칙으로 다시 싼다 (두 번 싸지 않는다). */
function canonicalPath(url: URL): string {
  return url.pathname
    .split('/')
    .map((s) => encodeSegment(decodeURIComponent(s)))
    .join('/');
}

function canonicalQuery(url: URL): string {
  return [...url.searchParams.entries()]
    .map(([k, v]) => [encodeSegment(k), encodeSegment(v)])
    .sort(([a, x], [b, y]) => (a === b ? (x < y ? -1 : 1) : a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

function lower(headers: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]));
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac('sha256', key).update(data).digest();
}
