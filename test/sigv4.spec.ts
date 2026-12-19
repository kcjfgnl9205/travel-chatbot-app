import { encodeSegment, sha256Hex, signV4 } from '../src/common/storage/sigv4';

/**
 * AWS 문서(Signature V4, "Signature Calculations for the Authorization Header") 의 예제.
 * 같은 키·같은 시각·같은 요청이면 서명이 **글자 하나까지** 같아야 한다 — R2 는 틀린
 * 곳을 알려주지 않고 403 만 준다.
 */
const CRED = {
  accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
  secretAccessKey: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY',
  region: 'us-east-1',
  service: 's3',
};
const AT = new Date('2013-05-24T00:00:00Z');
const EMPTY = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

const signatureOf = (headers: Record<string, string>) => /Signature=(\w+)/.exec(headers.authorization)?.[1];

describe('SigV4 서명 (AWS 공식 예제)', () => {
  it('GET Object — Range 헤더', () => {
    const headers = signV4(
      {
        method: 'GET',
        url: new URL('https://examplebucket.s3.amazonaws.com/test.txt'),
        headers: { Range: 'bytes=0-9' },
        payloadHash: EMPTY,
      },
      CRED,
      AT,
    );
    expect(headers.authorization).toContain(
      'Credential=AKIAIOSFODNN7EXAMPLE/20130524/us-east-1/s3/aws4_request, ' +
        'SignedHeaders=host;range;x-amz-content-sha256;x-amz-date',
    );
    expect(signatureOf(headers)).toBe('f0e8bdb87c964420e857bd35b5d6ed310bd44f0170aba48dd91039c6036bdb41');
    expect(headers['x-amz-date']).toBe('20130524T000000Z');
  });

  it('PUT Object — 경로의 $ 를 %24 로 싼다', () => {
    const body = 'Welcome to Amazon S3.';
    expect(sha256Hex(body)).toBe('44ce7dd67c959e0d3524ffac1771dfbba87d2b6b4b4e99e42034a8b803f8b072');
    const headers = signV4(
      {
        method: 'PUT',
        url: new URL('https://examplebucket.s3.amazonaws.com/test$file.text'),
        headers: { Date: 'Fri, 24 May 2013 00:00:00 GMT', 'x-amz-storage-class': 'REDUCED_REDUNDANCY' },
        payloadHash: sha256Hex(body),
      },
      CRED,
      AT,
    );
    expect(signatureOf(headers)).toBe('98ad721746da40c64f1a55b78f14c238d841ea1380cd77a1b5971af0ece108bd');
  });

  it('encodeURIComponent 가 남기는 !\'()* 도 싼다', () => {
    expect(encodeSegment("a b!'()*~.jpg")).toBe('a%20b%21%27%28%29%2A~.jpg');
  });
});
