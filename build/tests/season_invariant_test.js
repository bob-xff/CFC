// 整季模拟不变量（V2.7 验收项）
//  1. 球员 ID 全局唯一
//  2. 每队至少 11 人
//  3. 预算为有限数
//  4. 积分榜自洽（p=w+d+l、pts=3w+d、Σgf=Σga、赛季末与赛程逐场重算一致）
// 全程种子化 Math.random，结果可复现。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const elStub = () => ({
  innerHTML: '', textContent: '', value: '', style: {}, dataset: {},
  classList: { add() {}, remove() {}, toggle() {}, contains() { return false } },
  querySelector() { return elStub() }, querySelectorAll() { return [] },
  appendChild() {}, setAttribute() {}, getAttribute() { return null },
  addEventListener() {}, removeEventListener() {}, focus() {}, blur() {}, click() {}
});
global.document = {
  getElementById: () => elStub(), querySelector: () => elStub(), querySelectorAll: () => [],
  addEventListener() {}, createElement: () => elStub(), body: elStub(),
  documentElement: { setAttribute() {}, getAttribute() { return 'dark' } }, activeElement: null
};
global.window = { Capacitor: null, scrollTo() {} };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] || null }, setItem(k, v) { this._d[k] = v }, removeItem(k) { delete this._d[k] } };
global.navigator = { userAgent: 'season-invariant' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

const html = fs.readFileSync(process.env.CFC_HTML || path.join(__dirname, '..', '..', 'football-career-simulator.html'), 'utf-8');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
vm.runInThisContext(js + `;globalThis.__cm={get cgame(){return cgame},set cgame(v){cgame=v},get cmMatch(){return cmMatch},set cmMatch(v){cmMatch=v}};`);

let passed = 0, failed = 0;
const failures = [];
function ok(cond, msg) { if (cond) passed++; else { failed++; failures.push(msg); console.log('  [FAIL] ' + msg); } }
function section(t) { console.log('== ' + t); }

const realRandom = Math.random;
function seedRandom(seed) {
  let a = seed >>> 0;
  Math.random = function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// —— 不变量检查；返回违规描述数组（空数组 = 全部成立）——
function violations(tag) {
  const bad = [];
  const W = cgame.world;
  if (!W || !W.squads) { bad.push(tag + ' 缺少 world.squads'); return bad; }

  // 1. 球员 ID 全局唯一（阵容 + 自由球员）
  const owner = new Map();
  const all = [];
  for (const [team, sq] of Object.entries(W.squads)) for (const p of sq) all.push([p, team]);
  for (const [k, v] of Object.entries(W)) {
    if (k === 'squads' || !Array.isArray(v)) continue;
    for (const p of v) if (p && typeof p === 'object' && p.id != null) all.push([p, 'world.' + k]);
  }
  for (const [p, where] of all) {
    if (p.id == null) { bad.push(`${tag} 球员缺 id（${where}）`); continue; }
    if (owner.has(p.id)) bad.push(`${tag} ID 重复 ${p.id}（${owner.get(p.id)} 与 ${where}）`);
    else owner.set(p.id, where);
  }
  if (typeof W.nextId === 'number' && owner.size) {
    const maxId = Math.max(...owner.keys());
    if (maxId >= W.nextId) bad.push(`${tag} nextId=${W.nextId} 不大于已用最大 ID ${maxId}`);
  }

  // 2. 每队至少 11 人
  for (const [team, sq] of Object.entries(W.squads)) {
    if (sq.length < 11) bad.push(`${tag} ${team} 只有 ${sq.length} 人`);
  }

  // 3. 预算为有限数。赛季结算后教练进入待业选 offer，cgame.club 合法为 null。
  if (cgame.club) {
    if (!Number.isFinite(cgame.club.budget)) bad.push(`${tag} 预算不是有限数：${cgame.club.budget}`);
    if (cgame.club.fin && !Number.isFinite(cgame.club.fin.rev)) bad.push(`${tag} fin.rev 不是有限数：${cgame.club.fin.rev}`);
  } else {
    const retired = !!(cgame.coach && cgame.coach.retired);
    const inOffers = !!(cmMatch && cmMatch.phase === 'offers');
    if (!retired && !inOffers) bad.push(`${tag} 无俱乐部，但既未退休也不在选 offer 阶段（phase=${cmMatch && cmMatch.phase}）`);
  }

  // 4. 积分榜内部自洽
  const s = cgame.season;
  if (s && s.table) {
    let sumP = 0, sumGf = 0, sumGa = 0;
    for (const [t, r] of Object.entries(s.table)) {
      if (r.p !== r.w + r.d + r.l) bad.push(`${tag} ${t} p=${r.p} ≠ w+d+l=${r.w + r.d + r.l}`);
      if (r.pts !== r.w * 3 + r.d) bad.push(`${tag} ${t} pts=${r.pts} ≠ 3w+d=${r.w * 3 + r.d}`);
      if (!Number.isFinite(r.gf) || !Number.isFinite(r.ga) || r.gf < 0 || r.ga < 0) {
        bad.push(`${tag} ${t} 进失球异常 gf=${r.gf} ga=${r.ga}`);
      }
      sumP += r.p; sumGf += r.gf; sumGa += r.ga;
    }
    if (sumGf !== sumGa) bad.push(`${tag} Σgf=${sumGf} ≠ Σga=${sumGa}`);
    if (sumP % 2 !== 0) bad.push(`${tag} Σp=${sumP} 不是偶数`);
  }
  return bad;
}

// 赛季末：积分榜必须等于由赛程逐场重算的结果
function tableMismatches(tag) {
  const s = cgame.season;
  const bad = [];
  if (!s || !s.fixtures || !s.table) return [tag + ' 缺少赛程或积分榜'];
  const re = {};
  const bump = t => { if (!re[t]) re[t] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; return re[t]; };
  let counted = 0;
  for (const rd of s.fixtures) {
    for (const m of rd) {
      if (!m.done) continue;
      if (!Number.isFinite(m.hg) || !Number.isFinite(m.ag) || m.hg < 0 || m.ag < 0) {
        bad.push(`${tag} 场次比分异常 ${m.h} ${m.hg}:${m.ag} ${m.a}`);
        continue;
      }
      if (!s.table[m.h] || !s.table[m.a]) continue;
      const th = bump(m.h), ta = bump(m.a);
      th.p++; ta.p++; th.gf += m.hg; th.ga += m.ag; ta.gf += m.ag; ta.ga += m.hg;
      if (m.hg > m.ag) { th.w++; th.pts += 3; ta.l++; }
      else if (m.hg < m.ag) { ta.w++; ta.pts += 3; th.l++; }
      else { th.d++; ta.d++; th.pts++; ta.pts++; }
      counted++;
    }
  }
  for (const t of Object.keys(re)) {
    const a = re[t], b = s.table[t];
    if (!b) { bad.push(`${tag} 积分榜缺 ${t}`); continue; }
    for (const k of ['p', 'w', 'd', 'l', 'gf', 'ga', 'pts']) {
      if (a[k] !== b[k]) { bad.push(`${tag} ${t} ${k} 积分榜=${b[k]} 重算=${a[k]}`); break; }
    }
  }
  if (counted === 0) bad.push(tag + ' 没有任何已结算场次');
  return bad;
}

function playSeason(onStep) {
  let g = 0;
  while (cgame.season && !cmSeasonComplete() && g++ < 400) {
    if (cgame.season.winOpen) cmCloseWindow(true);
    const fx = cmNextFixtureInfo();
    if (fx.type === 'none') return { why: 'no-fixture', g };
    cmPlayNext();
    if (!cmMatch) return { why: 'cmMatch-null', g };
    if (cmMatch.phase === 'event') cmEventChoice(1);
    if (cmMatch.phase !== 'pre') return { why: 'phase-' + cmMatch.phase, g };
    cmQuickSim();
    cmMatchDone();
    cmPostClose();
    if (onStep) onStep(g);
  }
  return cmSeasonComplete() ? null : { why: 'guard-exhausted', g };
}

const STARTS = [
  { team: '梅州客家', lgKey: 'CL1', rep: 40 },
  { team: '上海海港', lgKey: 'CSL', rep: 60 },
  { team: '成都蓉城', lgKey: 'CSL', rep: 55 },
  { team: '辽宁铁人', lgKey: 'CL1', rep: 35 },
];

section('整季模拟不变量');
{
  const all = [];
  let seasons = 0, checks = 0;
  for (let seed = 0; seed < 8; seed++) {
    seedRandom(seed * 97 + 11);
    cgame = null; cmMatch = null;
    cmCreateGame(STARTS[seed % STARTS.length], '不变量' + seed);
    for (const v of violations(`种子${seed} 开局`)) all.push(v);
    checks++;

    for (let s = 0; s < 3; s++) {
      const stall = playSeason(g => {
        if (g % 6 === 0) { for (const v of violations(`种子${seed}/第${s + 1}季 第${g}场`)) all.push(v); checks++; }
      });
      if (stall) { all.push(`种子${seed}/第${s + 1}季 停滞：${stall.why}`); break; }

      for (const v of violations(`种子${seed}/第${s + 1}季 赛季末`)) all.push(v);
      for (const v of tableMismatches(`种子${seed}/第${s + 1}季 赛季末`)) all.push(v);
      checks++;
      seasons++;

      cmSeasonEnd(); cmSettleNext();
      for (const v of violations(`种子${seed}/第${s + 1}季 结算后`)) all.push(v);
      if (cgame.coach.retired) break;
      if (!cmMatch || cmMatch.phase !== 'offers') break;
      let w = 0;
      while (cmMatch && cmMatch.phase === 'offers' && w++ < 8) {
        if (cmMatch.offers && cmMatch.offers.length) { cmOfferJoin(0); break; }
        if (cgame.club) { cmOfferStay(); break; }
        cmOfferWait();
      }
      if (!cgame.season && !cgame.coach.retired) break;
    }
  }
  ok(seasons >= 8, '赛季确实在推进（完成 ' + seasons + ' 季）');
  ok(checks > 50, '不变量检查点足够多（' + checks + ' 次）');
  ok(all.length === 0, `不变量应全部成立，实际违规 ${all.length} 条：` + all.slice(0, 8).join(' | '));
}

Math.random = realRandom;
console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
