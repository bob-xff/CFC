// V3 球员专训、实战和转会存档。可用 CFC_HTML 指向待测的独立 HTML。
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const html = fs.readFileSync(process.env.CFC_HTML || path.join(__dirname,'..','..','football-career-simulator.html'),'utf8');
const js = html.slice(html.indexOf('<script>')+8, html.lastIndexOf('</script>'));
const elements = new Map();
function element(){
  return {
    innerHTML:'',textContent:'',value:'',style:{},dataset:{},src:'',
    classList:{add(){},remove(){},toggle(){},contains(){return false}},
    querySelector:element,querySelectorAll(){return []},setAttribute(){},getAttribute(){return null},
    addEventListener(){},appendChild(){},focus(){},remove(){}
  };
}
const data = new Map();
const world = vm.createContext({
  document:{getElementById(id){ if(!elements.has(id))elements.set(id,element());return elements.get(id) },
    querySelector:element,querySelectorAll(){return []},createElement:element,
    documentElement:element(),body:element(),addEventListener(){}},
  localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)},
  window:{scrollTo(){}},navigator:{userAgent:'player-v3'},location:{reload(){}},
  setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},requestAnimationFrame(fn){fn()},console
});
vm.runInContext(js+String.raw`
;globalThis.api={
  get game(){return game},set game(value){game=value},
  get currentEvent(){return currentEvent},
  get offers(){return currentOffers},
  newGameState,generateStartingAttributes,generateSeasonEvents,generateSeasonProfile,calculateOVR,
  playerPlanKeys,playerPickPlan,playerPlanHTML,playerPlanStatusHTML,playerLockPlan,playerPlanChance,PLAYER_PLANS,
  migratePlayerSave,normalizePlayerState,resetSessionState,loadGame,saveGame,resumeStory,
  nextStep,showEvent,processChoice,showSeasonEnd,seasonSnapshot,closeSummary,
  showTransferWindow,renewContract,acceptTransfer,seekTransfer,enterFreeAgency
};
let testV3Seed=1081;
Math.random=()=>((testV3Seed=Math.imul(testV3Seed,1664525)+1013904223>>>0)/4294967296);
`,world);
const A=world.api;
function start(position='ST'){
  elements.clear();
  A.resetSessionState();
  const g=A.game=A.newGameState();
  g.saveSlot=1;
  Object.assign(g.player,{team:'上海海港',position,isGK:position==='GK',name:'训练测试',potential:85});
  A.generateStartingAttributes(2);
  A.calculateOVR();
  A.generateSeasonEvents();
  g.season.profile=A.generateSeasonProfile();
  return g;
}
function resume(){
  A.game=A.loadGame(1);
  assert.ok(A.migratePlayerSave(A.game,1).ok);
  A.normalizePlayerState(A.game.player);
  A.resetSessionState();
  elements.clear();
  A.resumeStory();
}
function play(index,choice){
  const s=A.game.season;
  s.currentEventIndex=s.events.findIndex(e=>e.eventId==='focus_'+index);
  A.showEvent('focus_'+index);
  assert.equal(A.loadGame(1).season.phase,'event');
  A.processChoice(choice);
  assert.equal(s.phase,'consequence');
  const snapshot=JSON.stringify(A.game);
  A.processChoice(choice);
  assert.equal(JSON.stringify(A.game),snapshot);
}
function end(){
  const s=A.game.season;
  s.currentEventIndex=s.events.length-1;
  A.showSeasonEnd();
  const snapshot=JSON.stringify(A.game);
  A.showSeasonEnd();
  assert.equal(JSON.stringify(A.game),snapshot);
}
let tested=0;
for(const pos of ['ST','LW','RW','CAM','CM','CDM','CB','LB','RB','GK']){
  for(let i=0;i<3;i++){
    const g=start(pos),p=g.player,s=g.season;
    const id=A.playerPlanKeys(p)[i];
    const [name,key,stat]=A.PLAYER_PLANS[id];
    const [cat,attr]=key.split('.');
    const skill=p.attributes[cat][attr];
    assert.ok(A.playerPlanHTML().includes(name));
    A.playerPickPlan(i);
    A.playerLockPlan();
    A.playerLockPlan();
    A.playerPickPlan((i+1)%3);
    assert.equal(s.focus.id,id);
    assert.equal(s.events.filter(e=>e.eventId?.startsWith('focus_')).length,2);
    s.focus.rolls=[0,0];
    const before=s.profile[stat];
    play(1,0);
    play(2,1);
    assert.equal(s.focus.points,3);
    assert.ok(A.playerPlanStatusHTML().includes('3 / 4'));
    end();
    assert.equal(p.attributes[cat][attr],skill+2);
    assert.equal(p.mastery[id],1);
    const chance=A.playerPlanChance(id);
    p.mastery[id]=0;
    assert.equal(A.playerPlanChance(id),chance-2);
    p.mastery[id]=1;
    assert.equal(s.seasonProfile[stat],before+1);
    if(p.isGK)assert.equal(p.careerGoals,0);
    A.closeSummary();
    assert.equal(g.player.season,2);
    assert.equal(g.season.focus,undefined);
    assert.equal(g.player.mastery[id],1);
    tested++;
  }
}
// 失误读档、锁定前后重复切换、赛季末奖励均不得重新判定。
{
  const g=start();
  A.playerPickPlan(0);
  A.playerLockPlan();
  g.season.focus.rolls=[.999,.999];
  play(1,0);
  resume();
  assert.equal(A.game.season.phase,'consequence');
  assert.equal(A.game.season.focus.points,0);
  assert.equal(A.game.player.form,4);
  play(2,1);
  end();
  resume();
  assert.equal(A.game.season.phase,'summary');
  assert.equal(A.game.season.focus.points,1);
  assert.equal(A.game.player.mastery.finish,undefined);
}
// 满属性、全季伤停、快进、旧版进行中均不凭空产生成长。
{
  const g=start('GK');
  g.player.injuryWeeks=99;
  A.playerLockPlan();
  g.season.focus.rolls=[0,0];
  play(1,0);play(2,0);end();
  const snap=A.seasonSnapshot();
  for(const k of ['apps','cleanSheets','saves','motm','rating'])assert.equal(snap[k],0);
  assert.equal(g.player.mastery.reflex,undefined);
}
{
  const g=start();
  g.player.attributes.SHO.finishing=99;
  A.playerLockPlan();
  play(1,1);play(2,1);end();
  assert.equal(g.player.attributes.SHO.finishing,99);
  assert.ok(g.season.focus.result.includes('未提升'));
}
{
  const g=start();
  A.playerLockPlan();
  end();
  assert.equal(g.player.mastery.finish,undefined);
  assert.equal(g.season.focus.points,0);
}
{
  const g=start();
  delete g.player.mastery;
  g.saveVersion=1;
  const s=g.season;
  s.currentEventIndex=s.events.findIndex(e=>e.type==='event');
  s.phase='transfer';
  const before=JSON.stringify(s.events);
  assert.ok(A.migratePlayerSave(g,null).ok);
  assert.equal(s.phase,'event');
  assert.equal(JSON.stringify(s.events),before);
  end();
  assert.equal(Object.keys(g.player.mastery).length,0);
}
// 报价、续约和自由市场选择应跨读档恢复，且签约后不能再签同一窗口。
for(const action of ['renew','join','free']){
  const g=start();
  Object.assign(g.player,{age:23,careerStage:'starter',ovr:75,contractYears:action==='free'?0:1});
  A.nextStep();
  if(action==='free')A.enterFreeAgency();
  else A.seekTransfer();
  const offers=JSON.stringify(A.offers);
  resume();
  assert.equal(JSON.stringify(A.offers),offers);
  if(action==='renew')A.renewContract();
  else A.acceptTransfer(0);
  const salary=A.game.player.salary;
  assert.equal(A.game.season.phase,'transfer_done');
  resume();
  assert.equal(A.game.season.phase,'transfer_done');
  A.renewContract();
  assert.equal(A.game.player.salary,salary);
}
{
  const g=start();
  A.playerLockPlan();
  delete g.season.focus.rolls;
  g.season.focus.points='error';
  A.migratePlayerSave(g,null);
  play(1,0);
  assert.equal(g.season.focus.points,0);
}
// 老存档已结算，但赛程/索引丢失时也必须能关闭总结。不得重复累计赛季数据。
for(const index of [-1,999]){
  const g=start();
  end();
  const apps=g.player.careerAppearances;
  g.saveVersion=1;
  g.season.currentEventIndex=index;
  g.season.events=[];
  A.saveGame(1);
  resume();
  assert.ok(elements.get('summary-content')?.innerHTML.includes('赛季总结'));
  assert.equal(A.game.player.careerAppearances,apps);
  A.closeSummary();
  A.closeSummary();
  assert.equal(A.game.player.age,17);
  assert.equal(A.game.player.season,2);
}
{
  const g=start();
  g.player.age=39;
  g.player.season=24;
  end();
  A.closeSummary();
  A.closeSummary();
  assert.equal(g.player.age,40);
  assert.equal(g.player.season,25);
  assert.equal(g.season.phase,'retirement');
  resume();
  assert.equal(A.game.player.age,40);
  assert.equal(A.game.season.phase,'retirement');
  assert.equal(elements.get('retire-continue').style.display,'none');
  A.closeSummary();
  world.continuePlaying();
  assert.equal(A.game.player.age,40);
  assert.equal(A.game.season.phase,'retirement');
  world.chooseRetire('retire');
  resume();
  assert.ok(A.game.player.retired);
  assert.equal(elements.get('retire-options').style.display,'none');
  A.closeSummary();
  assert.equal(A.game.player.age,40);
}
// 整段生涯走实际队列，确保大赛插队、转会及换季不吞掉专训事件。
for(const pos of ['ST','LW','RW','CAM','CM','CDM','CB','LB','RB','GK']){
  const g=start(pos);
  for(let season=1;season<=23;season++){
    const s=g.season;
    A.playerPickPlan(season%3);
    for(let step=0;step<100&&!s.endProcessed;step++){
      if(s.phase==='transfer'){
        if(g.player.contractYears<=1)A.renewContract();
        else world.stayAtClub();
      }else if(s.phase==='event'){
        A.processChoice(0);
      }else A.nextStep();
    }
    assert.equal(s.phase,'summary');
    assert.equal(s.usedEventIds.filter(id=>id.startsWith('focus_')).length,2);
    assert.ok(Number.isFinite(g.player.marketValue));
    assert.ok(Number.isFinite(g.player.ovr));
    if(pos==='GK')assert.equal(g.player.careerGoals,0);
    A.closeSummary();
  }
}
console.log('V3 球员专训通过 '+tested+' 组位置路线，读档、伤停、快进和转会回归通过。');
