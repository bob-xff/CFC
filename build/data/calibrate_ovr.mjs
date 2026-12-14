// 总评重标定（V2.7-4）。只读 build/data/snapshot.json，默认预览；--apply 写 build/data/ovr.json。
// 设计约束：德转 dump 无身价、覆盖仅 11.5%，故公式完全不含身价。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SNAP = path.join(ROOT, 'build', 'data', 'snapshot.json');
const APPLY = process.argv.includes('--apply');

// 联赛强度：均值与离散度都是显式先验，可直接改表重跑。
const LEAGUE = {
  EPL: [78, 5.0], LALIGA: [77, 5.0], SERIE_A: [77, 5.0], BUNDESLIGA: [76, 5.0], LIGUE_1: [76, 5.0],
  LIGA_PT: [74, 4.5], EREDIVISIE: [73, 4.5], BRA: [73, 4.5], ARG: [71, 4.5], SAU: [71, 4.5],
  LIGA_MX: [70, 4.5], MLS: [70, 4.5], J1: [69, 4.5], K1: [68, 4.5],
  CSL: [66, 4.0], CL1: [62, 4.0], ETH: [58, 3.5],
  ENG2: [66, 4.0], ESP2: [66, 4.0], ITA2: [66, 4.0], GER2: [65, 4.0], FRA2: [65, 4.0],
  BRA2: [63, 4.0], J2: [60, 3.5], CONT: [66, 4.0],
};

const POS_TERM = {
  ST: 1.0, LW: 0.8, RW: 0.8, CAM: 0.8, CM: 0, CDM: -0.2,
  CB: 0, LB: -0.3, RB: -0.3, GK: -0.5,
};

function ageCurve(age) {
  if (age <= 19) return -7 + (age - 16) * 1.0;
  if (age <= 22) return -4 + (age - 19) * 1.2;
  if (age <= 27) return -0.4 + (age - 22) * 0.7;
  if (age <= 30) return 3.1 - (age - 27) * 0.4;
  if (age <= 34) return 1.9 - (age - 30) * 1.0;
  return -2.1 - (age - 34) * 1.2;
}

const capsTerm = c => Math.min(8, Math.log2(1 + c) * 1.1);
const goalsTerm = g => Math.min(4, Math.log2(1 + g) * 0.8);

const snap = JSON.parse(fs.readFileSync(SNAP, 'utf8'));
const clubLeague = {};
for (const [id, c] of Object.entries(snap.clubs)) clubLeague[id] = c.league;

const unknownLeagues = new Set();
const rows = snap.players.map(p => {
  const lg = clubLeague[p.club] || '?';
  if (!LEAGUE[lg]) unknownLeagues.add(lg);
  return { p, lg, caps: p.caps, goals: p.goals };
});

if (unknownLeagues.size) {
  console.error('未知联赛，需补进 LEAGUE 表: ' + [...unknownLeagues].join(', '));
  process.exit(2);
}

// 缺 caps/goals 的球员（中国人全缺）取本联赛中位数，避免系统性低估。
const byLeague = new Map();
for (const r of rows) {
  if (!byLeague.has(r.lg)) byLeague.set(r.lg, []);
  byLeague.get(r.lg).push(r);
}
for (const list of byLeague.values()) {
  const median = key => {
    const v = list.map(r => r[key]).filter(x => x !== null && x !== undefined).sort((a, b) => a - b);
    return v.length ? v[v.length >> 1] : 0;
  };
  const mc = median('caps'), mg = median('goals');
  for (const r of list) {
    if (r.caps === null || r.caps === undefined) r.caps = mc;
    if (r.goals === null || r.goals === undefined) r.goals = mg;
    r.sig = ageCurve(r.p.age) + capsTerm(r.caps) + goalsTerm(r.goals) + (POS_TERM[r.p.pos] ?? 0);
  }
  const n = list.length;
  const mean = list.reduce((a, r) => a + r.sig, 0) / n;
  const sd = Math.sqrt(list.reduce((a, r) => a + (r.sig - mean) ** 2, 0) / n) || 1;
  for (const r of list) r.z = (r.sig - mean) / sd;
}

for (const r of rows) {
  const [m, s] = LEAGUE[r.lg];
  r.ovr = Math.max(45, Math.min(94, Math.round(m + r.z * s)));
}

const n = rows.length;
const sorted = rows.map(r => r.ovr).sort((a, b) => a - b);
const mean = sorted.reduce((a, b) => a + b, 0) / n;
const ge = x => sorted.filter(v => v >= x).length;

console.log('# 总评重标定预览');
console.log(`- 输入 ${snap.meta.dataVersion} / 快照 ${snap.meta.snapshotDate}，球员 ${n} 人`);
console.log(`- 均值 ${mean.toFixed(2)} | 中位 ${sorted[n >> 1]} | 最小 ${sorted[0]} | 最大 ${sorted[n - 1]}`);
console.log(`- >=90: ${ge(90)}（现行 66）| >=85: ${ge(85)}（现行 574）| >=80: ${ge(80)}（现行 1331）| <=60: ${sorted.filter(v => v <= 60).length}（现行 656）`);

const hist = {};
for (const v of sorted) { const b = Math.floor(v / 5) * 5; hist[b] = (hist[b] || 0) + 1; }
console.log('- 直方图: ' + Object.keys(hist).map(Number).sort((a, b) => a - b).map(k => `${k}:${hist[k]}`).join('  '));

console.log('\n## 联赛均值');
for (const lg of Object.keys(LEAGUE)) {
  const list = byLeague.get(lg);
  if (!list) continue;
  const avg = list.reduce((a, r) => a + r.ovr, 0) / list.length;
  const top = list.filter(r => r.ovr >= 90).length;
  console.log(`  ${lg.padEnd(11)} n=${String(list.length).padStart(4)}  均值 ${avg.toFixed(1)}  最高 ${Math.max(...list.map(r => r.ovr))}  >=90 ${top}`);
}

console.log('\n## 同位置年龄分布（均值 / 人数）');
const POS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const AGES = [22, 25, 28, 32];
console.log('  位置  ' + AGES.map(a => String(a).padStart(12)).join(''));
for (const pos of POS) {
  let line = `  ${pos.padEnd(5)} `;
  for (const a of AGES) {
    const list = rows.filter(r => r.p.pos === pos && r.p.age === a);
    line += list.length
      ? `${(list.reduce((s, r) => s + r.ovr, 0) / list.length).toFixed(1)}/${list.length}`.padStart(12)
      : '-'.padStart(12);
  }
  console.log(line);
}

const bad = ge(90) > 20;
if (bad) console.error(`\n[门禁] >=90 人数 ${ge(90)} 超过上限 20，需调整 LEAGUE 表或离散度`);

console.log('\n## 排序可信度抽查（总评最高 12 人）');
rows.slice().sort((a, b) => b.ovr - a.ovr).slice(0, 12)
  .forEach(r => console.log(`  ${r.p.name.padEnd(24)} ${r.ovr}  ${r.lg.padEnd(11)} ${r.p.age}岁  caps ${r.caps}`));

if (APPLY) {
  console.error('\n[拒绝写入] 快照只有 年龄/位置/caps/goals，没有身价也没有评分。'
    + '实测这些信号排不出可信榜单（恩博洛、塔马里会压过姆巴佩、凯恩），'
    + '写出 ovr.json 会把荒谬排序固化进游戏。请先接入真实质量信号（身价或评分）再启用 --apply。');
  process.exit(1);
}
console.log('\n预览模式：仅用于诊断排序可信度，不写盘。');
process.exit(bad ? 1 : 0);

