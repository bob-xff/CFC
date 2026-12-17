// 用临时浏览器配置验证两个生涯，不访问用户日常浏览器的存储。
const {launch}=require('puppeteer-core');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const target=pathToFileURL(path.resolve(__dirname,'../../football-career-simulator.html')).href;
const out=process.env.CFC_SCREENSHOTS;
async function test(browser,width,height){
  const ctx=await browser.createBrowserContext();
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(String(e)));
  await p.setViewport({width,height,hasTouch:width<800,isMobile:width<800});
  const click=async selector=>{
    const el=await p.waitForSelector(selector,{visible:true});
    await el.evaluate(e=>e.scrollIntoView({block:'center'}));
    await new Promise(r=>setTimeout(r,125));
    if(width<800)await el.tap();else await el.click();
  };
  const check=async name=>{
    await new Promise(r=>setTimeout(r,325));
    const overflow=await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('.screen.active,.view.active,.stage,.cm-view.on,.modal-overlay.active .modal-content,.create-form,.desk,.plans,.career')].filter(n=>n.clientWidth&&n.scrollWidth>n.clientWidth+2).map(n=>n.id||n.className||n.tagName));
    if(out)await p.screenshot({path:path.join(out,width+'-'+name+'.png')});
    assert.deepEqual(overflow,[],name+' 容器溢出 '+overflow.join(','));
    assert.deepEqual(errors,[],name+' 页面错误 '+errors.join(','));
  };
  try{
    await p.goto(target);
    await p.waitForSelector('#start-screen.active');
    await check('home');
    await click('.player .begin');
    await p.type('#player-name','LIN');
    await click('#wiz-next');
    await click('[data-pos=GK]');
    await click('#wiz-next');
    await check('academy');
    await click('.create-btn');
    await click('.save-slot');
    await click('.pf-options button:nth-child(2)');
    await check('training');
    assert.equal(await p.evaluate(()=>game.player.position),'GK');
    await click('#view-story .continue-btn');
    await check('event');
    await click('#view-story .choice-btn');
    await check('result');
    await click('.save-icon-btn');
    await click('[onclick="menuSaveAndExit()"]');
    await click('.coach .begin');
    await p.type('#cm-coach-name','LI');
    await click('[onclick="cmWizToOffers()"]');
    await check('offers');
    await click('#cm-offer-list .cm-offer');
    await click('.save-slot');
    await check('office');
    await click('.plans button');
    await click('.cm-board summary');
    await click('.board-plan');
    await click('#confirm-yes-btn');
    assert.ok(await p.evaluate(()=>cgame.season.board.id&&cgame.tactics.strategy==='press'));
    await click('.next-game .cm-btn');
    if(await p.$('[onclick^="cmEventChoice"]'))await click('[onclick^="cmEventChoice"]');
    await check('pregame');
    await click('[onclick="cmStartLive()"]');
    await check('halftime');
    await click('[onclick^="cmLiveChoice"]');
    await click('[onclick="cmMatchDone()"]');
    await check('postgame');
    await click('[onclick="cmPostClose()"]');
    const round=await p.evaluate(()=>cgame.season.round);
    assert.ok(round>0);
    for(const tab of ['squad','tactics','transfer','youth','league','history','home']){
      await click('[data-tab="'+tab+'"]');
      if(tab==='tactics'){
        const old=await p.evaluate(()=>cgame.club.lineup[0]);
        await click('.cm-tok');
        await click('.cm-bench-p[onclick]');
        assert.notEqual(await p.evaluate(()=>cgame.club.lineup[0]),old);
        await click('.cm-tok');
        await click('.cm-bench-p[onclick]');
        assert.equal(await p.evaluate(()=>cgame.club.lineup[0]),old);
      }
      await check(tab==='home'?'matchday':tab);
    }
    await click('.cm-iconbtn');
    await click('[onclick="cmMenuSaveExit()"]');
    await p.reload();
    await p.waitForSelector('#start-screen.active');
    await click('.utilities button');
    await click('.coach .resume');
    await check('coach-slots');
    await click('.save-slot-info');
    await check('light-coach');
    assert.equal(await p.evaluate(()=>cgame.season.round),round);
    await click('.cm-iconbtn');
    await click('[onclick="cmMenuSaveExit()"]');
    await click('.player .resume');
    await click('.save-slot-info');
    await check('light-player');
    assert.equal(await p.evaluate(()=>game.season.phase),'consequence');
    for(const view of ['growth','stats','honors','achievements','log','story']){
      await click('[data-view="'+view+'"]');
      await check(view);
    }
    console.log(width+'x'+height+' 两种生涯建档、选择、半场指挥、结算、保存及刷新后读档通过');
  }catch(e){
    if(out)await p.screenshot({path:path.join(out,width+'-error.png')});
    console.error(width,e,errors);
    process.exitCode=1;
  }finally{await ctx.close()}
}
(async()=>{
  if(out)fs.mkdirSync(out,{recursive:true});
  const browser=await launch({executablePath:process.env.CHROME_PATH,headless:true});
  try{
    await Promise.all([[1440,900],[390,844],[320,640],[844,390]].map(v=>test(browser,...v)));
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
