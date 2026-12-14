#!/usr/bin/env node
// TM_POOL 清洗（V2.7-3 数据侧）
// 用法: node build/data/build_pools.mjs [--apply]
// 默认只预览；--apply 才写 build/data/pools.json（不直接改主 HTML）
// 规则：三个池都不得与俱乐部库重叠 —— 剔除姓名已出现在 TM_DB 的条目，并按 姓名+位置+年龄 去重。
// 完整的三池拆分（按稳定 ID 去重）需要主 HTML 先采用统一快照的 ID 体系，暂不在此做。
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const APPLY = process.argv.includes('--apply');
const HTML = join(ROOT, 'football-career-simulator.html');
const OUT = join(HERE, 'pools.json');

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

const src = readFileSync(HTML, 'utf8');
const db = extractObject(src, 'TM_DB');
const pool = extractObject(src, 'TM_POOL');
if (!db || !pool) { console.error('主 HTML 里找不到 TM_DB 或 TM_POOL'); process.exit(2); }

// 现役姓名全集（含所有俱乐部）
const active = new Map();
for (const [club, v] of Object.entries(db)) {
  for (const r of v.pl || []) {
    if (!active.has(r[0])) active.set(r[0], []);
    active.get(r[0]).push(club);
  }
}

const MIN_SIZE = 40;
const report = [];
const cleaned = {};
let removedOverlap = 0, removedDup = 0, kept = 0;

for (const lg of Object.keys(pool)) {
  const rows = pool[lg] || [];
  const seen = new Set();
  const out = [];
  let ov = 0, dup = 0;
  for (const r of rows) {
    const [nm, pos, age] = r;
    if (active.has(nm)) { ov++; removedOverlap++; continue; }
    const k = `${nm}|${pos}|${age}`;
    if (seen.has(k)) { dup++; removedDup++; continue; }
    seen.add(k);
    out.push(r);
    kept++;
  }
  cleaned[lg] = out;
  report.push({ lg, before: rows.length, after: out.length, ov, dup, thin: out.length < MIN_SIZE });
}
report.sort((a, b) => a.lg.localeCompare(b.lg));

// 运行时 cmPoolEntries() 的口径：全部联赛并集，剔除现役姓名，再按姓名全局去重。
// 清洗后必须与清洗前逐条相同，否则写盘会悄悄改变生成姓名与自由市场。
function runtimeUnion(poolObj) {
  const act = new Set(active.keys());
  const seen = new Set();
  const out = [];
  for (const k of Object.keys(poolObj)) {
    for (const e of poolObj[k] || []) {
      if (!e || !e[0]) continue;
      if (act.has(e[0]) || seen.has(e[0])) continue;
      seen.add(e[0]);
      out.push(e);
    }
  }
  return out;
}
const beforeRuntime = runtimeUnion(pool);
const afterRuntime = runtimeUnion(cleaned);
const runtimeSame = JSON.stringify(beforeRuntime) === JSON.stringify(afterRuntime);


const text = JSON.stringify({
  meta: {
    dataVersion: '2.7.0',
    generator: 'build/data/build_pools.mjs',
    rule: '剔除姓名已在 TM_DB 出现的条目；按 姓名+位置+年龄 去重',
    minSize: MIN_SIZE,
  },
  pools: cleaned,
}, null, 1) + '\n';
const sha = createHash('sha256').update(text).digest('hex');

console.log('# TM_POOL 清洗');
console.log(`- 原始 ${Object.values(pool).reduce((s, a) => s + a.length, 0)} 条，保留 ${kept} 条`);
console.log(`- 剔除与俱乐部库重叠 ${removedOverlap} 条，池内重复 ${removedDup} 条`);
console.log(`- 产物 sha256 ${sha}\n`);
console.log('联赛      清洗前  清洗后  重叠  重复  偏薄');
for (const r of report) {
  console.log(`${r.lg.padEnd(9)} ${String(r.before).padStart(6)}  ${String(r.after).padStart(6)}  ${String(r.ov).padStart(4)}  ${String(r.dup).padStart(4)}  ${r.thin ? '是' : ''}`);
}

const thin = report.filter(r => r.thin);
if (thin.length) {
  console.log(`\n!! ${thin.length} 个联赛池清洗后不足 ${MIN_SIZE} 条：${thin.map(r => `${r.lg}(${r.after})`).join('、')}`);
  console.log('   生成姓名与补阵容会明显重复，需要补一份不含现役球员的姓名池。');
}

console.log(`\n运行时等价性（cmPoolEntries 并集）：清洗前 ${beforeRuntime.length} 条 -> 清洗后 ${afterRuntime.length} 条，逐条相同：${runtimeSame ? '是' : '否'}`);
if (!runtimeSame) {
  console.error('[门禁] 清洗会改变运行时行为，拒绝写盘。');
  process.exit(1);
}

const WRITE_HTML = process.argv.includes('--write-html');
if (!APPLY && !WRITE_HTML) { console.log('\n[预览模式] 未写入。加 --apply 写 pools.json，加 --write-html 同步主 HTML。'); process.exit(0); }

if (APPLY) {
  writeFileSync(OUT, text);
  const again = createHash('sha256').update(readFileSync(OUT, 'utf8')).digest('hex');
  console.log(`\n已写入 ${OUT}`);
  console.log(`幂等校验：${again === sha ? '通过（重读 sha256 一致）' : '失败 ' + again}`);
  if (again !== sha) process.exit(1);
}

if (WRITE_HTML) {
  const decl = src.indexOf('const TM_POOL=');
  const start = src.indexOf('{', decl);
  let depth = 0, inStr = false, esc = false, end = -1;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) { end = i; break; }
  }
  if (end < 0) { console.error('[门禁] 定位 TM_POOL 结束括号失败'); process.exit(2); }

  const backup = join(HERE, 'tm_pool_before.json');
  writeFileSync(backup, src.slice(start, end + 1));
  console.log(`\n原 TM_POOL 已备份到 ${backup}`);

  const next = src.slice(0, decl) + 'const TM_POOL=' + JSON.stringify(cleaned) + src.slice(end + 1);
  writeFileSync(HTML, next);

  const verify = extractObject(readFileSync(HTML, 'utf8'), 'TM_POOL');
  const dbAfter = extractObject(readFileSync(HTML, 'utf8'), 'TM_DB');
  const poolOk = JSON.stringify(verify) === JSON.stringify(cleaned);
  const dbOk = JSON.stringify(dbAfter) === JSON.stringify(db);
  console.log(`回读校验：TM_POOL ${poolOk ? '一致' : '不一致'}，TM_DB ${dbOk ? '未变动' : '被改动'}`);
  if (!poolOk || !dbOk) { console.error('[门禁] 回读校验失败'); process.exit(1); }
}
process.exit(0);

