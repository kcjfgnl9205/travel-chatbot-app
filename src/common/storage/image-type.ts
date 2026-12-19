/**
 * 올라온 파일이 정말 그림인가 — **내용의 첫 바이트로** 판정한다.
 *
 * ⚠️ 브라우저가 보낸 Content-Type 이나 파일 이름은 믿지 않는다. 확장자만 .jpg 로 바꾼
 *    HTML 을 받아 우리 이미지 도메인에 올리면, 그 주소가 남의 페이지를 띄우는 데 쓰인다.
 *    저장할 때의 Content-Type 도 여기서 정한 값만 쓴다.
 *
 * 카카오 listCard 가 그리는 것만 받는다 (JPEG·PNG·WebP). GIF 는 움직이지 않고 첫 장만
 * 나와서 받지 않는다.
 */
export interface ImageType {
  ext: 'jpg' | 'png' | 'webp';
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
}

export function sniffImage(buf: Buffer): ImageType | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }
  if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG)) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return null;
}

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
