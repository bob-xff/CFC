// 世界杯主线可达性回归测试（V2.7-7）
// 覆盖：wcQualified 写读命名一致、2029 世预赛 → 2030 世界杯 → 淘汰赛 → 2034 决赛 → ach_wc 全链路、
//       陈旧旗标不得误触发后续事件、风险失败不触发、旧档 wc_qualified 迁移、奥运守卫不再依赖死旗标
// stub 方案与 build/_rv3/*.js 一致（vm + globalThis 访问器暴露 let/const 绑定）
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
global.navigator = { userAgent: 'wc-path-test' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

vm.runInThisContext(js + `
;globalThis.__wc={
  get game(){return game},set game(v){game=v},
  get currentEvent(){return currentEvent},set currentEvent(v){currentEvent=v},
  newGameState,EVENT_POOL,ACHIEVEMENTS,CALENDAR,SAVE_VERSION,
  getEventById,pickCalendarEvents,eventPassesNow,processChoice,nextStep,
  storyCtx,normalizePlayerState,migratePlayerSave,hasWC
};`);

const W = __wc;
const realRandom = Math.random;

// ---------- 工具 ----------
function newPlayer(patch) {
  W.game = W.newGameState();
  const p = W.game.player;
  Object.assign(p, {
    name: '测试球员', age: 22, ovr: 75, position: 'ST', isGK: false,
    team: '测试队', league: 'CSL', form: 6, attributes: {}
  }, patch || {});
  p.flags = Object.assign({}, (patch && patch.flags) || {});
  return p;
}
function calIds() { return W.pickCalendarEvents().map(e => e.id); }
// 把某事件摆成"当前事件"，再让玩家选第 idx 个选项
function choose(eventId, idx) {
  const ev = W.getEventById(eventId);
  W.game.season.events = [{ type: 'event', eventId: ev.id }];
  W.game.season.currentEventIndex = 0;
  W.currentEvent = ev;
  W.processChoice(idx);
  return W.game.season.events;
}
function seeded(flags, season) {
  return newPlayer({ season: season, flags: Object.assign({ nationalMember: true }, flags || {}) });
}

// ============ 1. 旗标命名写读一致（防回潮门禁） ============
section('旗标命名写读一致');
{
  const writes = new Set([...js.matchAll(/flag:'([A-Za-z_]+)'/g)].map(m => m[1]));
  const reads = new Set([...js.matchAll(/flags\.([A-Za-z_]+)/g)].map(m => m[1]));
  ok(writes.has('wcQualified'), '选项写入侧应使用 wcQualified（当前写侧集合缺该键）');
  ok(reads.has('wcQualified'), '读取侧应使用 wcQualified');
  ok(!writes.has('wc_qualified'), '写侧不应再出现 wc_qualified');
  ok(!/flags\.wc_qualified/.test(js), '旧键只应保留在迁移链里，不应再有 flags.wc_qualified 读写');
  ok(!/flags\.olympicDone/.test(js), 'olympicDone 死旗标应已移除');
}

// ============ 2. 2029 世预赛 → 晋级 ============
section('2029 世预赛 → wcQualified');
{
  seeded({}, 4);
  ok(calIds().includes('cal_quali_2029'), '2029 年应排入 cal_quali_2029');

  seeded({}, 4);
  choose('cal_quali_2029', 1);
  ok(W.game.player.flags.wcQualified === true, '选"助跑假射真传"后 flags.wcQualified 应为 true');

  seeded({}, 4);
  choose('cal_quali_2029', 2);
  ok(W.game.player.flags.wcQualified === true, '选"憾平进附加赛"后 flags.wcQualified 应为 true');

  seeded({}, 4);
  choose('cal_quali_2029', 3);
  ok(W.game.player.flags.wcQualified === undefined, '选"惜败出局"后不应写入 wcQualified');
}

// ============ 3. 2030 世界杯入列 ============
section('2030 世界杯事件入列');
{
  seeded({ wcQualified: true }, 5);
  ok(calIds().includes('cal_wc_2030'), '已晋级且 2030 年应排入 cal_wc_2030');

  seeded({}, 5);
  ok(!calIds().includes('cal_wc_2030'), '未晋级时 2030 年不应排入 cal_wc_2030');

  seeded({ wcQualified: true }, 5);
  W.game.player.isGK = true;
  ok(!calIds().includes('cal_wc_2030'), '门将不触发世界杯主线（既有 noGK 设计，回归保护）');
}

// ============ 4. 小组赛 → 淘汰赛可达 ============
section('2030 小组赛 → 淘汰赛');
{
  seeded({ wcQualified: true }, 5);
  let evs = choose('cal_wc_2030', 1);
  ok(W.game.player.flags.wc_group_pass === true, '选"盘活进攻"应写入 wc_group_pass');
  ok(evs.length === 2 && evs[1].eventId === 'cal_wc_2030_ko', '淘汰赛应插入到当前事件之后');
  ok(W.eventPassesNow(W.getEventById('cal_wc_2030_ko')), '淘汰赛触发条件应已满足');

  seeded({ wcQualified: true }, 5);
  evs = choose('cal_wc_2030', 2);
  ok(evs.length === 1, '小组出局不应插入淘汰赛');

  // 风险选项：失败分支不写旗标 → 不得插入淘汰赛
  seeded({ wcQualified: true }, 5);
  Math.random = () => 0.999;
  evs = choose('cal_wc_2030', 0);
  Math.random = realRandom;
  ok(W.game.player.flags.wc_goal === undefined, '风险失败分支不应写入 wc_goal');
  ok(evs.length === 1, '风险失败后不应插入淘汰赛');

  // 风险选项：成功分支写入 wc_goal → 应插入淘汰赛
  seeded({ wcQualified: true }, 5);
  Math.random = () => 0;
  evs = choose('cal_wc_2030', 0);
  Math.random = realRandom;
  ok(W.game.player.flags.wc_goal === true, '风险成功分支应写入 wc_goal');
  ok(evs.length === 2 && evs[1].eventId === 'cal_wc_2030_ko', '世界杯首球后应插入淘汰赛');
}

// ============ 5. 2034 决赛可达 + 陈旧旗标陷阱 ============
section('2034 小组赛 → 决赛');
{
  seeded({ wcQualified: true }, 9);
  ok(calIds().includes('cal_wc_2034'), '已晋级且 2034 年应排入 cal_wc_2034');

  // 关键回归：2030 已拿过 wc_group_pass，2034 若小组出局，陈旧旗标不得把决赛顶出来
  seeded({ wcQualified: true, wc_group_pass: true }, 9);
  let evs = choose('cal_wc_2034', 2);
  ok(evs.length === 1, '2034 小组出局时，陈旧的 wc_group_pass 不得触发决赛');

  seeded({ wcQualified: true }, 9);
  evs = choose('cal_wc_2034', 0);
  ok(evs.length === 2 && evs[1].eventId === 'cal_wc_2034_final', '2034 绝杀出线后应插入决赛');
}

// ============ 6. 决赛 → ach_wc 解锁 ============
section('2034 决赛 → 世界之巅成就');
{
  const ach = W.ACHIEVEMENTS.find(a => a.id === 'ach_wc');
  ok(!!ach, 'ach_wc 成就应存在');

  seeded({ wcQualified: true, wc_group_pass: true }, 9);
  Math.random = () => 0;
  choose('cal_wc_2034_final', 0);
  Math.random = realRandom;
  ok(W.game.player.flags.wc_champion === true, '选"挑射"应写入 wc_champion');
  ok(W.hasWC(W.game.player) === true, 'hasWC 应为 true');
  ok(ach && ach.check(W.game.player) === true, 'ach_wc「世界之巅」应可解锁');

  // 挑射是风险选项：失败分支不得授予冠军
  seeded({ wcQualified: true, wc_group_pass: true }, 9);
  Math.random = () => 0.999;
  choose('cal_wc_2034_final', 0);
  Math.random = realRandom;
  ok(W.game.player.flags.wc_champion === undefined, '挑射失败分支不应写入 wc_champion');
  ok(W.hasWC(W.game.player) === false, '挑射失败不应解锁 ach_wc');

  seeded({ wcQualified: true, wc_group_pass: true }, 9);
  choose('cal_wc_2034_final', 1);
  ok(W.game.player.flags.wc_champion === true, '选"助攻绝杀"应写入 wc_champion');

  seeded({ wcQualified: true, wc_group_pass: true }, 9);
  choose('cal_wc_2034_final', 2);
  ok(W.game.player.flags.wc_runnerup === true, '选"加时憾负"应写入 wc_runnerup');
  ok(W.hasWC(W.game.player) === false, '亚军不应解锁 ach_wc');
}

// ============ 7. 重复插入保护 + 存档往返 ============
section('重复插入保护与存档往返');
{
  seeded({ wcQualified: true }, 5);
  W.game.season.events = [{ type: 'event', eventId: 'cal_wc_2030' }, { type: 'event', eventId: 'cal_wc_2030_ko' }];
  W.game.season.currentEventIndex = 0;
  W.currentEvent = W.getEventById('cal_wc_2030');
  W.processChoice(1);
  ok(W.game.season.events.filter(e => e.eventId === 'cal_wc_2030_ko').length === 1, '队列中已有淘汰赛时不得重复插入');

  const round = JSON.parse(JSON.stringify(W.game.season.events));
  ok(round.some(e => e.type === 'event' && e.eventId === 'cal_wc_2030_ko'), '插入的淘汰赛应随存档落盘');
}

// ============ 8. 旧档迁移 ============
section('旧档 wc_qualified 迁移');
{
  const g = { player: { flags: { wc_qualified: true } } };
  const r = W.migratePlayerSave(g, null);
  ok(r.ok === true && r.migrated === true && r.from === 0, '无 saveVersion 的旧档应被迁移');
  ok(g.player.flags.wcQualified === true, '旧档 wc_qualified 应迁移为 wcQualified');
  ok(g.saveVersion === W.SAVE_VERSION, '迁移后应写入当前 saveVersion');

  const g2 = { player: { flags: {} }, saveVersion: W.SAVE_VERSION };
  const r2 = W.migratePlayerSave(g2, null);
  ok(r2.ok === true && r2.migrated === false, '已是当前版本的存档不应重复迁移');
  ok(g2.player.flags.wcQualified === undefined, '无旧键时不应凭空写入 wcQualified');

  const g3 = { player: { flags: { wc_qualified: true, wcQualified: true } }, saveVersion: W.SAVE_VERSION };
  W.migratePlayerSave(g3, null);
  ok(g3.player.flags.wcQualified === true, '已有新键时迁移不应破坏它');
}

// ============ 9. 奥运事件 ============
section('奥运事件');
{
  seeded({}, 3);
  W.game.player.age = 21; W.game.player.ovr = 65;
  ok(calIds().includes('cal_olympics'), '2028 年适龄且总评达标应排入 cal_olympics');

  seeded({}, 3);
  W.game.player.age = 30;
  ok(!calIds().includes('cal_olympics'), '超龄不应排入 cal_olympics');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
