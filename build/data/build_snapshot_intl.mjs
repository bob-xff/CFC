#!/usr/bin/env node
// 海外联赛统一快照生成器（V2.7-0/1/2 海外部分）
// 用法: node build/data/build_snapshot_intl.mjs [--apply]
// 默认只预览报告；--apply 才写 build/data/snapshot_intl.json
// 数据源: build/tm_players.json.gz（德转 dump，gitignored）
// 产物: 稳定 TM ID 主键、确定性排序、剥离 PII、连跑两次 sha256 相同
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gunzipSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const APPLY = process.argv.includes('--apply');
const OUT = join(HERE, 'snapshot_intl.json');
const ADJ = join(HERE, 'adjudications.json');
const MANUAL = join(HERE, 'adjudications_manual.json');
const HTML = join(ROOT, 'football-career-simulator.html');
const DUMP = join(ROOT, 'build', 'tm_players.json.gz');
const CLUB_MAP = join(ROOT, 'build', '_tm_club_map.json');

// 德转俱乐部全称与游戏映射表写法不一致的少数几支（人工核对）
const CLUB_ALIAS = {
  '1.FSV Mainz 05': '1. Fußball- und Sportverein Mainz 05',
  'AS Monaco': 'Association sportive de Monaco Football Club',
};

// V2.6.3 手工粘贴的球队绕过了 _tm_club_map.json，这里补上（人工核对 dump 队名）
const GAME_TO_TM = {
  '蔚山HD': 'Ulsan Hyundai Football Club',
  '全北现代': 'Jeonbuk Hyundai Motors',
  '浦项制铁': 'Football Club Pohang Steelers',
  '首尔FC': 'Football Club Seoul',
  '光州FC': 'Gwangju Football Club',
  '仁川联': 'Incheon United Football Club',
  '金泉尚武': 'Gimcheon Sangmu Football Club',
  '悉尼FC': 'Sydney FC',
};

// 德转细分位置 → 游戏位置码
const POS_MAP = {
  'Goalkeeper': 'GK',
  'Defender - Centre-Back': 'CB',
  'Defender - Left-Back': 'LB',
  'Defender - Right-Back': 'RB',
  'Defender': 'CB',
  'Midfield - Defensive Midfield': 'CDM',
  'Midfield - Central Midfield': 'CM',
  'Midfield - Attacking Midfield': 'CAM',
  'Midfield - Left Midfield': 'LW',
  'Midfield - Right Midfield': 'RW',
  'Midfield': 'CM',
  'Attack - Left Winger': 'LW',
  'Attack - Right Winger': 'RW',
  'Attack - Centre-Forward': 'ST',
  'Attack - Second Striker': 'ST',
  'Attack': 'ST',
};

const CN_LEAGUES = new Set(['CSL', 'CL1', 'ETH']);

function extractObject(src, name) {
  const decl = src.indexOf(`const ${name}=`);
  if (decl < 0) return null;
  const start = src.indexOf('{', decl);
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return JSON.parse(src.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

const ddmmyyyy = s => {
  const t = String(s || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(t);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};
const num = s => {
  const m = /-?\d+(\.\d+)?/.exec(String(s ?? '').replace(',', '.'));
  return m ? Number(m[0]) : null;
};
// 德转身高是「1,75 m」，中国源是「180」厘米 —— 统一成厘米
const heightCm = s => {
  const v = num(s);
  if (v === null) return null;
  return v < 3 ? Math.round(v * 100) : Math.round(v);
};

// ---------- 1. 读现有 TM_DB 与队名映射 ----------
const tmDb = extractObject(readFileSync(HTML, 'utf8'), 'TM_DB');
if (!tmDb) { console.error('主 HTML 里找不到可解析的 TM_DB'); process.exit(2); }
const clubMap = JSON.parse(readFileSync(CLUB_MAP, 'utf8'));

// ---------- 2. 读德转 dump ----------
if (!existsSync(DUMP)) { console.error('缺原始数据: ' + DUMP); process.exit(2); }
const rows = gunzipSync(readFileSync(DUMP)).toString('utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));

const byClubName = new Map();
for (const o of rows) {
  const n = o.parent && o.parent.name;
  if (!n) continue;
  if (!byClubName.has(n)) byClubName.set(n, []);
  byClubName.get(n).push(o);
}

// ---------- 3. 游戏俱乐部 → 德转俱乐部 ----------
const covered = [];
const uncovered = [];
for (const [gameName, v] of Object.entries(tmDb)) {
  if (CN_LEAGUES.has(v.lg)) continue;
  const m = clubMap[gameName];
  const raw = GAME_TO_TM[gameName] || (m && m.tm) || null;
  const tmName = raw ? (CLUB_ALIAS[raw] || raw) : null;
  const roster = tmName ? byClubName.get(tmName) : null;
  if (roster) covered.push({ gameName, league: v.lg, tmName, roster, gameRoster: v.pl || [] });
  else uncovered.push({ gameName, league: v.lg, tmName: raw || '(无映射)' });
}

// ---------- 4. 生成快照 ----------
const clubs = {};
const players = [];
const unknownPos = new Map();
let unparsedHeight = 0, unparsedJoined = 0, unparsedDob = 0;

for (const c of covered) {
  const first = c.roster[0].parent;
  const clubId = 'tm:' + String(first.href || '').split('/').pop();
  clubs[clubId] = {
    id: clubId, name: c.gameName, nameEn: c.tmName,
    code: first.code || null, league: c.league, src: 'tm',
  };
  for (const o of c.roster) {
    const pos = POS_MAP[o.position];
    if (!pos) unknownPos.set(o.position, (unknownPos.get(o.position) || 0) + 1);
    const h = heightCm(o.height);
    if (o.height && h === null) unparsedHeight++;
    const joined = ddmmyyyy(o.joined);
    if (o.joined && !joined) unparsedJoined++;
    const dob = ddmmyyyy(o.date_of_birth);
    if (o.date_of_birth && !dob) unparsedDob++;
    const given = String(o.name || '').trim();
    const last = String(o.last_name || '').trim();
    const age = Number(o.age);
    const shirt = Number(o.number);
    const caps = num(o.international_caps);
    const goals = num(o.international_goals);
    players.push({
      id: 'tm:' + String(o.href || '').split('/').pop(),
      club: clubId,
      name: [given, last].filter(Boolean).join(' ') || o.code || null,
      nameEn: [given, last].filter(Boolean).join(' ') || o.code || null,
      slug: o.code || null,
      dob,
      age: Number.isFinite(age) ? age : null,
      pos: pos || null,
      posRaw: o.position || null,
      height: h,
      foot: o.foot || null,
      nat: o.citizenship || null,
      shirt: Number.isFinite(shirt) && shirt > 0 ? shirt : null,
      caps: caps === null ? null : Math.round(caps),
      goals: goals === null ? null : Math.round(goals),
      joinedAt: joined,
      src: 'tm',
    });
  }
}

// 同一俱乐部内同一 TM ID 的重复行（抓取时姓名写法不同，如 Santi Morales / Santiago Morales）。
// 保留名字最完整的一条，其余记为别名 —— 搜索仍能命中，且球员 ID 保持唯一。
const byKey = new Map();
for (const p of players) {
  const k = p.id + '|' + p.club;
  if (!byKey.has(k)) byKey.set(k, []);
  byKey.get(k).push(p);
}
let dupRows = 0;
const deduped = [];
for (const arr of byKey.values()) {
  if (arr.length === 1) { deduped.push(arr[0]); continue; }
  dupRows += arr.length - 1;
  arr.sort((a, b) => (b.name || '').length - (a.name || '').length
    || String(a.slug || '').localeCompare(String(b.slug || '')));
  const keep = arr[0];
  keep.aliases = arr.slice(1).map(x => x.name).filter(Boolean);
  deduped.push(keep);
}
players.length = 0;
players.push(...deduped);

// ---------- 5. 跨队重名裁决 ----------
// 规则：不看中英译名，只问「该队德转名单里有没有同位置（细分）+ 年龄±1 的球员」。
// 没有 → 游戏这条记录不可能真实存在（数据编造/已离队）；两队都有 → 同名不同人，保留。
const byPosAge = new Map();
for (const c of covered) {
  const key = c.gameName;
  const idx = new Map();
  const seen = new Set();
  for (const o of c.roster) {
    const pos = POS_MAP[o.position];
    const age = Number(o.age);
    if (!pos || !Number.isFinite(age)) continue;
    if (seen.has(o.href)) continue;
    seen.add(o.href);
    const k = pos + '|' + age;
    if (!idx.has(k)) idx.set(k, []);
    idx.get(k).push(o);
  }
  byPosAge.set(key, idx);
}
// 返回该队所有「同位置 + 年龄±1」的候选（三个年龄桶全部收集，不能只取第一个）
const hasTwin = (gameName, pos, age) => {
  const idx = byPosAge.get(gameName);
  if (!idx) return null;
  const out = [];
  for (let d = -1; d <= 1; d++) {
    for (const o of idx.get(pos + '|' + (age + d)) || []) {
      out.push(`${o.name} ${o.last_name}`.trim() + '/' + o.position + '/' + o.age);
    }
  }
  return out;
};

const byName = new Map();
for (const [club, v] of Object.entries(tmDb)) {
  for (const r of v.pl) {
    if (!byName.has(r[0])) byName.set(r[0], []);
    byName.get(r[0]).push({ club, lg: v.lg, pos: r[1], age: r[2] });
  }
}
const verdict = { suspicious: [], needReview: [], unresolved: [] };
for (const [nm, arr] of byName) {
  const clubsOf = [...new Set(arr.map(a => a.club))];
  if (clubsOf.length < 2) continue;
  const inScope = arr.filter(a => byPosAge.has(a.club));
  if (inScope.length < 2) { verdict.unresolved.push({ nm, arr, why: '涉及未覆盖俱乐部' }); continue; }
  const hits = inScope.map(a => ({ a, cands: hasTwin(a.club, a.pos, a.age) }));
  const withHit = hits.filter(h => h.cands && h.cands.length);
  const noHit = hits.filter(h => h.cands && !h.cands.length);
  // 某队完全不存在同位置同龄球员，说明这条记录与 dump 赛季的名单对不上。
  // dump 是 2025 赛季而游戏快照更晚，对不上可能是转会而不是编造，所以只标记待复核。
  // 两队都有候选只能说明无法区分 —— 可能是同名不同人，不能据此删人。
  if (noHit.length) {
    verdict.suspicious.push({ nm, keep: withHit.map(h => h.a.club), drop: noHit.map(h => h.a.club), hits });
  } else {
    verdict.needReview.push({ nm, hits });
  }
}

// ---------- 6. 确定性输出 ----------
const ordered = {};
for (const id of Object.keys(clubs).sort()) ordered[id] = clubs[id];
const sortedPlayers = players.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const snapshot = {
  meta: {
    dataVersion: '2.7.0-intl',
    scope: '海外联赛（德转 dump 覆盖范围内）',
    snapshotDate: '2025（dump saison_id=2025）',
    generator: 'build/data/build_snapshot_intl.mjs',
    sources: ['build/tm_players.json.gz'],
    note: 'dump 有 current_market_value/highest_market_value 字段但 22324 条全为 null；总评标定不得依赖身价。',
  },
  clubs: ordered,
  players: sortedPlayers,
};
const text = JSON.stringify(snapshot, null, 1) + '\n';
const sha = createHash('sha256').update(text).digest('hex');

// ---------- 7. PII 门禁 ----------
const pii = [];
for (const m of text.matchAll(/\b1[3-9]\d{9}\b/g)) pii.push(m[0]);
if (pii.length) { console.error('!! 产物含手机号样式内容，中止：' + [...new Set(pii)].join(',')); process.exit(1); }

// 人工复核记录（随版本控制）。自动规则「某队 dump 无同位置同龄候选 → 名单不符」已实测会误判：
// 7 组 suspicious 里 4 组其实是同名不同人（身价不同），3 组是同一条记录被复制到两队（身价完全相同）。
let manual = null;
try { manual = JSON.parse(readFileSync(MANUAL, 'utf8')); } catch { manual = null; }
const manualNames = manual && manual.names ? Object.keys(manual.names).sort() : [];

// ---------- 8. 报告 ----------
const sizes = {};
for (const p of players) sizes[p.club] = (sizes[p.club] || 0) + 1;
const arr = Object.values(sizes).sort((a, b) => a - b);
const total = Object.keys(tmDb).length - [...CN_LEAGUES].reduce((s, l) => s + Object.values(tmDb).filter(v => v.lg === l).length, 0);

console.log('# 海外联赛统一快照');
console.log(`- 覆盖俱乐部 ${covered.length} / ${total}（${(covered.length / total * 100).toFixed(1)}%），未覆盖 ${uncovered.length}`);
console.log(`- 球员 ${players.length} 人，每队 ${arr[0]}/${arr[arr.length >> 1]}/${arr[arr.length - 1]}（最少/中位/最多）`);
const smallest = Object.entries(sizes).sort((a, b) => a[1] - b[1]).slice(0, 5)
  .map(([id, n]) => `${clubs[id].name}:${n}`);
console.log(`- 人数最少的 5 支：${smallest.join('、')}`);
console.log(`- 未知位置写法 ${unknownPos.size} 种：${[...unknownPos].map(([k, v]) => `${k}×${v}`).join('、') || '无'}`);
console.log(`- 解析失败：身高 ${unparsedHeight}，joined ${unparsedJoined}，生日 ${unparsedDob}`);
console.log(`- 同队内重复 TM ID 行 ${dupRows} 条（已合并为别名）`);
console.log(`- PII 门禁：${pii.length ? '失败' : '通过'}`);
console.log(`- 产物 sha256 ${sha}`);

console.log(`\n## 未覆盖俱乐部（${uncovered.length}）按联赛`);
const byLg = {};
for (const u of uncovered) (byLg[u.league] = byLg[u.league] || []).push(u.gameName);
for (const lg of Object.keys(byLg).sort()) console.log(`- ${lg}(${byLg[lg].length})：${byLg[lg].join(' ')}`);

console.log(`\n## 跨队重名裁决`);
console.log(`- 名单不符：dump 赛季该队无同位置同龄球员（可能是转会，需复核）（${verdict.suspicious.length} 组）`);
verdict.suspicious.forEach(v => {
  console.log(`  ${v.nm}：可疑 ${v.drop.join('/')}；其余 ${v.keep.join('/') || '（无）'}`);
  v.hits.forEach(h => console.log(`      ${h.a.club}(${h.a.pos} ${h.a.age}岁) ${h.cands.length ? '候选 ' + h.cands.join(' ; ') : '无候选'}`));
});
console.log(`- 两队均存在同位置同龄候选 → 无法区分，可能是同名不同人，禁止据此删人（${verdict.needReview.length} 组）`);
verdict.needReview.forEach(v => {
  console.log(`  ${v.nm}`);
  v.hits.forEach(h => console.log(`      ${h.a.club}(${h.a.pos} ${h.a.age}岁) 候选 ${h.cands.join(' ; ')}`));
});
console.log(`- 无法裁决 ${verdict.unresolved.length} 组`);
const whyCount = {};
for (const u of verdict.unresolved) whyCount[u.why] = (whyCount[u.why] || 0) + 1;
for (const [why, n] of Object.entries(whyCount)) console.log(`    ${why}：${n} 组`);
verdict.unresolved.slice(0, 15).forEach(u =>
  console.log(`    ${u.nm}：${u.arr.map(a => `${a.club}(${a.pos} ${a.age}岁)`).join(' / ')}`));

if (manualNames.length)
  console.log(`- 人工复核记录 ${manualNames.length} 组（覆盖自动裁决）：${manualNames.join('、')}`);
else if (!manual)
  console.log('- 未找到 build/data/adjudications_manual.json，裁决全部沿用自动规则');

if (!APPLY) { console.log('\n[预览模式] 未写入。加 --apply 生效。'); process.exit(0); }

// 裁决结论落盘，供 build/validate_data.mjs 取代「年龄差」启发式
const adjEntries = [
  ...verdict.suspicious.map(v => [v.nm, {
    verdict: 'suspicious',
    keep: v.keep,
    drop: v.drop,
    occurrences: v.hits.map(h => ({ club: h.a.club, lg: h.a.lg, pos: h.a.pos, age: h.a.age, candidates: h.cands })),
  }]),
  ...verdict.needReview.map(v => [v.nm, {
    verdict: 'needReview',
    occurrences: v.hits.map(h => ({ club: h.a.club, lg: h.a.lg, pos: h.a.pos, age: h.a.age, candidates: h.cands })),
  }]),
  ...verdict.unresolved.map(u => [u.nm, {
    verdict: 'unresolved',
    why: u.why,
    occurrences: u.arr.map(a => ({ club: a.club, lg: a.lg, pos: a.pos, age: a.age, candidates: null })),
  }]),
].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

// 人工复核覆盖自动裁决（manual 已在报告前读入）
const manualHits = [];
if (manual && manual.names) {
  for (const e of adjEntries) {
    const m = manual.names[e[0]];
    if (!m) continue;
    manualHits.push(e[0]);
    e[1] = { ...e[1], autoVerdict: e[1].verdict, verdict: m.verdict, review: m };
  }
}

const adjText = JSON.stringify({
  meta: {
    generator: 'build/data/build_snapshot_intl.mjs',
    snapshotDate: snapshot.meta.snapshotDate,
    rule: '只看该队德转名单里有没有同位置（细分）+ 年龄±1 的球员；某队完全无候选说明与 dump 赛季不符，但 dump 早于游戏快照，可能是转会而非错误；两队都有候选不足以删人',
    manualReview: manual
      ? { file: 'build/data/adjudications_manual.json', reviewDate: manual.meta?.reviewDate || null, reviewed: manualHits.length, verdicts: manual.meta?.verdicts || null }
      : null,
  },
  names: Object.fromEntries(adjEntries),
}, null, 1) + '\n';

writeFileSync(OUT, text);
const again = createHash('sha256').update(readFileSync(OUT, 'utf8')).digest('hex');
console.log(`\n已写入 ${OUT}`);
console.log(`幂等校验：${again === sha ? '通过（重读 sha256 一致）' : '失败 ' + again}`);

writeFileSync(ADJ, adjText);
const adjSha = createHash('sha256').update(adjText).digest('hex');
const adjAgain = createHash('sha256').update(readFileSync(ADJ, 'utf8')).digest('hex');
console.log(`已写入 ${ADJ}（${adjEntries.length} 个姓名）`);
console.log(`裁决幂等校验：${adjAgain === adjSha ? '通过' : '失败 ' + adjAgain}`);

process.exit(again === sha && adjAgain === adjSha ? 0 : 1);

