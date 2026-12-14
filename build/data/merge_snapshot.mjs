#!/usr/bin/env node
// 合并中国 + 海外快照为单一统一快照（V2.7-1）
// 用法: node build/data/merge_snapshot.mjs [--apply]
// 默认只预览报告；--apply 才写 build/data/snapshot.json
// 前置：先跑 build_snapshot.mjs 与 build_snapshot_intl.mjs
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APPLY = process.argv.includes('--apply');
const OUT = join(HERE, 'snapshot.json');
const SRC = { cn: join(HERE, 'snapshot_cn.json'), intl: join(HERE, 'snapshot_intl.json') };

const POS_GROUP = {
  GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF',
  CDM: 'MF', CM: 'MF', CAM: 'MF', LW: 'FW', RW: 'FW', ST: 'FW',
};

for (const [k, f] of Object.entries(SRC)) {
  if (!existsSync(f)) { console.error(`缺前置产物 ${f}，请先跑 ${k === 'cn' ? 'build_snapshot.mjs' : 'build_snapshot_intl.mjs'}`); process.exit(2); }
}
const cn = JSON.parse(readFileSync(SRC.cn, 'utf8'));
const intl = JSON.parse(readFileSync(SRC.intl, 'utf8'));

// ---------- 1. 统一俱乐部 ----------
const clubs = {};
for (const [id, c] of Object.entries(cn.clubs)) {
  clubs[id] = {
    id, name: c.name, nameEn: c.nameEn, script: 'zh',
    league: c.league, src: 'cfl',
    officialName: c.nameOfficial || null,
    shortName: c.short || null,
  };
}
for (const [id, c] of Object.entries(intl.clubs)) {
  clubs[id] = {
    id, name: c.name, nameEn: c.nameEn, script: 'latin',
    league: c.league, src: 'tm',
    officialName: c.nameEn,
    shortName: null,
  };
}

// ---------- 2. 统一球员 ----------
// 字段并集：dob / age / pos / posGroup / height / foot / nat / shirt / since / value
// 中国侧 pos 可能缺失（CFL 只有四档粗位置），海外侧 value 全缺（dump 无身价字段）。
const players = [];
for (const p of cn.players) {
  players.push({
    id: p.id, club: p.club, name: p.name, nameEn: p.nameEn, script: 'zh',
    pos: p.pos || null,
    posGroup: p.posGroup || (p.pos ? POS_GROUP[p.pos] : null),
    dob: p.dob || null, age: p.age ?? null,
    height: p.height ?? null, weight: p.weight ?? null, foot: null,
    nat: p.nat || null, natEn: p.natEn || null,
    shirt: p.shirt ?? null,
    since: p.registeredAt || null,
    value: Number.isFinite(p.value) ? p.value : null,
    caps: null, goals: null,
    aliases: [],
    src: 'cfl',
  });
}
for (const p of intl.players) {
  players.push({
    id: p.id, club: p.club, name: p.name, nameEn: p.nameEn, script: 'latin',
    pos: p.pos || null,
    posGroup: p.pos ? POS_GROUP[p.pos] : null,
    dob: p.dob || null, age: p.age ?? null,
    height: p.height ?? null, weight: null, foot: p.foot || null,
    nat: p.nat || null, natEn: p.nat || null,
    shirt: p.shirt ?? null,
    since: p.joinedAt || null,
    value: null,
    caps: p.caps ?? null, goals: p.goals ?? null,
    aliases: p.aliases || [],
    src: 'tm',
  });
}

// ---------- 3. 不变量 ----------
const problems = [];
const idCount = new Map();
for (const p of players) idCount.set(p.id, (idCount.get(p.id) || 0) + 1);
for (const [id, n] of idCount) if (n > 1) problems.push(`球员 ID 重复 ${n} 次：${id}`);

const rosterSize = {};
for (const p of players) {
  if (!clubs[p.club]) problems.push(`球员 ${p.id} 的俱乐部不存在：${p.club}`);
  rosterSize[p.club] = (rosterSize[p.club] || 0) + 1;
}
for (const [cid, n] of Object.entries(rosterSize)) {
  if (n < 11) problems.push(`俱乐部 ${clubs[cid] ? clubs[cid].name : cid} 只有 ${n} 人（<11）`);
}
for (const cid of Object.keys(clubs)) {
  if (!rosterSize[cid]) problems.push(`俱乐部 ${clubs[cid].name} 没有任何球员`);
}

// ---------- 4. 确定性输出 ----------
const orderedClubs = {};
for (const id of Object.keys(clubs).sort()) orderedClubs[id] = clubs[id];
const sortedPlayers = players.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

const snapshot = {
  meta: {
    dataVersion: '2.7.0',
    snapshotDate: cn.meta.snapshotDate,
    intlSnapshotDate: intl.meta.snapshotDate,
    generator: 'build/data/merge_snapshot.mjs',
    sources: [...cn.meta.sources, ...intl.meta.sources],
    note: 'value 仅中国侧已关联现有 TM_DB 的球员有值；德转 dump 的身价字段全为 null，总评标定不得依赖身价。',
  },
  clubs: orderedClubs,
  players: sortedPlayers,
};
const text = JSON.stringify(snapshot, null, 1) + '\n';
const sha = createHash('sha256').update(text).digest('hex');

// ---------- 5. PII 门禁 ----------
const pii = [...text.matchAll(/\b1[3-9]\d{9}\b/g)].map(m => m[0]);
if (pii.length) { console.error('!! 产物含手机号样式内容，中止：' + [...new Set(pii)].join(',')); process.exit(1); }

// ---------- 6. 报告 ----------
const count = (arr, f) => arr.filter(f).length;
const pct = (n, d) => (d ? (n / d * 100).toFixed(1) + '%' : '-');
const sizes = Object.values(rosterSize).sort((a, b) => a - b);
const byLeague = {};
for (const c of Object.values(orderedClubs)) (byLeague[c.league] = byLeague[c.league] || []).push(c.id);

console.log('# 统一快照');
console.log(`- 俱乐部 ${Object.keys(orderedClubs).length}（中国 ${Object.keys(cn.clubs).length} + 海外 ${Object.keys(intl.clubs).length}）`);
console.log(`- 球员 ${sortedPlayers.length}（中国 ${cn.players.length} + 海外 ${intl.players.length}）`);
console.log(`- 每队人数 ${sizes[0]}/${sizes[sizes.length >> 1]}/${sizes[sizes.length - 1]}（最少/中位/最多）`);
console.log(`- 覆盖联赛 ${Object.keys(byLeague).length} 个：${Object.keys(byLeague).sort().map(l => `${l}(${byLeague[l].length})`).join(' ')}`);

console.log('\n## 字段完整度');
const f = (label, n) => console.log(`- ${label}：${n} / ${sortedPlayers.length}（${pct(n, sortedPlayers.length)}）`);
f('有细分位置 pos', count(sortedPlayers, p => p.pos));
f('有位置大类 posGroup', count(sortedPlayers, p => p.posGroup));
f('有生日', count(sortedPlayers, p => p.dob));
f('有身高', count(sortedPlayers, p => p.height !== null));
f('有惯用脚', count(sortedPlayers, p => p.foot));
f('有国籍', count(sortedPlayers, p => p.nat));
f('有身价', count(sortedPlayers, p => p.value !== null));
f('有国家队出场', count(sortedPlayers, p => p.caps !== null));
f('有入队/注册日期', count(sortedPlayers, p => p.since));

const nat = {};
for (const p of sortedPlayers) if (p.nat) nat[p.nat] = (nat[p.nat] || 0) + 1;
const topNat = Object.entries(nat).sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log(`\n## 国籍前 12（共 ${Object.keys(nat).length} 种）`);
console.log(topNat.map(([k, v]) => `${k}:${v}`).join(' '));

const pos = {};
for (const p of sortedPlayers) if (p.pos) pos[p.pos] = (pos[p.pos] || 0) + 1;
console.log('\n## 细分位置分布');
console.log(Object.entries(pos).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}:${v}`).join(' '));

const ages = sortedPlayers.filter(p => p.age !== null).map(p => p.age).sort((a, b) => a - b);
console.log(`\n## 年龄分布（${ages.length} 人有年龄）`);
console.log(`- 最小 ${ages[0]} / 中位 ${ages[ages.length >> 1]} / 最大 ${ages[ages.length - 1]}`);
const bucket = { '≤21': 0, '22-25': 0, '26-29': 0, '30-33': 0, '≥34': 0 };
for (const a of ages) {
  if (a <= 21) bucket['≤21']++;
  else if (a <= 25) bucket['22-25']++;
  else if (a <= 29) bucket['26-29']++;
  else if (a <= 33) bucket['30-33']++;
  else bucket['≥34']++;
}
console.log(Object.entries(bucket).map(([k, v]) => `${k}:${v}`).join(' '));

console.log(`\n## 不变量`);
if (problems.length) { problems.forEach(p => console.log('  [FAIL] ' + p)); }
else console.log('  全部通过：球员 ID 唯一、俱乐部引用有效、每队 ≥11 人、无空俱乐部');
console.log(`- PII 门禁：${pii.length ? '失败' : '通过'}`);
console.log(`- 产物 sha256 ${sha}`);

if (!APPLY) { console.log('\n[预览模式] 未写入。加 --apply 生效。'); process.exit(0); }

writeFileSync(OUT, text);
const again = createHash('sha256').update(readFileSync(OUT, 'utf8')).digest('hex');
console.log(`\n已写入 ${OUT}`);
console.log(`幂等校验：${again === sha ? '通过（重读 sha256 一致）' : '失败 ' + again}`);
process.exit(again === sha && !problems.length ? 0 : 1);
