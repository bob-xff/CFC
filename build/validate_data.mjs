#!/usr/bin/env node
// CFC足球生涯 数据校验（无依赖，Node >= 18）
// 用法: node 06-数据校验.mjs <index.html 或 game.js 路径> [--json]
// 可直接校验单文件源码 index.html；不传路径时依次尝试当前目录及常见
// Capacitor 源码位置（index.html、www/、assets/public/、public/）。
// 退出码: 0 = 无错误; 1 = 有错误（可直接挂到打包前流程里拦截）; 2 = 读不到数据。
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const here = dirname(fileURLToPath(import.meta.url));
const candidates = ['index.html', 'www/index.html', 'assets/public/index.html', 'public/index.html']
  .flatMap(p => [join(process.cwd(), p), join(here, p), join(here, '..', p)]);
const input = args.find(a => !a.startsWith('--')) || candidates.find(p => existsSync(p)) || candidates[0];

let src;
try { src = readFileSync(input, 'utf8'); }
catch (e) { console.error(`读不到 ${input}: ${e.message}`); process.exit(2); }

// 从源码里按括号配平提取 const NAME = {...}; 的 JSON 对象（不执行游戏代码）
function extractObject(name) {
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

const db = extractObject('TM_DB');     // { 球队: { lg, pl: [[姓名,位置,年龄,身价€,国籍码],...] } }
const pool = extractObject('TM_POOL'); // { 联赛: [[姓名,位置,年龄,身价€,国籍码],...] }
if (!db) { console.error('源码里找不到可解析的 TM_DB'); process.exit(2); }

const POS = new Set(['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST']);
const VERDICT_LABEL = {
  duplicate: '重复记录', stale: '过期记录', homonym: '同名不同人',
  unverified: '未核实', suspicious: '名单不符（自动）', needReview: '两队均有候选',
  unresolved: '待裁决', none: '无裁决记录',
};
const errors = [], warnings = [];
const byName = new Map(); // 姓名 -> [{team, lg, pos, age, value}]
let playerCount = 0, forCount = 0;

for (const [team, info] of Object.entries(db)) {
  const squad = info?.pl;
  if (!Array.isArray(squad)) { errors.push(`${team}: 缺少 pl 数组`); continue; }
  if (squad.length < 18 || squad.length > 23)
    warnings.push(`${team}: 阵容 ${squad.length} 人（目标 18~23）`);
  const gk = squad.filter(p => p?.[1] === 'GK').length;
  if (gk < 2) errors.push(`${team}: 门将只有 ${gk} 人`);
  const seenHere = new Set();
  for (const p of squad) {
    playerCount++;
    if (!Array.isArray(p) || p.length < 5) { errors.push(`${team}: 条目格式错误 ${JSON.stringify(p)}`); continue; }
    const [name, pos, age, value, nat] = p;
    if (!name || typeof name !== 'string') errors.push(`${team}: 球员姓名缺失`);
    if (!POS.has(pos)) errors.push(`${team} ${name}: 位置不合法「${pos}」`);
    if (!Number.isFinite(age) || age < 14 || age > 50) errors.push(`${team} ${name}: 年龄异常 ${age}`);
    if (!Number.isFinite(value) || value < 0) errors.push(`${team} ${name}: 身价异常 ${value}`);
    if (nat === 'FOR') forCount++;
    if (seenHere.has(name)) errors.push(`${team}: 同队内重名「${name}」`);
    seenHere.add(name);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push({ team, lg: info.lg, pos, age, value });
  }
}

// 跨队重名：优先用 build/data/adjudications.json 的证据裁决，而不是年龄差启发式。
// 硬证据（某队名单里根本没有同位置同龄球员）才算错误；两队都有候选只能说明无法区分，不能据此删人。
let adjudications = null;
try {
  adjudications = JSON.parse(readFileSync(join(here, 'data', 'adjudications.json'), 'utf8'));
} catch { adjudications = null; }

const crossTeam = [...byName.entries()].filter(([, v]) => new Set(v.map(x => x.team)).size > 1);
const resolved = [];
const verdictCounts = {};
const fmt = x => `${x.team}(${x.lg} ${x.pos} ${x.age}岁)`;
for (const [name, v] of crossTeam) {
  const detail = v.map(fmt).join(' / ');
  // 静态指纹：同姓名 + 同位置 + 同年龄 + 同身价出现在多个俱乐部。
  // 不依赖德转 dump —— dump 未覆盖的联赛（UAE/QAT/BRA2/ESP2）自动裁决完全失效，指纹仍能命中。
  const fp = new Map();
  for (const x of v) {
    const k = `${x.pos}|${x.age}|${x.value}`;
    if (!fp.has(k)) fp.set(k, []);
    fp.get(k).push(x.team);
  }
  const dupTeams = [...fp.values()].filter(t => t.length > 1).flat();

  const adj = adjudications?.names?.[name];
  const verdict = adj ? adj.verdict : null;
  verdictCounts[verdict || 'none'] = (verdictCounts[verdict || 'none'] || 0) + 1;
  const reviewed = adj && adj.review ? '（人工复核）' : '';

  // 报错必须指明「应删哪一条、保留哪一条」：同名不同人的组里，把两条并列列出会诱发连带误删。
  if (verdict === 'duplicate') {
    const cur = adj.review.current;
    const keep = v.filter(x => x.team === cur);
    const drop = v.filter(x => x.team !== cur);
    errors.push(keep.length && drop.length
      ? `重复记录${reviewed}（同位置+同年龄+同身价出现在多队）: ${name} — 应删 ${drop.map(fmt).join(' / ')}；保留 ${keep.map(fmt).join(' / ')}`
      : `重复记录${reviewed}（同位置+同年龄+同身价出现在多队）: ${name} — ${detail}；真实归属 ${cur || '未指定'}（与游戏队名对不上，需人工核对）`);
  } else if (verdict === 'stale') {
    const stale = adj.review.staleClubs || [];
    const drop = v.filter(x => stale.includes(x.team));
    const keep = v.filter(x => !stale.includes(x.team));
    errors.push(drop.length
      ? `过期记录${reviewed}: ${name} — 应删 ${drop.map(fmt).join(' / ')}${keep.length ? `；保留同名真实球员 ${keep.map(fmt).join(' / ')}` : ''}`
      : `过期记录${reviewed}（未指定球队）: ${name} — ${detail}`);
  } else if (verdict === 'homonym')
    resolved.push(`同名不同人${reviewed}（身价/位置/年龄不同，均为真实球员，保留）: ${name} — ${detail}`);
  else if (verdict === 'unverified')
    warnings.push(`未核实${reviewed}（${dupTeams.length ? '指纹相同，疑似重复记录' : '无证据'}）: ${name} — ${detail}`);
  else if (verdict === 'needReview')
    resolved.push(`两队均有同位置同龄候选 → 无法区分，禁止删人: ${name} — ${detail}`);
  else if (verdict === 'suspicious')
    warnings.push(`名单不符（自动规则，已实测会误判，需人工复核）: ${name} — ${detail}`);
  else if (verdict === 'unresolved')
    warnings.push(`待裁决（${adj.why}）: ${name} — ${detail}`);
  else
    warnings.push(`无裁决记录${dupTeams.length ? '（指纹相同，疑似重复记录）' : ''}: ${name} — ${detail}`);
}
if (!adjudications)
  warnings.push('缺少 build/data/adjudications.json，跨队重名只能靠静态指纹；先跑 node build/data/build_snapshot_intl.mjs --apply');


// TM_POOL 与俱乐部库重叠：该池同时被用作生成姓名池/补阵容/自由市场，
// 重叠意味着运行时会再造出一个已有俱乐部球员的同名人。
let poolStats = null;
if (pool) {
  const entries = Object.entries(pool).flatMap(([lg, arr]) => arr.map(p => ({ lg, p })));
  const overlap = entries.filter(({ p }) => byName.has(p[0]));
  const overlapNames = new Set(overlap.map(({ p }) => p[0]));
  // 复刻 cmGenFreeAgents 的选人逻辑：全池按身价降序、年龄>=23、取前 10
  const seen = new Set(), freeAgents = [];
  for (const { lg, p } of [...entries].sort((a, b) => b.p[3] - a.p[3])) {
    if (freeAgents.length >= 10) break;
    if (seen.has(p[0].toLowerCase()) || p[2] < 23) continue;
    seen.add(p[0].toLowerCase());
    freeAgents.push({ name: p[0], poolLg: lg, clubs: (byName.get(p[0]) || []).map(x => x.team) });
  }
  for (const fa of freeAgents)
    if (fa.clubs.length) errors.push(`自由市场混入有俱乐部球员: ${fa.name}（现属 ${fa.clubs.join('、')}）`);
  poolStats = {
    poolEntries: entries.length,
    poolUniqueNames: new Set(entries.map(({ p }) => p[0])).size,
    overlapEntries: overlap.length,
    overlapUniqueNames: overlapNames.size,
    freeAgentSimulation: freeAgents,
  };
  if (overlapNames.size)
    warnings.push(`TM_POOL 有 ${overlapNames.size} 个姓名与俱乐部库重叠，生成/补人/自由市场都可能造出同名人`);
}

const report = {
  input,
  teams: Object.keys(db).length,
  players: playerCount,
  foreignCodeShare: playerCount ? +(forCount / playerCount).toFixed(3) : 0,
  crossTeamNames: crossTeam.length,
  verdictCounts,
  pool: poolStats,
  errors, warnings, resolved,
};

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`# CFC 数据校验报告\n`);
  console.log(`- 球队 ${report.teams} 支，球员 ${report.players} 名，国籍码为 FOR 的占 ${(report.foreignCodeShare * 100).toFixed(1)}%`);
  const vc = Object.entries(verdictCounts).sort()
    .map(([k, n]) => `${VERDICT_LABEL[k] || k} ${n}`).join('，');
  console.log(`- 跨队重名 ${report.crossTeamNames} 个姓名：${vc}`);
  if (poolStats)
    console.log(`- TM_POOL ${poolStats.poolEntries} 条 / ${poolStats.poolUniqueNames} 个姓名，其中 ${poolStats.overlapUniqueNames} 个与俱乐部库重叠`);
  console.log(`\n## 错误（${errors.length}，打包前应拦截）\n`);
  errors.forEach(e => console.log(`- ${e}`));
  console.log(`\n## 警告（${warnings.length}）\n`);
  warnings.forEach(w => console.log(`- ${w}`));
  if (resolved.length) {
    console.log(`\n## 已裁决，不计入错误（${resolved.length}）\n`);
    resolved.forEach(r => console.log(`- ${r}`));
  }
}
process.exit(errors.length ? 1 : 0);

