// 使用真实游戏脚本、内存存储与最小 DOM，验证双模式选档、返回、失败恢复和邀约重放。
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function element(id = '') {
  const classes = new Set();
  const children = [];
  let html = '';
  return {
    id, style: {}, dataset: {}, children, textContent: '', value: '',
    get innerHTML() { return html; },
    set innerHTML(value) { html = value; children.length = 0; },
    classList: {
      add: (...names) => names.forEach(c => classes.add(c)),
      remove: (...names) => names.forEach(c => classes.delete(c)),
      contains: c => classes.has(c),
      toggle(c, v = !classes.has(c)) { if (v) classes.add(c); else classes.delete(c); return v; }
    },
    appendChild(child) { children.push(child); },
    querySelector() { return element(); }, querySelectorAll() { return []; },
    setAttribute() {}, getAttribute() { return null; }, focus() {}, remove() {},
    addEventListener() {}, click() { this.onclick?.({stopPropagation() {}}); }
  };
}
const nodes = new Map();
function el(id) {
  if (!nodes.has(id)) nodes.set(id, element(id));
  return nodes.get(id);
}
const screens = () => [...nodes.values()].filter(n => n.id.endsWith('-screen'));
const document = {
  body: element(), documentElement: element(), getElementById: el,
  querySelector: sel => sel === '.screen.active' ? screens().find(n => n.classList.contains('active')) : el(sel),
  querySelectorAll: sel => sel === '.screen' ? screens() : [],
  addEventListener() {}, createElement: () => element()
};
const store = new Map();
const localStorage = {
  full: false, writes: 0,
  setItem(k, v) {
    if (this.full) throw new Error('QuotaExceededError');
    store.set(k, v);
    this.writes++;
  },
  removeItem: k => store.delete(k), getItem: k => store.get(k) ?? null
};
let count = 0;
const check = (condition, msg) => { assert.ok(condition, msg); count++; };
const slot = n => el('save-slots-container').children[n - 1];
const context = vm.createContext({
  console, document, localStorage, check, el, slot,
  window: {scrollTo() {}, Capacitor: null}, navigator: {userAgent: 'save-test'},
  setTimeout() {}, requestAnimationFrame: cb => cb()
});
const source = fs.readFileSync(path.join(__dirname, '..', '..', 'football-career-simulator.html'), 'utf8');
vm.runInContext(source.slice(source.indexOf('<script>') + 8, source.lastIndexOf('</script>')), context);
vm.runInContext(`
let seed = 37;
Math.random = () => ((seed = Math.imul(seed,1664525)+1013904223>>>0) / 4294967296);
let accepted = 0, cancelled = 0;
showConfirm('A','',()=>accepted++,()=>cancelled++);
handleGameBack();closeConfirm();
check(!accepted && cancelled===1 && !el('confirm-yes-btn').onclick,'返回只取消一次，并清理确认回调');
showConfirm('B','',()=>{accepted++;showConfirm('C','',null,()=>cancelled++)},()=>cancelled++);
el('confirm-yes-btn').click();
check(accepted===1 && cancelled===1 && isScreenActive('confirm-overlay'),'回调可以开启下一次确认');
closeConfirm();
check(cancelled===2,'确认不会同时触发取消');
showScreen('start-screen');
for(const mode of ['coach','player']){
  showLoadScreen(false,mode);handleGameBack();
  check(isScreenActive('start-screen'),'首页读档后返回首页 '+mode);
}
cmOpenFromMenu();showLoadScreen(false,'coach');handleGameBack();
check(isScreenActive('coach-create-screen'),'建档页读档后返回建档页');
handleGameBack();
check(isScreenActive('start-screen'),'教练建档首步可返回首页');
showScreen('create-screen');
el('player-name').value='测试球员';selectedPosition='ST';
el('player-height').value='175';el('player-weight').value='68';
el('player-academy').value=ACADEMY_CLUBS[0];
createPlayer();
localStorage.full=true;
slot(1).click();
check(!game.saveSlot && isScreenActive('load-screen'),'新建球员写入失败保留选档页');
localStorage.full=false;
slot(1).click();
check(game.saveSlot===1 && isScreenActive('game-screen'),'重试成功进入生涯');
localStorage.full=true;
check(!saveGame(2) && game.saveSlot===1,'写入失败不改变已绑定槽位');
menuSaveAndExit();
check(game && isScreenActive('game-screen'),'保存退出失败保留球员会话');
localStorage.full=false;
menuSaveAndExit();
check(!game && isScreenActive('start-screen'),'球员保存退出成功');
const original=localStorage.getItem('fcs_save_1');
localStorage.setItem('fcs_save_2',original);
showLoadScreen(false,'player');slot(2).click();
check(game.saveSlot===2,'当前选中槽位优先于存档中的历史槽号');
game.player.name='二号球员';autoSave();
check(loadGame(2).player.name==='二号球员' && localStorage.getItem('fcs_save_1')===original,'自动存档不会覆盖原槽');
showManageSaves();slot(2).children[0].children[0].click();el('confirm-yes-btn').click();handleGameBack();
autoSave();
check(!game.saveSlot && !loadGame(2) && isScreenActive('game-screen'),'删除当前档后不会自动重建');
localStorage.setItem('fcs_save_3','invalid');
menuSaveAndExit();slot(3).click();
check(isScreenActive('confirm-overlay'),'损坏槽位不能免确认覆盖');
closeConfirm();slot(2).click();
check(!game && loadGame(2).player.name==='二号球员','无槽球员首次保存并退出');

cmCreateGame({team:LEAGUES.CL1.teams[0],lgKey:'CL1',rep:40},'测试教练');
if(isScreenActive('confirm-overlay'))closeConfirm();
handleGameBack();
check(!cgame.slot && isScreenActive('coach-screen'),'教练可暂不保存');
manualSave();
check(isScreenActive('load-screen') && !isScreenActive('cm-menu-overlay'),'快捷保存不打开菜单遮挡选档页');
handleGameBack();cmMenuSaveExit();
check(cgame && isScreenActive('load-screen'),'无槽教练退出时先保存');
localStorage.full=true;slot(1).click();
check(!cgame.slot && isScreenActive('load-screen'),'教练写入失败保留选档页');
localStorage.full=false;slot(1).click();
check(!cgame && isScreenActive('start-screen'),'选槽成功后才退出教练生涯');
const writesBefore=localStorage.writes;
showLoadScreen(false,'coach');slot(1).click();cmSwitchTab('history');
check(localStorage.writes===writesBefore,'读教练档和导航不改写存储');
localStorage.full=true;cmMenuSaveExit();
check(cgame && cgame.slot===1 && isScreenActive('coach-screen'),'教练退出写入失败保留现有会话');
localStorage.full=false;
cmMatch={phase:'pre'};manualSave();
check(localStorage.writes===writesBefore,'比赛中不可快捷保存');
cmMatch=null;cmOfferStay();cmOfferJoin(0);cmOfferWait();
check(cgame.world.year===2026,'非邀约阶段不触发休赛期');
cmPlayNext();
if(cmMatch.phase==='event')cmEventChoice(0);
cmStartLive();
const halftime=cmMatch;
cmPlayNext();cmQuickSim();cmMatchAbort();
check(cmMatch===halftime && cmMatch.phase==='ht','半场期间无法重开或跳过当前比赛');
cmLiveChoice(0);cmLiveChoice(1);cmMatchDone();
const settled=JSON.stringify(cgame.coach.stats);
cmQuickSim();cmMatchDone();
check(cmMatch.phase==='post' && JSON.stringify(cgame.coach.stats)===settled,'确认终场后快速模拟不会重掷赛果或重复结算');
cmPostClose();
cmMatch={phase:'settle'};cgame.settleData={sacked:false};
cmSettleNext();
const offers=JSON.stringify(cmMatch.offers);
cmMatch=null;cgame=cLoadGame(1);cmEnterGame();
check(cmMatch.phase==='offers' && JSON.stringify(cmMatch.offers)===offers,'执教邀约读档重放不刷新');
cgame.jobOffers=[null];cmMigrateSave(cgame);
check(cgame.jobOffers===null,'迁移时丢弃损坏的邀约，避免进入休赛期崩溃');
cgame.coach.rep=90;cmNTAccept();
check(cgame.nt && !cmMatch,'接手国足，关闭俱乐部邀约浮层');
cmNTVerdict();
check(cgame.nt && !cmMatch,'国足周期未结束时不能提前结算');
cgame.nt.idx=cgame.nt.matches.length;
for(const m of cgame.nt.matches){m.played=true;m.hg=1;m.ag=0}
cAutoSave();cgame=cLoadGame(1);cmEnterGame();cmNTVerdict();
check(cmMatch.phase==='offers' && isScreenActive('cm-match-overlay'),'末场国足比赛后读档，周期考核重新打开休赛期浮层');
const priorWrites=localStorage.writes;
cmOfferStay();cmOfferStay();
check(localStorage.writes===priorWrites+1 && !cLoadGame(1).settlePhase && cgame.world.year===2027,'新赛季就绪且清理上季邀约后仅存一次');
cDeleteSave(1);cAutoSave();
check(!cgame.slot && !cLoadGame(1) && loadGame(1).player.name==='测试球员','删除教练档后不会复活或影响同号球员档');
`, context);
console.log(count + ' 通过, 0 失败');
