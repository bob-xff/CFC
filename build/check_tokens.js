#!/usr/bin/env node
// 设计 token 防回潮门禁（V2.8-1）：统计 <style> 段里的字面量取值，超基线即 FAIL。
// 只做度量与拦截，不改 HTML。基线取自 V2.7 发版态，只能降不能升。
// 用法: node build/check_tokens.js [html]
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] || join(ROOT, 'football-career-simulator.html');
const html = readFileSync(file, 'utf8');
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n');

// 颜色只统计「消费方」字面量：token 定义行（--name: value）里的值本身就是 token 源，计进去会虚高
const cssNoDefs = css.replace(/--[a-z0-9-]+\s*:\s*[^;}]+/gi, '');
const BASE = { colors: 204, sizes: 9, radii: 6, tinySizes: 0, undefVars: 0 };
const PX_PER_REM = 15; // body 基准；移动端媒体查询降到 13.5px，故下限按更小的 13.5 估

const tally = (re, norm, src = css) => {
  const m = new Map();
  for (const x of src.matchAll(re)) {
    const k = norm(x[1].trim());
    m.set(k, (m.get(k) || 0) + 1);
  }
  return [...m].sort((a, b) => b[1] - a[1]);
};
const hexNorm = s => s.toLowerCase().replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/, '#$1$1$2$2$3$3');

const colors = tally(/(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))/g, hexNorm, cssNoDefs);
const sizes = tally(/font-size:\s*([^;!}]+)/g, s => s.replace(/\s+/g, ''));
const radii = tally(/border-radius:\s*([^;!}]+)/g, s => s.replace(/\s+/g, ''));

// 低于 12px 的字号声明：rem 按 13.5px 估（移动端下界），px 直接比
const toPx = v => {
  const n = parseFloat(v);
  if (!Number.isFinite(n)) return null;
  if (v.endsWith('rem')) return n * 13.5;
  if (v.endsWith('px')) return n;
  return null;
};
const tiny = sizes.filter(([k]) => { const p = toPx(k); return p !== null && p < 12; });

// var() 引用的 token 必须有定义：防拼错、防 token 定义被误删。
// 定义来源含 JS 运行时注入的内联变量（如 style="--nb:accent"），故扫全文而非仅 <style>
const defined = new Set([...html.matchAll(/(?:^|[^\w-])(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
const undefVars = [...css.matchAll(/var\(\s*(--[a-z0-9-]+)/g)].filter(m => !defined.has(m[1])).length;

const rows = [
  ['消费方字面量颜色种类', colors.length, BASE.colors],
  ['字号档位', sizes.length, BASE.sizes],
  ['圆角档位', radii.length, BASE.radii],
  ['低于 12px 的字号声明数', tiny.reduce((s, [, n]) => s + n, 0), BASE.tinySizes],
  ['未定义的 var() 引用', undefVars, BASE.undefVars],
];

let fail = 0;
console.log('# 设计 token 门禁');
for (const [name, now, base] of rows) {
  const over = now > base;
  if (over) fail++;
  console.log(`  ${over ? 'FAIL' : 'ok  '}  ${name}: ${now}（基线 ${base}）`);
}
console.log('\n低于 12px 的字号:', tiny.map(([k, n]) => `${k}×${n}`).join(', ') || '无');

if (fail) {
  console.error(`\nFAIL: ${fail} 项超出基线，新增字面量必须改用 token 或先上调基线并说明理由`);
  process.exit(1);
}
console.log('\nOK: 未超出 V2.7 基线');
