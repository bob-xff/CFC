// 真实存档回归（V2.7-6「保留 3–5 份历史版本真实存档，每次发版前逐个读一遍」的自动化）
// 把 build/tests/fixtures/saves/{player,coach}/*.json 逐份按 HTML 里 doLoad 的真实调用序列读一遍，
// 不只测迁移函数 —— 迁移成功但渲染崩溃同样算失败（老档最常见的故障形态）。
//
// 放样本：浏览器 DevTools → Application → Local Storage → 复制 fcs_save_<槽> 或
// fcs_coach_save_<槽> 的值，存成 .json 放进对应目录即可，无需任何转换。
// 无样本时本脚本以退出码 1 结束，由 run_all.js 标为 KNOWN-FAIL 提示「这项验收尚未执行」。
//
// 覆盖边界（已用变异测试核对）：读档链路的 JS 逻辑是否抛异常、迁移是否被接受、结构是否补全、
// 关键字段是否有限数。**不覆盖**界面渲染结果 —— 本环境用 DOM stub，深层渲染分支拿不到真实元素，
// 坏值（如不存在的联赛键、不存在的事件 id）不会在此暴露，只在真机浏览器里才会。渲染正确性仍需手动走查。
// 另：教练档单份约 1.1MB，入库前请自行权衡仓库体积。
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) { passed++; } else { failed++; console.log('  [FAIL] ' + msg); } }
function section(t) { console.log('== ' + t); }

const ROOT = path.join(__dirname, '..', '..');
const FIX = path.join(__dirname, 'fixtures', 'saves');
const raw = fs.readFileSync(path.join(ROOT, 'football-career-simulator.html'), 'utf-8').replace(/\r\n/g, '\n');
const js = raw.slice(raw.indexOf('<script>') + 8, raw.lastIndexOf('</script>'));

// ---------- DOM stub（与 build/tests/*.js 一致） ----------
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
global.navigator = { userAgent: 'save-regression-test' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

vm.runInThisContext(js + `
;globalThis.__sr={
  get game(){return game},set game(v){game=v},
  get cgame(){return cgame},set cgame(v){cgame=v},
  get cmMatch(){return cmMatch},set cmMatch(v){cmMatch=v},
  loadGame,migratePlayerSave,normalizePlayerState,saveGame,resetSessionState,
  generateSeasonProfile,salaryCap,showScreen,switchView,updateGameHeader,showCareerSummary,
  cLoadGame,cmEnterGame,
  SAVE_VERSION,CM_SAVE_VERSION,PLAYER_NUMERIC,PLAYER_ARRAYS,PLAYER_OBJECTS
};`);

const R = __sr;

// 每份存档之间必须彻底隔离：上一份残留的 game/cgame/cmMatch 会让下一份「看起来能读」
function resetWorld() {
  localStorage._d = {};
  R.game = null; R.cgame = null; R.cmMatch = null;
}

// ---------- 读档链路：逐行复现 doLoad ----------
function readPlayerSave(json) {
  resetWorld();
  localStorage.setItem('fcs_save_0', json);
  const data = R.loadGame(0);
  if (!data) throw new Error('loadGame 返回 null（JSON 非法或槽为空）');
  const mig = R.migratePlayerSave(data, 0);
  if (!mig.ok) throw new Error('迁移被拒绝：reason=' + mig.reason);
  R.game = data;
  R.normalizePlayerState(R.game.player);
  if (mig.migrated) R.saveGame(0);
  R.resetSessionState();
  if (R.game.player && R.game.player.retired) {
    R.showScreen('retire-screen');
    R.showCareerSummary();
    return { mig, branch: '退役总结' };
  }
  if (R.game.season && !R.game.season.profile) {
    R.game.season.profile = R.generateSeasonProfile();
    R.saveGame(0);
  }
  const cap0 = R.salaryCap(R.game.player.league, R.game.player.ovr);
  if (R.game.player.salary > cap0 * 1.5) {
    R.game.player.salary = cap0;
    R.saveGame(0);
  }
  R.showScreen('game-screen');
  R.switchView('story');
  R.updateGameHeader();
  return { mig, branch: '在役主界面' };
}

function readCoachSave(json) {
  resetWorld();
  localStorage.setItem('fcs_coach_save_0', json);
  const data = R.cLoadGame(0);
  if (!data) throw new Error('cLoadGame 返回 null（结构守卫/版本守卫拒绝，或 JSON 非法）');
  R.cgame = data;
  R.cgame.slot = 0;
  R.cmEnterGame();
  return { branch: R.cmMatch && R.cmMatch.phase ? '比赛浮层:' + R.cmMatch.phase : '教练主界面' };
}

// ---------- fixture 读取 ----------
function listFixtures(kind) {
  const dir = path.join(FIX, kind);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => path.join(dir, f));
}
// 允许直接放 localStorage 原值，也允许放被再 stringify 过的形式
function parseFixture(file) {
  const txt = fs.readFileSync(file, 'utf-8').trim();
  let v = JSON.parse(txt);
  if (typeof v === 'string') v = JSON.parse(v);
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('fixture 顶层不是对象');
  return { json: JSON.stringify(v), fromVersion: Number.isFinite(v.saveVersion) ? v.saveVersion : 0, bytes: txt.length };
}

// ---------- 主流程 ----------
const playerFiles = listFixtures('player');
const coachFiles = listFixtures('coach');

if (!playerFiles.length && !coachFiles.length) {
  console.log('== 缺少真实存档样本');
  console.log('  未找到 build/tests/fixtures/saves/{player,coach}/*.json');
  console.log('  本项验收（V2.7-6：历史版本真实存档逐个读入不崩）尚未执行。');
  console.log('  取样：DevTools → Application → Local Storage → 复制 fcs_save_<槽> / fcs_coach_save_<槽> 的值存成 .json。');
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(1);
}

section('球员存档（' + playerFiles.length + ' 份）');
for (const f of playerFiles) {
  const name = path.basename(f);
  let fx;
  try { fx = parseFixture(f); } catch (e) { failed++; console.log('  [FAIL] ' + name + ' fixture 无法解析：' + e.message); continue; }
  let r;
  try { r = readPlayerSave(fx.json); }
  catch (e) { failed++; console.log('  [FAIL] ' + name + ' 读档链路抛异常：' + e.message); console.log('         ' + String(e.stack || '').split('\n').slice(1, 4).join('\n         ')); continue; }

  const p = R.game.player;
  console.log(`  ${name}：v${fx.fromVersion}→v${R.game.saveVersion}${r.mig.migrated ? '（已迁移）' : '（未迁移）'}，${r.branch}，${fx.bytes} 字符`);
  ok(R.game.saveVersion === R.SAVE_VERSION, name + ' 读档后 saveVersion 应为当前版本');
  const badNum = R.PLAYER_NUMERIC.filter(k => !Number.isFinite(p[k]));
  ok(badNum.length === 0, name + ' 数值字段应为有限数：' + badNum.join(','));
  const badArr = R.PLAYER_ARRAYS.filter(k => !Array.isArray(p[k]));
  ok(badArr.length === 0, name + ' 数组字段应为数组：' + badArr.join(','));
  const badObj = R.PLAYER_OBJECTS.filter(k => !p[k] || typeof p[k] !== 'object' || Array.isArray(p[k]));
  ok(badObj.length === 0, name + ' 对象字段应为对象：' + badObj.join(','));
  if (r.mig.migrated) {
    ok(localStorage.getItem('fcs_save_0_bak_v' + fx.fromVersion) === fx.json, name + ' 迁移前应把原串备份到 _bak_v' + fx.fromVersion);
  }
}

section('教练存档（' + coachFiles.length + ' 份）');
for (const f of coachFiles) {
  const name = path.basename(f);
  let fx;
  try { fx = parseFixture(f); } catch (e) { failed++; console.log('  [FAIL] ' + name + ' fixture 无法解析：' + e.message); continue; }
  let r;
  try { r = readCoachSave(fx.json); }
  catch (e) { failed++; console.log('  [FAIL] ' + name + ' 读档链路抛异常：' + e.message); console.log('         ' + String(e.stack || '').split('\n').slice(1, 4).join('\n         ')); continue; }

  console.log(`  ${name}：${r.branch}，${fx.bytes} 字符`);
  ok(R.cgame.mode === 'coach', name + ' 读入后 mode 应为 coach');
  ok(R.cgame.v === R.CM_SAVE_VERSION, name + ' 读入后 v 应为当前版本');
  ok(!!R.cgame.coach && typeof R.cgame.coach === 'object', name + ' coach 字段应已补全');
  ok(!!R.cgame.world && !!R.cgame.world.squads, name + ' world.squads 应已补全');
  if (R.cgame.club) {
    ok(Number.isFinite(R.cgame.club.budget), name + ' 预算应为有限数');
    ok(Number.isFinite(R.cgame.club.wageBudget), name + ' 工资预算应为有限数');
  }
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
