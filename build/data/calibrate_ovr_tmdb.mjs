// 总评重标定（V2.7-4），基于现有 TM_DB 的身价。
// 统一快照没有身价（dump 字段全为 null），所以标定只能用游戏当前实际在用的 TM_DB 身价做信号。
// 用法: node build/data/calibrate_ovr_tmdb.mjs [--apply]
// 默认预览；--apply 写 build/data/ovr_tmdb.json（不直接改主 HTML）。
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const HTML = join(ROOT, 'football-career-simulator.html');
const OUT = join(HERE, 'ovr_tmdb.json');
const APPLY = process.argv.includes('--apply');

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
if (!db) { console.error('主 HTML 里找不到 TM_DB'); process.exit(2); }

const POS_TERM = {
  ST: 1.0, LW: 0.8, RW: 0.8, CAM: 0.8, CM: 0, CDM: -0.2,
  CB: 0, LB: -0.3, RB: -0.3, GK: -0.5,
};

function ageCurve(age) {
  if (age <= 19) return -5 + (age - 16) * 0.8;
  if (age <= 23) return -2.6 + (age - 19) * 0.9;
  if (age <= 29) return -2.6 + (age - 23) * 0.6;
  if (age <= 33) return 1.0 - (age - 29) * 0.4;
  if (age <= 37) return -0.6 - (age - 33) * 0.5;
  return -2.6 - (age - 37) * 0.6;
}

// 目标分布：按分位映射。第二个锚点取 89.4，保证四舍五入后 >=90 恰好是前 20 人。
const ANCHORS = [
  [0.0000, 93], [0.00363, 89.4], [0.0200, 86], [0.0700, 82],
  [0.1800, 78], [0.5000, 72], [0.8000, 66], [0.9500, 60], [1.0000, 52],
];
function ovrAt(p) {
  for (let i = 1; i < ANCHORS.length; i++) {
    const [p0, v0] = ANCHORS[i - 1], [p1, v1] = ANCHORS[i];
    if (p <= p1) return v0 + (v1 - v0) * (p - p0) / (p1 - p0 || 1);
  }
  return ANCHORS[ANCHORS.length - 1][1];
}

const rows = [];
for (const [club, info] of Object.entries(db)) {
  for (const r of info.pl || []) {
    const [name, pos, age, value] = r;
    rows.push({ club, lg: info.lg, name, pos, age, value: value || 0 });
  }
}

// 身价跨联赛可比，所以全局标准化；年龄与位置只做小幅修正
const lv = rows.map(r => Math.log10(1 + r.value));
const lm = lv.reduce((a, b) => a + b, 0) / lv.length;
const ls = Math.sqrt(lv.reduce((a, b) => a + (b - lm) ** 2, 0) / lv.length) || 1;
rows.forEach((r, i) => {
  r.sig = (lv[i] - lm) / ls + 0.35 * (ageCurve(r.age) / 3) + 0.15 * (POS_TERM[r.pos] ?? 0);
});

const order = rows.map((r, i) => i).sort((a, b) => (rows[b].sig - rows[a].sig) || (rows[a].name < rows[b].name ? -1 : 1));
order.forEach((idx, rank) => { rows[idx].ovr = Math.round(ovrAt(rank / (rows.length - 1))); });

const sorted = rows.map(r => r.ovr).sort((a, b) => a - b);
const n = sorted.length;
const ge = x => sorted.filter(v => v >= x).length;

console.log('# 总评重标定预览（信号：现有 TM_DB 身价 + 年龄 + 位置）');
console.log(`- 球员 ${n} 人`);
console.log(`- 均值 ${(sorted.reduce((a, b) => a + b, 0) / n).toFixed(2)} | 中位 ${sorted[n >> 1]} | 最小 ${sorted[0]} | 最大 ${sorted[n - 1]}`);
console.log(`- >=90: ${ge(90)}（现行 66）| >=85: ${ge(85)}（现行 574）| >=80: ${ge(80)}（现行 1331）`);

const hist = {};
for (const v of sorted) { const b = Math.floor(v / 5) * 5; hist[b] = (hist[b] || 0) + 1; }
console.log('- 直方图: ' + Object.keys(hist).map(Number).sort((a, b) => a - b).map(k => `${k}:${hist[k]}`).join('  '));

console.log('\n## 排序可信度抽查（总评最高 20 人）');
rows.slice().sort((a, b) => b.ovr - a.ovr || (a.name < b.name ? -1 : 1)).slice(0, 20)
  .forEach(r => console.log(`  ${r.name.padEnd(22)} ${r.ovr}  ${r.club}(${r.lg})  ${r.pos}  ${r.age}岁  €${(r.value / 1e6).toFixed(1)}m`));

console.log('\n## 同位置年龄分布（均值 / 人数）');
const POS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const AGES = [22, 25, 28, 32];
console.log('  位置  ' + AGES.map(a => String(a).padStart(12)).join(''));
for (const pos of POS) {
  let line = `  ${pos.padEnd(5)} `;
  for (const a of AGES) {
    const list = rows.filter(r => r.pos === pos && r.age === a);
    line += list.length
      ? `${(list.reduce((s, r) => s + r.ovr, 0) / list.length).toFixed(1)}/${list.length}`.padStart(12)
      : '-'.padStart(12);
  }
  console.log(line);
}

const bad = ge(90) > 20;
if (bad) console.error(`\n[门禁] >=90 人数 ${ge(90)} 超过上限 20`);

if (APPLY && !bad) {
  const byKey = {};
  for (const r of rows) byKey[`${r.club}|${r.name}`] = r.ovr;
  writeFileSync(OUT, JSON.stringify({
    source: 'football-career-simulator.html TM_DB 身价',
    formula: '全局分位映射（锚点见 anchors），信号 = log10(1+身价) 标准化 + 0.35*年龄曲线 + 0.15*位置',
    anchors: ANCHORS,
    count: n,
    byKey,
  }, null, 0));
  console.log(`\n已写入 ${OUT}（${n} 条，按「俱乐部|姓名」索引）`);
} else if (!APPLY) {
  console.log('\n预览模式：加 --apply 才写 build/data/ovr_tmdb.json。是否采用由作者决定——改总评会影响全游戏平衡。');
}
process.exit(bad ? 1 : 0);
