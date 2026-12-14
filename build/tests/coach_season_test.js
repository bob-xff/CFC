// 教练赛季回归：锁定三处曾导致 cm_smoke_test 随机失败的既有缺陷
//  1. 奇数队联赛末尾轮空 → s.round 到不了 totalRounds，赛季软锁
//  2. 球探清单推荐「阵容已到 18 人下限」的俱乐部球员 → 签约必被拒
//  3. 杯赛按所属联赛重置（升迁海外后不是 36 队）
// 全部用种子化 Math.random，结果可复现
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
global.navigator = { userAgent: 'coach-season' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

const html = fs.readFileSync(path.join(__dirname, '..', '..', 'football-career-simulator.html'), 'utf-8');
const js = html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>'));
vm.runInThisContext(js + `;globalThis.__cm={get cgame(){return cgame},set cgame(v){cgame=v},get cmMatch(){return cmMatch},set cmMatch(v){cmMatch=v}};`);

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.log('  [FAIL] ' + msg); } }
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

// 跑一个赛季，返回 null（正常完成）或停滞描述
function playSeason() {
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
  }
  return cmSeasonComplete() ? null : { why: 'guard-exhausted', g };
}

// ---------- 1. 奇数队联赛末尾轮空 ----------
section('奇数队联赛末尾轮空不软锁');
// 修复前在 HEAD 上实测：扫描 300 个种子命中 5 次停滞（种子 10/14/61/128/258）
{
  const stalls = [];
  let seasonsPlayed = 0;
  for (let seed = 0; seed < 200; seed++) {
    seedRandom(seed);
    cgame = null; cmMatch = null;
    cmCreateGame({ team: '梅州客家', lgKey: 'CL1', rep: 40 }, '复现');
    for (let s = 0; s < 6; s++) {
      const stall = playSeason();
      if (stall) { stalls.push('种子' + seed + '/第' + (s + 2) + '季:' + stall.why); break; }
      seasonsPlayed++;
      cmSeasonEnd(); cmSettleNext();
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
  ok(stalls.length === 0, '200 个种子 × 6 季不应出现赛季停滞，实际 ' + stalls.length + ' 次：' + stalls.slice(0, 5).join(' | '));
  ok(seasonsPlayed > 200, '赛季推进确实在发生（完成 ' + seasonsPlayed + ' 季）');
}

// 单元级：构造「最后一轮我队轮空」的赛季，直接验证补齐
section('cmFlushByeRounds 补齐尾部轮空轮');
{
  seedRandom(7);
  cgame = null; cmMatch = null;
  cmCreateGame({ team: '梅州客家', lgKey: 'CL1', rep: 40 }, '单元');
  // 借用一个奇数队联赛的赛程：7 队 → 补 null → 14 轮，每队 2 轮轮空
  const oddTeams = ['甲', '乙', '丙', '丁', '戊', '己', '庚'];
  const fx = cmGenFixtures(oddTeams);
  ok(fx.length === 14, '7 队双循环 = 14 轮');
  // 找出最后一轮轮空的那支球队（轮换算法下每轮轮空队不同）
  const lastRound = fx[fx.length - 1];
  const byeTeam = oddTeams.find(t => !lastRound.some(m => m.h === t || m.a === t));
  ok(!!byeTeam, '最后一轮存在轮空球队（' + byeTeam + '）');
  const byeRounds = fx.map((rd, i) => rd.some(m => m.h === byeTeam || m.a === byeTeam) ? -1 : i).filter(i => i >= 0);
  ok(byeRounds.length === 2, '每队恰好 2 轮轮空（实际 ' + byeRounds.length + '）');

  cgame.season.fixtures = fx;
  cgame.season.totalRounds = fx.length;
  cgame.club.team = byeTeam;
  cgame.season.table = {};
  oddTeams.forEach(t => { cgame.season.table[t] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
  cgame.season.cup = null; cgame.season.acl = null; cgame.season.ucl = null;
  // 先把前 13 轮正常打完（我队最后一轮轮空）
  for (let r = 0; r < fx.length - 1; r++) { cmSimRoundOthers(r); cmUpdateTable(r); }
  cgame.season.round = fx.length - 1;
  ok(cgame.season.round < cgame.season.totalRounds, '打完前 13 轮后 round=' + cgame.season.round + ' 仍未到 totalRounds（软锁前置）');
  ok(!cmSeasonComplete(), '此时赛季未完成，修复前会卡死');
  cmFlushByeRounds();
  ok(cgame.season.round === fx.length, '尾部轮空轮被补齐：round ' + cgame.season.round + '/' + fx.length);
  ok(cmSeasonComplete(), '补齐后赛季可结算');
  ok(fx.every(rd => rd.every(m => m.done)), '补齐后所有场次已结算');
  const played = Object.values(cgame.season.table).reduce((a, r) => a + r.p, 0);
  ok(played === 2 * fx.reduce((a, rd) => a + rd.length, 0), '积分榜场次记账自洽（Σp=' + played + '）');
}

// ---------- 2. 球探清单不含卖不动的目标 ----------
section('球探清单不推荐卖不动的球员');
{
  let bad = 0, total = 0, worlds = 0;
  for (let seed = 0; seed < 30; seed++) {
    seedRandom(seed);
    cgame = null; cmMatch = null;
    cmCreateGame({ team: '梅州客家', lgKey: 'CL1', rep: 40 }, '球探');
    worlds++;
    const sq = cgame.world.squads;
    cgame.season.scout.forEach(t => {
      total++;
      const p = cmPlayerById(t.pid);
      if (p && p.team && sq[p.team] && sq[p.team].length <= 18) bad++;
    });
    // 派遣球探团再验一次（第二处池构造）
    cgame.club.budget = 99999;
    cmSendScouts();
    cgame.season.scout.forEach(t => {
      total++;
      const p = cmPlayerById(t.pid);
      if (p && p.team && sq[p.team] && sq[p.team].length <= 18) bad++;
    });
  }
  ok(total > 0, '球探清单非空（样本 ' + total + ' 条 / ' + worlds + ' 个世界）');
  ok(bad === 0, '来自「≤18 人、必拒卖」俱乐部的目标数应为 0，实际 ' + bad);
}

// ---------- 3. 杯赛按所属联赛重置 ----------
section('杯赛按所属联赛重置');
{
  seedRandom(3);
  cgame = null; cmMatch = null;
  cmCreateGame({ team: '梅州客家', lgKey: 'CL1', rep: 40 }, '杯赛');
  const s = cgame.season;
  ok(s.cup.alive.length === 36 && s.cup.alive.includes('梅州客家'), '中甲开局：足协杯 36 队且含我队');
  // 换到海外联赛后重开赛季
  const foreign = Object.keys(LEAGUES).find(k => LEAGUES[k].cup && k !== 'CSL' && k !== 'CL1');
  cgame.club.leagueKey = foreign;
  cgame.club.team = cmLeagueTeams(foreign)[0];
  cmNewSeason();
  const s2 = cgame.season;
  ok(s2.cup.name === LEAGUES[foreign].cup, '海外联赛用本国杯赛：' + s2.cup.name);
  ok(s2.cup.alive.length >= cmLeagueTeams(foreign).length, '杯赛规模不小于该联赛球队数（' + s2.cup.alive.length + '）');
  ok(s2.cup.alive.includes(cgame.club.team), '杯赛参赛池含我队');
  ok(s2.cup.winner === null && s2.cup.eliminated === false, '新赛季杯赛状态已重置');
}

Math.random = realRandom;
console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
