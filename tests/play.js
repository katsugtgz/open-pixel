// No game logic shortcuts. Observe the live scene, then play via browser input.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const launch = require('./launch');
const http = require('node:http');
const {once} = require('node:events');
const {createHash}=require('node:crypto');

function playFailure(status,message,observed){
  return Object.assign(new Error(message),{playStatus:status,observed});
}

function observe(probeName) {
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const canvas = document.getElementById('webglCanvas');
  const targets = {};
  const counts = {};
  const point = new THREE.Vector3();
  for(const mesh of interactables){
    const d = mesh.userData;
    const type = d.node?.type || d.kind;
    const index = counts[type] || 0;
    counts[type] = index+1;
    const obj = d[d.kind];
    const targetName=type+':'+index, diagnostic=probeName===targetName;
    const entry = targets[targetName] = {
      label:type==='fishing' ? fishingHint(obj.lagoon) : obj?.label || obj?.id, hp:obj?.hp, ready:obj?.ready,
      x:obj?.x, z:obj?.z
    };
    if(!canTarget(d)){if(diagnostic)entry.probe={reason:'inactive-target'};continue;}
    mesh.getWorldPosition(point).project(camera);
    if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1){
      if(diagnostic)entry.probe={reason:'outside-camera'};
      continue;
    }
    const cx=Math.round((1+point.x)*innerWidth/2), cy=Math.round((1-point.y)*innerHeight/2);
    const offsets=diagnostic?[[0,0],[-6,0],[6,0],[0,-6],[0,6],[-12,0],[12,0],[0,-12],[0,12],[-8,-8],[8,-8],[-8,8],[8,8]]:[[0,0]];
    const misses=diagnostic?[]:null;
    for(const [dx,dy] of offsets){
      const x=cx+dx,y=cy+dy,receiver=document.elementFromPoint(x,y);
      if(receiver!==canvas){
        misses?.push({x,y,reason:'outside-world-surface',receiver:receiver?.id||receiver?.tagName||null});
        continue;
      }
      ray.setFromCamera(ndc.set(x/innerWidth*2-1,1-y/innerHeight*2),camera);
      const hit=ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object;
      if(hit===mesh){entry.click=[x,y];break;}
      misses?.push({x,y,reason:hit?'different-world-target':'no-world-hit',
        receiver:hit?.userData?.node?.label||hit?.userData?.node?.type||hit?.userData?.kind||null});
    }
    if(diagnostic)entry.probe={reason:entry.click?'ray-confirmed':'no-confirmed-hit',center:[cx,cy],misses};
  }
  return {
    ...farmSnapshot(), visiting:journey.active || null, visitMessage:journey.active ? byId('visitLine').textContent : '',
    cottage:cottageRoom.active ? {station:cottageRoom.station,position:cottageRoom.position}:null,
    neighbourhood:journey.active ? {scene:journey.scene,position:journey.position}:null,
    favourite:journey.favourite || null,
    district:district.current ? {kind:district.current.kind,targets:Object.fromEntries(
      district.current.targets.map(({id})=>[id,district.project(id)]))}:null,
    harvestClock:outingClock?.button.textContent || (watchField ? byId('fieldHud').textContent : null),
    freight:economy.freight(state),
    season:economy.season(state.day),
    batch:byId('batchHud').hidden ? null : byId('batchHud').textContent,
    villageValid:economy.valid(state.village),
    market:!byId('villageModal').classList.contains('hidden')?{
      page:marketTab,text:byId('marketContent').innerText,note:byId('marketNote').innerText,
      choices:[...byId('marketBook').querySelectorAll('button:enabled')].filter(b=>b.offsetWidth)
        .map(b=>({label:b.innerText.trim(),...b.dataset}))
    }:null, gold:state.gold, wood:state.wood, ore:state.ore, day:state.day,
    harvested:state.harvested, level:state.cozyLevel, xp:state.cozyXp, weather:state.weather,
    order:orderCrop(), tool:state.selectedTool, player:[farmerObj.x,farmerObj.z],
    controls:state.wasdMode, hud:!document.body.classList.contains('zen-hud'),
    quests:state.claimedQuests, structures:state.customEntities, sound:state.soundOn,
    camera:byId('activeCamLabel').textContent, targets, messages:byId('toastContainer').innerText,
    visibleButtons:[...document.querySelectorAll('button')].filter(b=>b.offsetWidth && !b.disabled)
      .map(b=>b.id || b.dataset.tool || b.dataset.cam || b.innerText.trim()),
    perf:{...renderer.info.memory,draws:renderer.info.render.calls,triangles:renderer.info.render.triangles},
    graphicsLost:renderer.getContext().isContextLost()
  };
}

async function session(run, options={}) {
  const suite=path.parse(process.argv[1]).name;
  const dir=path.resolve(process.env.REPORT || path.join('test-results',suite+(options.mode?'-'+options.mode:'')));
  fs.mkdirSync(dir,{recursive:true});
  const viewport=options.viewport || {width:1200,height:800};
  const recordVideo=process.env.RECORD_VIDEO==='1' ? {dir,size:viewport} : undefined;
  const transport=options.transport||'file';
  assert(['file','http'].includes(transport));
  const settings={hasTouch:!!options.hasTouch,viewport,offline:transport==='file',recordVideo};
  const bundle=options.bundle || path.resolve(__dirname,'../public/index.html');
  const pause=Math.min(2000,Math.max(0,Number(process.env.ACTION_PAUSE_MS)||0));
  const timeline=[], attempts=[], stages=[], errors=[], actions=[];
  const epoch=performance.now();
  const manifest={version:1,suite,fixture:options.fixture||'fresh-browser-context',mode:options.mode||'legacy',
    harnessSha256:options.harnessSha256,buildLabel:options.buildLabel,
    node:process.version,viewport,transport,inputSurface:settings.hasTouch?'simulated-touch-capable':'desktop',
    uncovered:options.uncovered||[],boot:{status:'NOT_STARTED'},attempts,stages};
  const now=()=>Math.round(performance.now()-epoch);
  const write=(name,obj)=>fs.writeFileSync(path.join(dir,name),JSON.stringify(obj,null,2)+'\n');
  const evidence=!!options.mode;
  let browser,page,host,bootStep='read-bundle',stageName='boot';
  const snapshot=()=>page.evaluate(observe);
  const bundleDigest=()=>createHash('sha256').update(fs.readFileSync(bundle)).digest('hex');
  const requirePinnedBundle=()=>{
    if(!evidence)return;
    let hash;
    try{hash=bundleDigest();}
    catch(e){throw playFailure('FIXTURE','Pinned bundle disappeared during the run',{code:e.code});}
    if(hash!==manifest.bundleSha256)throw playFailure('FIXTURE','Pinned bundle changed during the run',{expected:manifest.bundleSha256,actual:hash});
  };
  const summary=s=>({day:s.day,player:s.player,camera:s.camera,mode:s.controls,tool:s.tool,
    gold:s.gold,wood:s.wood,ore:s.ore,energy:s.village.energy,restAt:s.village.restAt,field:s.field,
    openButtons:s.visibleButtons,graphicsLost:s.graphicsLost});
  const readInputs=()=>page.evaluate(()=>window.__skyPlayWitness?.events||[]);
  const ready=async()=>page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0 && !renderer.getContext().isContextLost(),null,{timeout:12000});
  const idle=()=>page.waitForFunction(()=>!farmerObj.walking && !farmerObj.acting && !queuedWalk && !pendingPlots.length && !journey.walking && !cottageRoom.walking && !gsap.getTweensOf(camState).length && (byId('cloudrootLiftCurtain')?.hidden ?? true),null,{timeout:30000});
  const shot=name=>page.screenshot({path:path.join(dir,path.basename(name)+'.png'),timeout:7500});
  async function inputClick(selector){
    const locator=page.locator(selector);
    if(evidence){
      const count=await locator.count();
      if(count>1)throw playFailure('FIXTURE','Ambiguous control locator: '+selector,{count});
      if(count===0 || !await locator.isVisible())throw playFailure('UNREACHED','Control absent or hidden at this stage: '+selector,{count});
    }
    if(options.hasTouch&&options.mode==='touch')await locator.tap();
    else await locator.click();
  }
  const inputHit=point=>options.hasTouch&&options.mode==='touch'?page.touchscreen.tap(...point):page.mouse.click(...point);
  function confirm(actual,expected,message){
    try {assert.deepEqual(actual,expected,message);}
    catch{throw playFailure('PRODUCT_POSTCONDITION',message,{expected,actual});}
  }
  async function stage(name,intent,fn,{requiresInput=true}={}){
    if(stageName||!name||stages.some(s=>s.name===name))throw playFailure('FIXTURE','Use one unique non-nested stage name: '+name);
    stageName=name;
    const item={name,intent,beginAction:actions.length,began:now(),before:summary(await snapshot())};
    stages.push(item);
    try{
      const result=await fn();
      item.after=summary(await snapshot());
      const count=attempts.slice(item.beginAction).flatMap(a=>a.inputs||[]).filter(i=>i.trusted).length;
      if(evidence&&requiresInput&&count===0)throw playFailure('UNREACHED','No trusted button/point/key action was observed for '+name);
      item.status='PASS';
      return result;
    }catch(e){
      if(e.playStatus==='PRODUCT_POSTCONDITION'&&!attempts.slice(item.beginAction).some(a=>a.inputs?.some(i=>i.trusted)))
        e.playStatus='UNREACHED';
      item.status=e.playStatus||'UNCLASSIFIED';item.error=e.message;item.observed=e.observed;throw e;
    }finally{
      item.endAction=actions.length;item.ended=now();
      if(item.status!=='PASS')manifest.failedStage=name;
      stageName=null;
    }
  }
  async function target(name){
    let t=(await snapshot()).targets[name];
    if(t&&!t.click&&options.diagnostic)t=(await page.evaluate(observe,name)).targets[name];
    if(!t)throw playFailure('FIXTURE','Unknown target in the current catalog: '+name,{name});
    if(!t.click)throw playFailure('UNREACHED','Target exists but no real input can reach it: '+name,{name,...t});
    return t.click;
  }
  async function act(action){
    if (pause) await page.waitForTimeout(pause);
    const began=Math.round(performance.now()-epoch);
    actions.push(action);
    const [verb,arg,extra]=action;
    const currentWitness=evidence?await page.evaluate(()=>window.__skyPlayWitness?.documentId):null;
    const inputStart=evidence?(await readInputs()).length:0;
    const attempt={seq:actions.length,stage:stageName||'legacy',action,began};
    if(evidence)attempts.push(attempt);
    try{
    switch(verb){
      case 'approach': {
        const point=(await snapshot()).district?.targets[arg];
        if(!point)throw playFailure('FIXTURE','Unknown district target: '+arg,{name:arg});
        if(!point.visible)throw playFailure('UNREACHED','District target out of view: '+arg,{name:arg,...point});
        attempt.point=[point.x,point.y];await inputHit(attempt.point);
        break;
      }
      case 'camera':
        if(!await page.isVisible('#camBarPanel')) await inputClick('#btnToggleCamBar');
        await inputClick('[data-cam="'+arg+'"]');
        break;
      case 'tool':
        if(await page.isVisible('#foldBelt[aria-expanded=false]')) await inputClick('#foldBelt');
        await inputClick('[data-hotbar-cat="'+(arg.startsWith('seed_')?'seeds':'tools')+'"]');
        await inputClick('[data-tool="'+arg+'"]');
        break;
      case 'fish': {
        assert(/^fishing:[01]$/.test(arg),'Select fishing:0 or fishing:1');
        const before = await snapshot();
        const count = v => ['trout','squid','koi'].reduce((sum,k)=>sum+(v.bag[k]||0)+(v.chest[k]||0),0);
        attempt.point=await target(arg);await inputHit(attempt.point);
        await page.waitForFunction(()=>activeCast?.phase==='bite',null,{timeout:30000});
        // The bite window is time bound: input before a potentially slow screenshot.
        await page.keyboard.press('Space');
        await shot('reel-input');
        await idle();
        const after = await snapshot();
        assert.equal(count(after.village),count(before.village)+1);
        assert.equal(100*(after.level-before.level)+after.xp-before.xp,24,'Missed timed reel');
        break;
      }
      case 'burst': {
        assert(Array.isArray(arg) && arg.length && arg.length <= 6,'Use one to six plot targets');
        const {targets} = await snapshot();
        for (const id of arg) {
          assert(/^plot:\d+$/.test(id) && targets[id]?.click,'Cannot tap '+id);
          await inputHit(targets[id].click);
        }
        break;
      }
      case 'hit': attempt.point=await target(arg);await inputHit(attempt.point);break;
      case 'drag': {
        const a=await target(arg), b=await target(extra);
        await page.mouse.move(...a); await page.mouse.down();
        await page.mouse.move(...b,{steps:16}); await page.mouse.up(); break;
      }
      case 'choose': await page.selectOption(arg,extra); break;
      case 'fill': await page.fill(arg,extra); break;
      case "click": if(evidence)await inputClick(arg);else await page.click(arg,{timeout:20000}); break;
      case 'mouse': await page.mouse.click(arg,extra); break;
      case 'key': await page.keyboard.press(arg,{delay:extra||0}); break;
      case 'wait': await page.waitForTimeout(arg); break;
      case 'wait-ripe': {
        assert(Number.isInteger(arg) && arg>=0 && arg<25,'Choose an existing plot');
        await page.waitForFunction(i=>plots[i].status==='ripe',arg,{timeout:190000});
        break;
      }
      case 'reload': requirePinnedBundle(); await page.reload(); await ready(); break;
      case 'screen': await shot(arg||'current'); break;
      case 'resize': await page.setViewportSize({width:arg,height:extra}); break;
      case 'expect': {
        const actual=arg.split('.').reduce((o,k)=>o?.[k],await snapshot());
        assert.deepEqual(actual,extra,'Expected '+arg+' = '+JSON.stringify(extra)+', got '+JSON.stringify(actual));
        break;
      }
      case 'state': break;
      default: throw playFailure('FIXTURE','Unknown command '+verb);
    }
    await idle();
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    await idle();
    const s=await snapshot();
    assert.deepEqual(errors,[]);
    timeline.push({began,ended:Math.round(performance.now()-epoch),action,day:s.day,
      place:s.visiting || s.market?.page || (s.cottage ? 'cottage' : s.camera),
      gold:s.gold,energy:s.village.energy,bag:s.village.bag,harvestClock:s.harvestClock,
      ripe:s.field.flatMap((p,i)=>p.status==='ripe'?[i]:[])});
    assert(s.villageValid,'Invalid economy after '+JSON.stringify(action));
    assert(!s.graphicsLost && s.perf.draws>0);
    assert(s.field.length===25 && s.gold>=0 && s.ore>=0 && s.wood>=0 && s.player.every(Number.isFinite));
    attempt.status='COMPLETED';
    if(evidence)attempt.receipt=summary(s);
    return s;
    }catch(e){
      attempt.status=e.playStatus||'UNCLASSIFIED';attempt.error=e.message;attempt.observed=e.observed;
      throw e;
    }finally{
      attempt.ended=now();
      if(evidence){
        const id=await page.evaluate(()=>window.__skyPlayWitness?.documentId).catch(()=>null);
        attempt.inputs=(await readInputs().catch(()=>[])).slice(id===currentWitness?inputStart:0);
      }
    }
  }
  try {
    manifest.bundleSha256=bundleDigest();
    if(options.bundleSha&&options.bundleSha!==manifest.bundleSha256)throw playFailure('FIXTURE','Selected bundle does not match the requested SHA-256');
    let gameUrl=pathToFileURL(bundle).href;
    if(transport==='http'){
      bootStep='serve-pinned-bundle';
      const bytes=fs.readFileSync(bundle);
      assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.bundleSha256);
      host=http.createServer((req,res)=>{
        if(req.method==='GET'&&req.url==='/game/'){
          res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Content-Length':bytes.length,'Cache-Control':'no-store'});
          res.end(bytes);
        }else if(req.url==='/favicon.ico'){res.writeHead(204);res.end();}
        else {res.writeHead(404);res.end();}
      });
      host.listen(0,'127.0.0.1');await once(host,'listening');
      gameUrl='http://127.0.0.1:'+host.address().port+'/game/';
    }
    manifest.origin=new URL(gameUrl).origin;
    bootStep='launch-browser';browser=await launch(options.launch);
    manifest.chromium=browser.version();
    bootStep='fresh-browser-context';
    const context=options.multiPage?await browser.newContext(settings):null;
    page=context?await context.newPage():await browser.newPage(settings);
    if(transport==='http')await page.route('**/*',route=>new URL(route.request().url()).origin===manifest.origin?route.continue():route.abort());
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.stack));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,500))});
    page.on('requestfailed',r=>errors.push('Failed request '+r.url().slice(0,140)));
    if(evidence)await page.addInitScript(()=>{
      const events=[];
      let storageKeys=null;
      try{storageKeys=localStorage.length;}catch{}
      window.__skyPlayWitness={events,storageKeys,documentId:performance.timeOrigin};
      for(const type of ['pointerdown','pointerup','click','keydown','keyup'])document.addEventListener(type,e=>{
        const node=e.target;
        events.push({type,key:e.key,pointer:e.pointerType,trusted:e.isTrusted,
          receiver:node.id||node.closest?.('[data-tool],[data-cam],[data-reserve-way],button')?.outerHTML.split('>')[0].slice(0,140)||node.tagName,
          x:e.clientX,y:e.clientY});
      },{capture:true,passive:true});
    });
    bootStep='open-bundle';await page.goto(gameUrl);
    bootStep='game-ready';await ready();
    if(evidence){
      const witness=await page.evaluate(()=>window.__skyPlayWitness.storageKeys);
      if(witness!==0)throw playFailure('FIXTURE','Fresh-run startup storage is not demonstrably empty',{storageKeys:witness});
      manifest.boot.storageKeysBeforeGame=witness;
      manifest.boot.initial=summary(await snapshot());
    }
    manifest.boot.status='PASS';stageName=null;
    await run({act,page,shot,snapshot,dir,stage,confirm});
    assert.deepEqual(errors,[]);
    requirePinnedBundle();
    manifest.status='PASS';
  } catch(e){
    const classification=e.playStatus||(manifest.boot.status==='PASS'?'UNCLASSIFIED':'FIXTURE');
    manifest.status=classification;
    manifest.failedStage ||= stageName||'unspecified';
    if(manifest.boot.status!=='PASS')Object.assign(manifest.boot,{status:classification,step:bootStep});
    let screenshot=null,screenshotError;
    if(page){
      try{await shot('failure');screenshot='failure.png';}
      catch(err){screenshotError=err.message;}
    }
    const state=page ? await snapshot().catch(()=>null) : null;
    write('failure.json',{error:e.stack,classification,stage:manifest.failedStage,fixture:manifest.fixture,
      bundleSha256:manifest.bundleSha256,observed:e.observed,screenshot,screenshotError,
      errors,actions,state});
    console.error('Failed after',actions.at(-1),errors,dir);
    throw e;
  } finally {
    write('actions.json',actions);
    write('timeline.json',timeline);
    if(evidence)write('run.json',manifest);
    try {
      if (recordVideo&&page) {
        const video=page.video();
        await page.context().close();
        await video.saveAs(path.join(dir,'playthrough.webm'));
        await video.delete();
      }
    } finally {
      try {await browser?.close();}
      finally {if(host)await new Promise((resolve,reject)=>host.close(error=>error?reject(error):resolve()));}
    }
  }
}
module.exports={session};
if(require.main===module) session(async({act})=>{
  if(process.argv[2]){
    const replay=JSON.parse(fs.readFileSync(process.argv[2]));
    for(const a of replay.actions || replay) console.log(JSON.stringify(await act(a)));
  } else {
    const lines=readline.createInterface({input:process.stdin});
    for await(const line of lines) if(line.trim()) console.log(JSON.stringify(await act(JSON.parse(line))));
  }
}).catch(e=>{console.error(e);process.exitCode=1});
