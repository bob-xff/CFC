// TM_POOL 三职责拆分回归测试（V2.7-3 运行时过滤部分）
// 覆盖：真实池不得含现役球员、池内不重名、生成姓名不得撞现役姓名、
//       自由市场不得出现有俱乐部的球员、补阵容不得与俱乐部库重叠
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; } else { failed++; console.log('  [FAIL] ' + msg); } }
function section(t) { console.log('== ' + t); }

const ROOT = path.join(__dirname, '..', '..');
const raw = fs.readFileSync(path.join(ROOT, 'football-career-simulator.html'), 'utf-8').replace(/\r\n/g, '\n');
const js = raw.slice(raw.indexOf('<script>') + 8, raw.lastIndexOf('</script>'));

// ---------- DOM stub ----------
function makeEl() {
  const cls = new Set();
  return {
    innerHTML: '', textContent: '', value: '', style: {}, dataset: {}, offsetHeight: 64, src: '',
    classList: {
      add: (...cs) => cs.forEach(c => cls.add(c)),
      remove: (...cs) => cs.forEach(c => cls.delete(c)),
      toggle: (c, f) => { const w = f === undefined ? !cls.has(c) : !!f; if (w) cls.add(c); else cls.delete(c); return w; },
      contains: c => cls.has(c)
    },
    querySelector() { return makeEl() }, querySelectorAll() { return [] },
    appendChild() {}, setAttribute() {}, getAttribute() { return null },
    addEventListener() {}, remove() {}, focus() {}, blur() {}, click() {}
  };
}
const elCache = {};
global.document = {
  getElementById: id => (elCache[id] = elCache[id] || makeEl()),
  querySelector: () => makeEl(), querySelectorAll: () => [],
  addEventListener() {}, createElement: () => makeEl(),
  body: makeEl(), documentElement: { setAttribute() {}, getAttribute() { return 'dark' } },
  activeElement: null
};
global.window = { Capacitor: null, scrollTo() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] || null }, setItem(k, v) { this._d[k] = v }, removeItem(k) { delete this._d[k] } };
global.navigator = { userAgent: 'pool-split-test' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

vm.runInThisContext(js + `
;globalThis.__ps={
  get cgame(){return cgame},set cgame(v){cgame=v},
  get cmNameSet(){return cmNameSet},set cmNameSet(v){cmNameSet=v},
  get cmRealNamePool(){return cmRealNamePool},set cmRealNamePool(v){cmRealNamePool=v},
  TM_DB,TM_POOL,cmActiveNameSet,cmPoolEntries,cmGenName,cmGenFreeAgents
};`);

const P = __ps;

const activeNames = P.cmActiveNameSet();
ok(activeNames.size > 0, '现役姓名集应非空');

// ============ 1. 真实池过滤 ============
section('真实池过滤');
{
  const all = P.cmPoolEntries();
  ok(all.length > 0, '过滤后的真实池应非空');
  const bad = all.filter(e => activeNames.has(e[0]));
  ok(bad.length === 0, '真实池不应含现役球员，违规 ' + bad.length + ' 人：' + bad.slice(0, 3).map(e => e[0]).join('、'));
  const names = all.map(e => e[0]);
  ok(new Set(names).size === names.length, '真实池内不应重名');

  const rawCount = Object.keys(P.TM_POOL).reduce((a, k) => a + P.TM_POOL[k].length, 0);
  ok(all.length < rawCount, '过滤应确实剔除了一批与俱乐部库重叠的条目');
}

section('分联赛池过滤');
{
  const epl = P.cmPoolEntries('EPL');
  ok(epl.length > 0, 'EPL 池应非空');
  ok(epl.every(e => !activeNames.has(e[0])), '分联赛池不应含现役球员');
  const eplRaw = new Set((P.TM_POOL['EPL'] || []).map(e => e[0]));
  ok(epl.every(e => eplRaw.has(e[0])), '分联赛池应只取自该联赛');
  ok(P.cmPoolEntries('不存在的联赛').length === 0, '未知联赛应返回空数组');
}

// ============ 2. 生成姓名不撞现役 ============
section('生成姓名不撞现役');
{
  P.cmNameSet = null; P.cmRealNamePool = null;
  const names = [];
  for (let i = 0; i < 200; i++) names.push(P.cmGenName(false, null));
  const clash = names.filter(n => activeNames.has(n));
  ok(clash.length === 0, '生成姓名不应与现役球员重名，违规 ' + clash.length + ' 个：' + clash.slice(0, 3).join('、'));
  ok(new Set(names).size === names.length, '200 次生成不应出现重复姓名');
}

// ============ 3. 自由市场不含有俱乐部球员 ============
section('自由市场');
{
  P.cmNameSet = null; P.cmRealNamePool = null;
  P.cgame = { world: { year: 2026, nextId: 0, squads: {}, freeAgents: [], leagues: {} } };
  const fa = P.cmGenFreeAgents();
  ok(fa.length === 10, '自由市场应补满 10 人，实际 ' + fa.length);
  const clash = fa.filter(p => activeNames.has(p.name));
  ok(clash.length === 0, '自由市场不应出现有俱乐部的球员，违规：' + clash.map(p => p.name).join('、'));
  ok(new Set(fa.map(p => p.name)).size === fa.length, '自由市场内部不应重名');
  ok(fa.every(p => p.team === '' && p.lg === 'FA'), '自由球员应无东家');
  ok(fa.every(p => Number.isFinite(p.ovr) && Number.isFinite(p.mvEur || 0)), '自由球员数值应有限');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
