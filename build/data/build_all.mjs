#!/usr/bin/env node
// 数据管线唯一入口（V2.7-0）：一条命令从原始响应重生成统一快照
// 用法: node build/data/build_all.mjs
// 原始响应（build/cfl_league_*.json、build/tm_players.json.gz）不在版本控制内，
// 缺失时本脚本会明确列出缺哪些文件，不会静默产出空快照。
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');

const RAW = [
  'build/cfl_league_CSL.json',
  'build/cfl_league_CL1.json',
  'build/cfl_league_CL2.json',
  'build/tm_players.json.gz',
  'build/_tm_club_map.json',
];
const STEPS = ['build_snapshot.mjs', 'build_snapshot_intl.mjs', 'merge_snapshot.mjs'];
const PRODUCTS = ['snapshot_cn.json', 'snapshot_intl.json', 'snapshot.json', 'adjudications.json'];

const missing = RAW.filter(f => !existsSync(join(ROOT, f)));
if (missing.length) {
  console.error('缺原始数据，无法重生成：');
  missing.forEach(f => console.error('  - ' + f));
  console.error('这些文件被 .gitignore 排除，需先重新抓取并放回原位。');
  process.exit(2);
}

const sha = f => createHash('sha256').update(readFileSync(join(HERE, f))).digest('hex');

function runChain() {
  for (const s of STEPS) {
    const r = spawnSync(process.execPath, [join(HERE, s), '--apply'], { encoding: 'utf8' });
    if (r.status !== 0) {
      console.error(`!! ${s} 失败（退出码 ${r.status}）`);
      console.error(r.stdout.split('\n').slice(-15).join('\n'));
      console.error(r.stderr);
      process.exit(1);
    }
  }
  return PRODUCTS.map(sha);
}

console.log('# 数据管线重生成');
const first = runChain();
const second = runChain();

let ok = true;
console.log('\n产物 sha256（连跑两次）');
PRODUCTS.forEach((f, i) => {
  const same = first[i] === second[i];
  if (!same) ok = false;
  console.log(`  ${same ? '一致' : '不一致'}  ${f}  ${first[i]}`);
});

if (!ok) { console.error('\n!! 产物不可复现'); process.exit(1); }
console.log('\n管线可复现：两次运行产物逐字节相同');
