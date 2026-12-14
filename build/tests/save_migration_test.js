// 球员存档版本号 + 迁移层回归测试（V2.7-6）
// 覆盖：newGameState 带 saveVersion、v0 迁移链、备份、更高版本拒绝、坏档拒绝、
//       story/season 结构自愈、默认表补齐、数值字段 Number.isFinite 校准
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
global.navigator = { userAgent: 'save-migration-test' };
global.location = { reload() {} };
global.requestAnimationFrame = f => f();

vm.runInThisContext(js + `
;globalThis.__sm={
  newGameState,SAVE_VERSION,PLAYER_MIGRATIONS,PLAYER_DEFAULTS,PLAYER_NUMERIC,
  normalizePlayerState,migratePlayerSave,
  cLoadGame,cmMigrateSave,CM_SAVE_VERSION,cmCreateGame,
  get cgame(){return cgame},set cgame(v){cgame=v}
};`);

const S = __sm;

// ============ 1. 新建存档带版本号 ============
section('新建存档带版本号');
{
  const g = S.newGameState();
  ok(g.saveVersion === S.SAVE_VERSION, 'newGameState 应写入 saveVersion');
  ok(S.SAVE_VERSION >= 1, 'SAVE_VERSION 应为正整数');
  ok(typeof S.PLAYER_MIGRATIONS === 'object', '迁移链应存在');
  ok(S.PLAYER_MIGRATIONS[S.SAVE_VERSION - 1] !== undefined, '迁移链应覆盖到当前版本');
}

// ============ 2. v0 旧档迁移 + 备份 ============
section('v0 旧档迁移与备份');
{
  const old = { player: { name: '旧档球员', flags: { wc_qualified: true } }, season: { events: [], currentEventIndex: -1, usedEventIds: [] }, story: { usedStoryIds: [] } };
  const json = JSON.stringify(old);
  localStorage.setItem('fcs_save_2', json);
  const g = JSON.parse(json);
  const r = S.migratePlayerSave(g, 2);
  ok(r.ok === true, 'v0 存档应可迁移');
  ok(r.migrated === true && r.from === 0, '应报告从 v0 迁移');
  ok(g.saveVersion === S.SAVE_VERSION, '迁移后 saveVersion 应为当前版本');
  ok(g.player.flags.wcQualified === true, 'wc_qualified 应迁移为 wcQualified');
  ok(localStorage.getItem('fcs_save_2_bak_v0') === json, '迁移前应把原串备份到 _bak_v0');
  ok(localStorage.getItem('fcs_save_2') === json, '备份不应覆盖原槽');
}

// ============ 3. 当前版本不重复迁移 ============
section('当前版本不重复迁移');
{
  const g = { player: { flags: {} }, saveVersion: S.SAVE_VERSION };
  localStorage.setItem('fcs_save_3', '{}');
  const r = S.migratePlayerSave(g, 3);
  ok(r.ok === true && r.migrated === false, '当前版本不应重复迁移');
  ok(localStorage.getItem('fcs_save_3_bak_v' + S.SAVE_VERSION) === null, '未迁移时不应写备份');
}

// ============ 4. 拒绝更高版本与坏档 ============
section('拒绝更高版本与坏档');
{
  const newer = { player: { flags: {} }, saveVersion: S.SAVE_VERSION + 1 };
  const r = S.migratePlayerSave(newer, null);
  ok(r.ok === false && r.reason === 'newer', '更高版本存档应被拒绝');

  ok(S.migratePlayerSave(null, null).ok === false, 'null 应被判为坏档');
  ok(S.migratePlayerSave({}, null).ok === false, '缺 player 应被判为坏档');
  ok(S.migratePlayerSave({ player: 'x' }, null).ok === false, 'player 非对象应被判为坏档');
}

// ============ 5. 结构自愈 ============
section('story / season 结构自愈');
{
  const g = { player: { flags: {} } };
  S.migratePlayerSave(g, null);
  ok(g.story && Array.isArray(g.story.usedStoryIds), '缺失的 story.usedStoryIds 应被补齐');
  ok(g.season && Array.isArray(g.season.events), '缺失的 season.events 应被补齐');
  ok(Array.isArray(g.season.usedEventIds), 'season.usedEventIds 应为数组');
  ok(g.season.currentEventIndex === -1, 'season.currentEventIndex 应回落 -1');

  const g2 = { player: { flags: {} }, season: { events: 'bad', usedEventIds: null, currentEventIndex: NaN }, story: { usedStoryIds: 'bad' } };
  S.migratePlayerSave(g2, null);
  ok(Array.isArray(g2.season.events) && g2.season.events.length === 0, '坏 season.events 应被重置');
  ok(Array.isArray(g2.season.usedEventIds), '坏 season.usedEventIds 应被重置');
  ok(g2.season.currentEventIndex === -1, 'NaN currentEventIndex 应回落 -1');
  ok(Array.isArray(g2.story.usedStoryIds), '坏 story.usedStoryIds 应被重置');
}

// ============ 6. 默认表补齐 ============
section('默认表补齐');
{
  const p = { name: 'x' };
  S.normalizePlayerState(p);
  ok(p.suspension === 0 && p.injuryWeeks === 0, '停赛/伤停应补 0');
  ok(Array.isArray(p.achievements) && Array.isArray(p.tableHistory), '成就/积分榜履历应补空数组');
  ok(p.seasonTable === null, 'seasonTable 应补 null');
  ok(p.flags && typeof p.flags === 'object' && !Array.isArray(p.flags), 'flags 应补空对象');
  ok(p.attributes && typeof p.attributes === 'object', 'attributes 应补空对象');
  ok(p.form === 5 && p.morale === 7, '状态/士气应补默认值');
  ok(p.careerStage === 'u17', 'careerStage 应补默认值');
  ok(p.retired === false && p.isGK === false, '布尔字段应补 false');

  // 已有值不得被覆盖
  const q = { suspension: 3, form: 9, careerStage: 'starter', flags: { a: 1 }, achievements: ['x'] };
  S.normalizePlayerState(q);
  ok(q.suspension === 3 && q.form === 9 && q.careerStage === 'starter', '已有值不应被默认表覆盖');
  ok(q.flags.a === 1 && q.achievements.length === 1, '已有容器内容不应被清空');
}

// ============ 7. 数值字段有限性校准 ============
section('数值字段有限性校准');
{
  const p = { age: NaN, ovr: 'abc', marketValue: Infinity, salary: null, careerGoals: undefined, form: 'x' };
  S.normalizePlayerState(p);
  ok(Number.isFinite(p.age), 'age 的 NaN 应被校准');
  ok(Number.isFinite(p.ovr), 'ovr 的字符串应被校准');
  ok(Number.isFinite(p.marketValue), 'marketValue 的 Infinity 应被校准');
  ok(Number.isFinite(p.salary), 'salary 的 null 应被校准');
  ok(p.careerGoals === 0, 'careerGoals 缺失应补 0');
  ok(p.form === 5, 'form 坏值应回落默认 5');

  const q = { age: 24, ovr: 78, marketValue: 1234567 };
  S.normalizePlayerState(q);
  ok(q.age === 24 && q.ovr === 78 && q.marketValue === 1234567, '正常数值不应被改动');
}

// ============ 8. 容器类型修复 ============
section('容器类型修复');
{
  const p = { flags: [], recentEvents: 'x', achievements: {}, honors: null, attributes: [] };
  S.normalizePlayerState(p);
  ok(!Array.isArray(p.flags) && typeof p.flags === 'object', 'flags 为数组时应重置为对象');
  ok(typeof p.recentEvents === 'object' && !Array.isArray(p.recentEvents), 'recentEvents 坏值应重置');
  ok(Array.isArray(p.achievements), 'achievements 非数组应重置');
  ok(Array.isArray(p.honors), 'honors 的 null 应重置为数组');
  ok(!Array.isArray(p.attributes) && typeof p.attributes === 'object', 'attributes 为数组时应重置为对象');
}

// ============ 9. 教练存档读入守卫 ============
// 修复前：mode 非 coach 的档被原样接受，cmEnterGame 崩在 coach.retired 上（无 onerror，表现为点了没反应）
section('教练存档读入守卫（坏档 / 新版本拒绝）');
{
  ok(S.CM_SAVE_VERSION === 1, 'CM_SAVE_VERSION 应为 1');
  const put = raw => { localStorage._d = {}; localStorage.setItem('fcs_coach_save_1', raw); return S.cLoadGame(1); };

  ok(put('{}') === null, '空对象应被拒绝');
  ok(put('{"v":1,"world":{}}') === null, '缺 mode 应被拒绝');
  ok(put('{"v":1,"mode":"player","player":{"name":"x"}}') === null, '球员档应被拒绝');
  ok(put('[]') === null, '数组应被拒绝');
  ok(put('null') === null, 'null 应被拒绝');
  ok(put('{bad json') === null, '非法 JSON 应被拒绝');
  ok(put('{"v":99,"mode":"coach","world":{"year":2026,"nextId":0,"squads":{},"freeAgents":[]}}') === null, '未来版本应被拒绝');
  ok(put('') === null, '空串应被拒绝');

  // 旧档兼容：mode 正确但缺 world / coach，应由迁移层补全而非拒绝
  const legacy = put('{"v":1,"mode":"coach"}');
  ok(legacy !== null, 'mode=coach 的旧档应被接受');
  ok(legacy && legacy.world && legacy.world.squads, '缺 world 的旧档应被补全');
  ok(legacy && legacy.coach && legacy.coach.retired === false, '缺 coach 的旧档应被补全');

  // 无 v 字段的更早档不应被当成未来版本
  const noVer = put('{"mode":"coach"}');
  ok(noVer !== null, '缺 v 字段的旧档应被接受');
  ok(noVer && noVer.v === S.CM_SAVE_VERSION, '迁移后应把 v 提升到当前版本（否则版本守卫永远只做一半）');

  S.cmCreateGame({ team: '梅州客家', lgKey: 'CL1', rep: 40 }, '测试');
  ok(S.cgame.v === S.CM_SAVE_VERSION, '新建教练存档应写入当前版本号');
  ok(S.cgame.mode === 'coach', '新建教练存档 mode 应为 coach');
}

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
