// V3：以固定随机流实跑一个赛季，验证承诺、经营、旧档迁移与重放。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

function element() {
  return {
    style: {}, dataset: {}, value: '', classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    querySelector: element, querySelectorAll: () => [], appendChild() {}, setAttribute() {}, getAttribute() {},
    addEventListener() {}, removeEventListener() {}, focus() {}, blur() {}, remove() {}, click() {}
  };
}
global.document = {
  getElementById: element, querySelector: element, querySelectorAll: () => [], createElement: element,
  body: element(), documentElement: element(), addEventListener() {}
};
global.window = { scrollTo() {} };
global.localStorage = { data: {}, getItem(k) { return this.data[k] || null; },
  setItem(k,v) { this.data[k] = v; }, removeItem(k) { delete this.data[k]; } };
global.location = { reload() {} };
global.requestAnimationFrame = fn => fn();
let seed = 9027;
Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
const html = fs.readFileSync(path.resolve(__dirname, '../../football-career-simulator.html'), 'utf8');
vm.runInThisContext(html.slice(html.indexOf('<script>') + 8, html.lastIndexOf('</script>')));
let count = 0;
function ok(cond, label) { assert.ok(cond, label); count++; }
let accept;
showConfirm = (title, msg, callback) => { accept = callback; };
cmCreateGame({ team: '上海海港', lgKey: 'CSL', rep: 75 }, '主帅');
const original = JSON.stringify(cgame);
function restore(json = original) { cgame = cmMigrateSave(JSON.parse(json)); cmMatch = null; }

// 仅签约时写入选择，禁止双签，读档不重置承诺或伪造已经完成的目标。
ok(cmBoardHTML().includes('青春风暴'), '主页提供赛季提案');
cmBoardChoose('youth');
ok(!cgame.season.board.id, '签约须经确认');
accept();
cmBoardChoose('push');
accept();
ok(cgame.season.board.id === 'youth', '承诺不可重签');
cmSeasonEnd();
ok(!cgame.settlePhase, '赛季未完不能提前结算');
const signed = JSON.stringify(cgame);
restore();
cmBoardChoose('push');
restore();
accept();
ok(!cgame.season.board.id, '旧赛季确认框不能操作新档');
cgame.nt = {};
ok(!cmBoardHTML() && !cmBoardCanSign(), '国家队期间不受俱乐部承诺影响');
restore(signed);
ok(cgame.season.board.id === 'youth', '承诺随存档恢复');
const old = JSON.parse(original);
delete old.season.board;
old.season.table[old.club.team].p = 3;
restore(JSON.stringify(old));
ok(cgame.season.board.id === '' && !cmBoardCanSign(), '旧档免罚且不能逾期补签');
old.season.board = { id: '<img>', base: null, starts: 500, passed: true };
restore(JSON.stringify(old));
const b = cgame.season.board;
ok(b.id === '' && Number.isFinite(b.base) && b.starts === 3 && b.passed === null, '损坏字段修复');

// 保护转会流程，包括免签后因其他事件进入报价名单的球员。
restore();
const team = cgame.club.team;
const p = cmSquadOf(team).find(x => x.pos !== 'GK');
p.freeSignedYear = cgame.world.year;
p.listed = true;
cgame.season.offers = [{ pid: p.id, from: '梅州客家', fee: 400 }];
const before = cgame.club.budget;
cmAcceptOffer(0);
ok(p.team === team && before === cgame.club.budget && !cgame.season.offers.length, '免签保护最终成交时仍有效');
cmCompleteSigning(p,-100,p.wage);
ok(cgame.club.budget === before, '非法费用不入账');
p.listed = false;
cgame.club.wageBudget = cmWageTotal(team);
cgame.season.renewals = [{ pid:p.id, curWage:p.wage, askWage:p.wage+10, failCount:0, years:3 }];
cmRenewPlayer(0);
ok(cmWageRoom() === 0 && cgame.season.renewals[0].failCount === 0, '超薪资上限不能续约');
cmCloseWindow(true);
const closed = JSON.stringify(cgame.season.news);
cmCloseWindow(true);
ok(JSON.stringify(cgame.season.news) === closed, '关窗只触发一次');

restore(signed);
const s = cgame.season;
const row = s.table[team];
const payroll = CM_BOARD_PLANS.find(x => x.id === 'wage');
ok(!cmBoardTerms(payroll).met, '薪资目标以季初工资总额为基准');
const sq = cmSquadOf(team);
sq.forEach(x => { x.wage = Math.floor(x.wage * 0.9); x.age = 26; });
ok(cmBoardTerms(payroll).met, '降低薪资达标');
cmEnsureLineup();
cmSideSquad(team).slice(0,2).forEach(x => x.age = 21);
ok(cmSideSquad(team).length === 11, '本队比赛事件限定首发');
let n = 0;
while (!cmSeasonComplete() && ++n <= 100) {
  if (s.winOpen) cmCloseWindow(true);
  cmPlayNext();
  if (cmMatch.phase === 'event') cmEventChoice(1);
  cmQuickSim();
  cmMatchDone();
  cmMatchDone();
  cmPostClose();
}
ok(cmSeasonComplete(), '完成含杯赛的赛季');
ok(s.board.starts === row.p && row.p === 30, '同场多名 U21 只记一次，杯赛不计');
const rev = cgame.club.fin.rev;
cmUpdateTable(s.round - 1);
ok(row.p === 30 && rev > 0 && cgame.club.fin.rev === rev, '不会重记积分和收入');

// 固定名次和净胜球，在完全相同的世界中对照结算。
row.pts = 100; row.gf = 50; row.ga = 20;
cgame.coach.rep = 60;
s.finPromise = true;
const played = JSON.stringify(cgame);
function settle(id, fail) {
  restore(played);
  seed = 308;
  cgame.season.board.id = id;
  if (fail) cgame.season.table[team].ga = 55;
  cmSeasonEnd();
  const rep = cgame.coach.rep;
  cmSeasonEnd();
  ok(rep === cgame.coach.rep && cgame.coach.seasons === 1, '结算及奖励幂等');
  const passed = cgame.season.board.passed;
  const log = cgame.coach.log.at(-1).text;
  restore(JSON.stringify(cgame));
  ok(passed === cgame.season.board.passed, '结算读档保留结果');
  cmOffseasonWorld(false);
  const budget = cgame.club.budget;
  cmOffseasonWorld(false);
  ok(budget === cgame.club.budget, '休赛期预算幂等');
  cmNewSeason();
  ok(cgame.club.fin.rev === 0 && cgame.club.fin.sold === 0 && !cgame.season.board.id, '留任后收支和承诺均清零');
  return { rep, budget, passed, log };
}
const base = settle('');
const won = settle('youth');
ok(won.passed && won.rep === base.rep+4 && won.budget > base.budget && won.log.includes('兑现'), '青年路线成功，奖励进入履历和留任预算');
ok(cgame._pendingNews.some(t => t.includes('赞助对赌达成')), '赞助商按真实排名判定');
const lost = settle('push', true);
ok(!lost.passed && lost.rep === base.rep-4 && lost.log.includes('失约'), '冲刺路线失约，即使排名第一也扣声望');
const thrift = settle('wage');
ok(thrift.passed && thrift.rep === base.rep+2 && thrift.budget > base.budget && thrift.budget < won.budget, '节流路线风险与奖励较低');
restore(played);
cmSeasonEnd();
cmOffseasonWorld(false, false);
ok(!cgame._pendingNews.some(t => t.includes('董事会兑现')), '跳槽不能带走留任奖金');
restore(played);
cgame.season.table[team].pts = -1;
cmOffseasonWorld(false);
ok(cgame._pendingNews.some(t => t.includes('赞助对赌未达成')), '末位未达赞助目标');
restore(played);
cgame.club.debt = 100000;
cmOffseasonWorld(false);
ok(cgame.club.budget === 0 && cgame.club.debt > 0, '预算不足偿债时债务余额结转');
restore();
const offer = cgame.season.scout[0];
const target = cmPlayerById(offer.pid);
const club = cgame.club;
club.budget = 0;
ok(!cmOfferCost(offer,target).direct, '预算不足不能按原价签约');
cmBuy(offer.pid,1);
ok(offer.nego === 0, '预算不足时不浪费唯一一次还价');
const xi = [...club.lineup];
club.bench = [xi[0], target.id, xi[0]];
cmEnsureLineup();
ok(club.lineup.every((id,i)=>id === xi[i]), '替补修复保留首发顺序');
ok(club.bench.length > 0 && new Set(club.bench).size === club.bench.length &&
  club.bench.every(id=>!xi.includes(id) && cmPlayerById(id).team===team), '清除外队、重复和已经首发的替补');
cgame.season.mail = 'sponsor';
cmReadMail();
accept(); accept();
ok(club.budget === 150 && !cgame.season.mail, '赞助来信只结算一次');
cgame.season.mail = 'salary';
const reputation = cgame.coach.rep;
cmCloseWindow(true);
cmCloseWindow(true);
ok(cgame.coach.rep===reputation-1 && !cgame.season.mail, '未回复通牒只扣一次声望');
console.log('结果: ' + count + ' 通过, 0 失败');
