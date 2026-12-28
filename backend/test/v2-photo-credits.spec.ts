import { creditLinkOf, creditsHtml, filePageOf } from '../src/modules/v2/links/photo-credits';

const COMMONS = 'https://upload.wikimedia.org/wikipedia/commons';

describe('사진 출처 페이지', () => {
  it('위키미디어 사진 주소에서 저작자가 적힌 파일 문서를 만든다', () => {
    expect(filePageOf(`${COMMONS}/thumb/a/ab/Osaka_Castle.jpg/800px-Osaka_Castle.jpg`)).toBe(
      'https://commons.wikimedia.org/wiki/File:Osaka_Castle.jpg',
    );
    expect(filePageOf(`${COMMONS}/a/ab/%EA%B0%95%EB%A6%89.jpg`)).toBe(
      'https://commons.wikimedia.org/wiki/File:%EA%B0%95%EB%A6%89.jpg',
    );
    expect(filePageOf('https://upload.wikimedia.org/wikipedia/ko/1/1f/A.jpg')).toBe('https://ko.wikipedia.org/wiki/File:A.jpg');
    // 위키백과 API 가 실제로 준 주소 (2026-12)
    expect(
      filePageOf('https://thumb.wikimedia.org/wikipedia/commons/thumb/1/14/Ojukheon_sarangchae.jpg/960px-Ojukheon_sarangchae.jpg'),
    ).toBe('https://commons.wikimedia.org/wiki/File:Ojukheon_sarangchae.jpg');
    expect(filePageOf('https://img.test/a.jpg')).toBeNull();
    expect(filePageOf('사진')).toBeNull();
  });

  it('위키미디어가 아니면 저장해 둔 출처를 쓰고, 웹 주소가 아니면 걸지 않는다', () => {
    const image_url = 'https://img.test/a.jpg';
    expect(creditLinkOf({ image_url, image_source: 'https://ko.wikipedia.org/wiki/a' })).toBe('https://ko.wikipedia.org/wiki/a');
    expect(creditLinkOf({ image_url, image_source: 'javascript:alert(1)' })).toBeNull();
    expect(creditLinkOf({ image_url, image_source: null })).toBeNull();
  });

  it('이름을 HTML 로 해석하지 않고, 앞뒤 쪽 링크를 단다', () => {
    const row = { id: 1, name: '<script>x</script>', region_name: '강릉', image_url: `${COMMONS}/a/ab/A.jpg`, image_source: null };
    const html = creditsHtml([row], 2, true);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('href="?page=1"');
    expect(html).toContain('href="?page=3"');
    expect(creditsHtml([], 1, false)).toContain('표시할 사진이 없습니다');
  });
});
