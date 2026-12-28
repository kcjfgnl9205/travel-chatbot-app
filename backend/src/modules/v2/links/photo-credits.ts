/**
 * 사진 출처·저작권 페이지의 내용. 카드에는 출처를 적지 않으므로 여기서 밝힌다.
 */
export interface PhotoCreditRow {
  id: number;
  name: string;
  region_name: string | null;
  image_url: string;
  image_source: string | null;
}

/** 한 쪽에 보여주는 사진 수. */
export const CREDITS_PAGE_SIZE = 100;

/** 위키미디어가 사진을 주는 곳. 원본은 upload, 줄인 사진은 thumb 로 온다. */
const IMAGE_HOSTS = ['upload.wikimedia.org', 'thumb.wikimedia.org'];

/**
 * 위키미디어 사진 주소 → 그 사진의 **파일 문서**. 저작자와 라이선스는 여기 적혀 있다.
 *
 * `image_source` 는 대개 장소를 설명하는 위키백과 문서라 거기에는 저작자가 안 보인다.
 *
 *   …/wikipedia/commons/thumb/a/ab/이름.jpg/800px-이름.jpg → commons.wikimedia.org/wiki/File:이름.jpg
 *   …/wikipedia/ko/a/ab/이름.jpg                          → ko.wikipedia.org/wiki/File:이름.jpg
 */
export function filePageOf(imageUrl: string): string | null {
  let url: URL;
  try {
    url = new URL(imageUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || !IMAGE_HOSTS.includes(url.hostname)) return null;
  const m = /^\/wikipedia\/([a-z-]+)\/(?:thumb\/)?[0-9a-f]\/[0-9a-f]{2}\/([^/]+)/.exec(url.pathname);
  if (!m) return null;
  const host = m[1] === 'commons' ? 'commons.wikimedia.org' : `${m[1]}.wikipedia.org`;
  return `https://${host}/wiki/File:${m[2]}`;
}

/** 출처 링크. 파일 문서를 먼저 쓰고, 없으면 저장해 둔 출처. http(s) 가 아니면 걸지 않는다. */
export function creditLinkOf(row: Pick<PhotoCreditRow, 'image_url' | 'image_source'>): string | null {
  const file = filePageOf(row.image_url);
  if (file) return file;
  return row.image_source && /^https?:\/\//i.test(row.image_source) ? row.image_source : null;
}

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (c) => ENTITIES[c]);

function itemHtml(row: PhotoCreditRow): string {
  const link = creditLinkOf(row);
  if (!link) return '';
  const region = row.region_name ? ` <small>${escapeHtml(row.region_name)}</small>` : '';
  return `<li>${escapeHtml(row.name)}${region}<br><a href="${escapeHtml(link)}" rel="noopener nofollow">저작자·라이선스 보기</a></li>`;
}

export function creditsHtml(rows: PhotoCreditRow[], page: number, hasNext: boolean): string {
  const nav = [
    page > 1 ? `<a href="?page=${page - 1}">이전</a>` : '',
    hasNext ? `<a href="?page=${page + 1}">다음</a>` : '',
  ].filter(Boolean).join(' · ');
  const list = rows.map(itemHtml).join('\n');
  return `<!doctype html>
<html lang="ko"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>사진 출처와 저작권</title>
<style>
body{font-family:-apple-system,sans-serif;max-width:640px;margin:0 auto;padding:32px 20px;line-height:1.6;color:#222}
h1{font-size:22px}h2{font-size:17px;margin-top:32px}ul{list-style:none;padding:0}
li{padding:10px 0;border-bottom:1px solid #eee}small{color:#666}
</style></head>
<body>
<h1>사진 출처와 저작권</h1>
<p>장소 추천에 나오는 사진 가운데 위키백과·위키미디어 커먼즈 등에서 가져온 사진의 출처입니다.</p>
<p>사진의 저작권은 각 저작자에게 있으며, 사진마다 정해진 라이선스(CC BY, CC BY-SA, 퍼블릭 도메인 등)를 따릅니다. 저작자 이름과 라이선스는 아래 링크에서 볼 수 있습니다.</p>
<p>챗봇에서는 사진의 크기를 줄이거나 일부를 잘라서 보여줄 수 있습니다.</p>
<h2>사진 목록</h2>
${list ? `<ul>\n${list}\n</ul>` : '<p>표시할 사진이 없습니다.</p>'}
${nav ? `<p>${nav}</p>` : ''}
</body></html>`;
}
