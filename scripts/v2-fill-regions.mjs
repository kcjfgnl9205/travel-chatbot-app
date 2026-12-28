#!/usr/bin/env node
/**
 * 장소를 채울 지역 목록을 뽑는다. 에이전트에게 "이 436곳을 채워라" 고 넘길 입력이다.
 *
 * **시·군(CITY)과 여행 동네(DISTRICT)만** 나온다. 장소는 가장 좁은 지역에 들어가야
 * 하고(검색은 아래로 내려가도 위로는 안 올라간다), 시·도와 나라는 하위 지역의 장소로
 * 답한다 (DESIGN.md 11장 "어디에 넣나").
 *
 * **동네가 시·군보다 먼저** 나온다. 같은 장소는 한 번만 들어가므로(고유 키), 해운대가
 * 부산보다 먼저 가져가야 "해운대 관광지" 가 빈손이 되지 않는다. 이 순서대로 돌려라.
 *
 *   DEBUG_TOKEN=... node scripts/v2-fill-regions.mjs --base https://서버주소 > regions.json
 *   DEBUG_TOKEN=... node scripts/v2-fill-regions.mjs --country KR --format csv
 *
 * | 인자 | 기본값 | 뜻 |
 * |---|---|---|
 * | `--base` | http://localhost:3000 | 서버 주소 |
 * | `--country` | (전부) | 이 나라만 (KR) |
 * | `--format` | json | json · csv · text |
 * | `--pending` | (전부) | 아직 안 채운 곳만. `--category` 와 같이 쓴다 |
 * | `--category` | ATTRACTION | `--pending` 이 볼 종류 |
 *
 * 나오는 칸: `id`(그대로 import 의 regionId 로 쓴다), `name`, `level`, `country`,
 * `path`(대한민국 > 강원 > 강릉 > 경포 — 같은 이름 동네를 헷갈리지 않게).
 */

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? 'http://localhost:3000').replace(/\/+$/, '');
const token = process.env.DEBUG_TOKEN ?? args.token;
const format = args.format ?? 'json';

if (!token) {
  console.error('DEBUG_TOKEN 이 필요하다: DEBUG_TOKEN=... node scripts/v2-fill-regions.mjs');
  process.exit(1);
}

// 지역 전체를 받아 둔다 — 상위 경로(path)를 만들려면 시·도와 나라 행도 필요하다.
const all = await list('/api/v2/admin/regions?pageSize=1000');
const byId = new Map(all.map((r) => [r.id, r]));

const pathOf = (region) => {
  const names = [];
  for (let cur = region, guard = 0; cur && guard < 10; guard += 1) {
    names.unshift(cur.name);
    cur = cur.parentId === null || cur.parentId === undefined ? null : byId.get(cur.parentId);
  }
  return names.join(' > ');
};
const countryOf = (region) => {
  let cur = region;
  while (cur && cur.parentId !== null && cur.parentId !== undefined) cur = byId.get(cur.parentId) ?? null;
  return cur?.name ?? '';
};

let rows = all
  .filter((r) => r.level === 'CITY' || r.level === 'DISTRICT')
  .map((r) => ({
    id: r.id,
    name: r.name,
    level: r.level,
    country: countryOf(r),
    countryCode: r.countryCode,
    path: pathOf(r),
  }));

if (args.country) {
  const code = String(args.country).toUpperCase();
  rows = rows.filter((r) => r.countryCode === code);
}

// 아직 안 채운 곳만 — fill_logs 에 DONE 이 없는 지역이다.
if (args.pending) {
  const category = (args.category ?? 'ATTRACTION').toUpperCase();
  const logs = await list(`/api/v2/admin/place-fill-logs?pageSize=1000&category=${category}`);
  const done = new Set(logs.filter((l) => l.status === 'DONE').map((l) => l.regionId));
  rows = rows.filter((r) => !done.has(r.id));
}

// 동네 먼저, 그 다음 시·군. 나라 안에서는 경로순.
rows.sort(
  (a, b) =>
    (a.level === 'DISTRICT' ? 0 : 1) - (b.level === 'DISTRICT' ? 0 : 1) ||
    (a.countryCode === 'KR' ? 0 : 1) - (b.countryCode === 'KR' ? 0 : 1) ||
    a.path.localeCompare(b.path, 'ko'),
);

if (format === 'csv') {
  console.log('id,level,name,country,path');
  for (const r of rows) console.log(`${r.id},${r.level},${r.name},${r.country},"${r.path}"`);
} else if (format === 'text') {
  for (const r of rows) console.log(`${String(r.id).padStart(4)} ${r.level.padEnd(8)} ${r.path}`);
} else {
  console.log(JSON.stringify(rows, null, 1));
}
console.error(
  `지역 ${rows.length}곳 (동네 ${rows.filter((r) => r.level === 'DISTRICT').length}, ` +
    `시·군 ${rows.filter((r) => r.level === 'CITY').length})`,
);

async function list(path) {
  const res = await fetch(`${base}${path}`, { headers: { 'x-debug-token': token } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  return body.items ?? [];
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    out[key] = next && !next.startsWith('--') ? (i += 1, next) : 'true';
  }
  return out;
}
