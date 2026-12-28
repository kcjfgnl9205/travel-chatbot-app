#!/usr/bin/env node
/**
 * 썸네일이 없는 v2 관광지·바다에 사진을 쭉 채운다. 위키미디어라 무료이고 모델을 안 부른다.
 * 새로 등록된 장소는 서버가 알아서 찾으므로, 이건 **전에 넣은 장소**와 놓친 것을 주울 때 쓴다.
 *
 *   DEBUG_TOKEN=... node scripts/v2-fill-images.mjs --base https://example.com
 *   DEBUG_TOKEN=... node scripts/v2-fill-images.mjs --region 3
 *
 * 중간에 끊어도 된다. 채운 칸은 건너뛰고 빈 칸만 다시 본다.
 */
const args = process.argv.slice(2);
const arg = (name) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : undefined);
const base = (arg('base') ?? 'http://localhost:3000').replace(/\/+$/, '');
const token = process.env.DEBUG_TOKEN;
if (!token) {
  console.error('DEBUG_TOKEN 이 필요하다: DEBUG_TOKEN=... node scripts/v2-fill-images.mjs');
  process.exit(1);
}

let afterId = null;
let filled = 0;
const missing = [];
do {
  const query = new URLSearchParams({ limit: '20' });
  if (arg('region')) query.set('regionId', arg('region'));
  if (afterId) query.set('afterId', String(afterId));
  const res = await fetch(`${base}/api/v2/admin/places/images/fill?${query}`, {
    method: 'POST',
    headers: { 'x-debug-token': token },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const run = await res.json();
  filled += run.filled;
  missing.push(...run.missing);
  afterId = run.nextAfterId;
  console.log(`  채움 ${filled} · 못 찾음 ${missing.length}${afterId ? ` · id ${afterId} 까지` : ''}`);
} while (afterId);

console.log(`끝 — 사진 ${filled}곳`);
if (missing.length) console.log(`직접 넣을 곳:\n${missing.map((m) => `  ${m.id} ${m.name}`).join('\n')}`);
