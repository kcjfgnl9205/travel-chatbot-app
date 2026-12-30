#!/usr/bin/env node
/**
 * 시·군마다 인기 순위를 다시 매긴다 (PLACE-IMPORT.md 8장).
 *
 * 인기도는 받기·채우기 한 번 안에서만 매겨져서, 같은 강릉이라도 강릉·경포·안목·주문진에
 * 1.0 짜리 1등이 따로 생긴다. 조건 없는 질문은 인기도가 점수의 90% 라 그 동점자들이
 * 카드 순서를 흐린다. 등록을 끝낸 뒤 이걸 한 번 돌리면 시·군 하나가 한 축이 된다.
 *
 *   DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs --base https://example.com
 *   DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs --region 강릉 --dry
 *
 * | 인자 | 기본값 | 뜻 |
 * |---|---|---|
 * | `--base` | http://localhost:3000 | 서버 주소 |
 * | `--categories` | ATTRACTION,BEACH | 함께 셀 종류 (같이 나가는 것은 같이 센다) |
 * | `--region` | (전부) | 이 시·군만. 이름이나 id |
 * | `--country` | (전부) | 이 나라만 (KR) |
 * | `--dry` | 꺼짐 | 저장하지 않고 순서만 받아 본다 |
 * | `--delay` | 1 | 호출 사이 쉬는 초 |
 * | `--max` | (끝까지) | 이번에 돌릴 시·군 수 상한 |
 */

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? 'http://localhost:3000').replace(/\/+$/, '');
const token = process.env.DEBUG_TOKEN ?? args.token;
const categories = String(args.categories ?? 'ATTRACTION,BEACH').toUpperCase().split(',').filter(Boolean);
const delayMs = Math.max(0, Number(args.delay ?? 1) * 1000);
const max = args.max ? Number(args.max) : Infinity;
const dry = args.dry === 'true';

if (!token) {
  console.error('DEBUG_TOKEN 이 필요하다: DEBUG_TOKEN=... node scripts/v2-rerank-places.mjs');
  process.exit(1);
}

const targets = args.region ? [{ id: undefined, name: String(args.region) }] : await cities();
console.log(`시작 — 시·군 ${targets.length}곳, 종류 ${categories.join('·')}${dry ? ' (dry)' : ''}`);

let done = 0;
let ranked = 0;
for (const region of targets) {
  if (done >= max) break;
  const body = { regionId: region.id, regionName: region.id ? undefined : region.name, categories };
  const result = await call(`/api/v2/admin/places/popularity/rerank${dry ? '?dryRun=true' : ''}`, body);
  done += 1;
  // 장소가 없거나 한 곳뿐인 지역은 모델을 부르지 않는다. 조용히 넘어간다.
  if (result.total < 2) continue;
  ranked += 1;
  const top = result.places.slice(0, 3).map((p) => p.name).join(', ');
  const missed = result.ordered < result.total ? ` ⚠️ 모델이 ${result.total - result.ordered}곳을 빠뜨렸다` : '';
  console.log(`  ${result.regionName} — ${result.total}곳: ${top} …${missed}`);
  if (delayMs) await sleep(delayMs);
}

console.log(`끝 — 시·군 ${done}곳 중 ${ranked}곳을 다시 세웠다`);

/** 채울 수 있는 시·군. 동네(DISTRICT)는 그 위 시·군이 한꺼번에 센다. */
async function cities() {
  const query = new URLSearchParams({ level: 'CITY', pageSize: '1000' });
  if (args.country) query.set('countryCode', String(args.country).toUpperCase());
  const page = await call(`/api/v2/admin/regions?${query}`, null);
  return page.items.map((r) => ({ id: r.id, name: r.name }));
}

async function call(path, body) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(`${base}${path}`, {
        method: body === null ? 'GET' : 'POST',
        headers: { 'x-debug-token': token, ...(body === null ? {} : { 'content-type': 'application/json' }) },
        body: body === null ? undefined : JSON.stringify(body),
      });
      const payload = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(payload).slice(0, 300)}`);
      return payload;
    } catch (err) {
      // 모델 호출이 한 번 흔들릴 수 있다. 세 번 실패하면 멈춘다 — 조용히 계속 돌면 요금만 난다.
      if (attempt >= 3) throw err;
      console.warn(`  재시도 ${attempt}/2 — ${err.message}`);
      await sleep(5000);
    }
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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
