#!/usr/bin/env node
/**
 * 비어 있는 지역을 쭉 채운다 (DESIGN.md 11장).
 *
 * 관리 API 는 요청 하나가 끝나야 답하고 그 앞에 nginx 의 120초가 있어서, 한 번에
 * 지역 두세 곳씩만 돈다. 채울 지역이 436곳이라 사람이 버튼을 146번 누를 수는 없다.
 * 이 스크립트가 그 반복을 대신한다 — **서버에 장기 작업을 두지 않으려고** 이렇게 했다.
 * 중간에 끊어도 진행 상황은 `v2_place_fill_logs` 에 남아 있어서 다시 돌리면 이어서 간다.
 *
 *   DEBUG_TOKEN=... node scripts/v2-fill-places.mjs --base https://example.com
 *   DEBUG_TOKEN=... node scripts/v2-fill-places.mjs --category BEACH --country KR
 *
 * | 인자 | 기본값 | 뜻 |
 * |---|---|---|
 * | `--base` | http://localhost:3000 | 서버 주소 |
 * | `--category` | ATTRACTION | 채울 종류 (ATTRACTION · BEACH) |
 * | `--limit` | 2 | 한 번에 돌릴 지역 수 (서버 상한 3) |
 * | `--country` | (전부) | 이 나라만 (KR) |
 * | `--delay` | 1 | 호출 사이 쉬는 초 |
 * | `--max` | (끝까지) | 이번에 돌릴 지역 수 상한. 비용을 시험 삼아 재 볼 때 |
 */

const args = parseArgs(process.argv.slice(2));
const base = (args.base ?? 'http://localhost:3000').replace(/\/+$/, '');
const token = process.env.DEBUG_TOKEN ?? args.token;
const category = (args.category ?? 'ATTRACTION').toUpperCase();
const limit = Number(args.limit ?? 2);
const delayMs = Math.max(0, Number(args.delay ?? 1) * 1000);
const max = args.max ? Number(args.max) : Infinity;

if (!token) {
  console.error('DEBUG_TOKEN 이 필요하다: DEBUG_TOKEN=... node scripts/v2-fill-places.mjs');
  process.exit(1);
}

const query = new URLSearchParams({ category, limit: String(limit) });
if (args.country) query.set('countryCode', String(args.country).toUpperCase());

const started = Date.now();
let regions = 0;
let saved = 0;

const status = await call(`/api/v2/admin/places/fill/status?category=${category}${args.country ? `&countryCode=${args.country}` : ''}`, 'GET');
console.log(`시작 — ${category}: 지역 ${status.done}/${status.regions} 끝남, 장소 ${status.places}개`);

while (regions < max) {
  const run = await call(`/api/v2/admin/places/fill/next?${query}`, 'POST');
  for (const r of run.results) {
    regions += 1;
    saved += r.saved;
    const dropped = r.dropped.length ? ` (버림 ${r.dropped.length}: ${r.dropped[0].reason})` : '';
    console.log(
      `  ${r.regionName} ${r.category} — ${r.skipped ? '건너뜀' : `${r.saved}/${r.found}개 저장${dropped}`}` +
        ` · 남은 지역 ${run.remaining}`,
    );
  }
  if (!run.results.length || run.remaining === 0) break;
  if (delayMs) await sleep(delayMs);
}

const minutes = ((Date.now() - started) / 60_000).toFixed(1);
console.log(`끝 — 지역 ${regions}곳, 장소 ${saved}개, ${minutes}분`);

async function call(path, method) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const res = await fetch(`${base}${path}`, { method, headers: { 'x-debug-token': token } });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
      return body;
    } catch (err) {
      // 한 지역이 실패해도 서버는 기록을 남기고 다음으로 간다. 네트워크가 흔들린
      // 경우만 다시 걸어 보고, 세 번 실패하면 멈춘다 — 조용히 계속 돌면 요금만 난다.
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
