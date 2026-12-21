// No game logic shortcuts. Observe the live scene, then play via browser input.
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const readline = require('node:readline');
const assert = require('node:assert/strict');
const launch = require('./launch');

function observe() {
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
    const entry = targets[type+':'+index] = {
      label:type==='fishing' ? fishingHint(obj.lagoon) : obj?.label || obj?.id, hp:obj?.hp, ready:obj?.ready,
      x:obj?.x, z:obj?.z
    };
    if(!canTarget(d)) continue;
    mesh.getWorldPosition(point).project(camera);
    if(Math.max(Math.abs(point.x),Math.abs(point.y),Math.abs(point.z))>1) continue;
    const x=Math.round((1+point.x)*innerWidth/2), y=Math.round((1-point.y)*innerHeight/2);
    if(document.elementFromPoint(x,y)!==canvas) continue;
    ray.setFromCamera(ndc.set(x/innerWidth*2-1,1-y/innerHeight*2),camera);
    if(ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object===mesh)
      entry.click=[x,y];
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
  const browser=await launch(options.launch);
  const suite=path.parse(process.argv[1]).name;
  const dir=path.resolve(process.env.REPORT || path.join('test-results',suite));
  fs.mkdirSync(dir,{recursive:true});
  const viewport=options.viewport || {width:1200,height:800};
  const recordVideo=process.env.RECORD_VIDEO==='1' ? {dir,size:viewport} : undefined;
  const settings={hasTouch:!!options.hasTouch,viewport,offline:true,recordVideo};
  const context=options.multiPage?await browser.newContext(settings):null;
  const page=context?await context.newPage():await browser.newPage(settings);
  const pause=Math.min(2000,Math.max(0,Number(process.env.ACTION_PAUSE_MS)||0));
  const timeline=[];
  const epoch=performance.now();
  page.setDefaultTimeout(10000);
  const errors=[], actions=[];
  page.on('pageerror',e=>errors.push(e.stack));
  page.on('console',m=>{if(m.type()==='error') errors.push(m.text().slice(0,500))});
  page.on('requestfailed',r=>errors.push('Failed request '+r.url().slice(0,140)));
  const ready=async()=>page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
  const snapshot=()=>page.evaluate(observe);
  const idle=()=>page.waitForFunction(()=>!farmerObj.walking && !farmerObj.acting && !queuedWalk && !pendingPlots.length && !journey.walking && !cottageRoom.walking && !gsap.getTweensOf(camState).length,null,{timeout:30000});
  const shot=name=>page.screenshot({path:path.join(dir,path.basename(name)+'.png')});
  async function target(name){
    const t=(await snapshot()).targets[name];
    assert(t?.click,'Target not clickable from here: '+name+' '+JSON.stringify(t));
    return t.click;
  }
  async function act(action){
    if (pause) await page.waitForTimeout(pause);
    const began=Math.round(performance.now()-epoch);
    actions.push(action);
    const [verb,arg,extra]=action;
    switch(verb){
      case 'approach': {
        const point=(await snapshot()).district?.targets[arg];
        assert(point?.visible,'District target out of view: '+arg);
        await page.mouse.click(point.x,point.y);
        break;
      }
      case 'camera':
        if(!await page.isVisible('#camBarPanel')) await page.click('#btnToggleCamBar');
        await page.click('[data-cam="'+arg+'"]');
        break;
      case 'tool':
        if(await page.isVisible('#foldBelt[aria-expanded=false]')) await page.click('#foldBelt');
        await page.click('[data-hotbar-cat="'+(arg.startsWith('seed_')?'seeds':'tools')+'"]');
        await page.click('[data-tool="'+arg+'"]');
        break;
      case 'fish': {
        assert(/^fishing:[01]$/.test(arg),'Select fishing:0 or fishing:1');
        const before = await snapshot();
        const count = v => ['trout','squid','koi'].reduce((sum,k)=>sum+(v.bag[k]||0)+(v.chest[k]||0),0);
        await page.mouse.click(...await target(arg));
        await page.waitForFunction(()=>activeCast?.phase==='bite',null,{timeout:30000});
        await shot('bite');
        await page.keyboard.press('Space');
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
          await page.mouse.click(...targets[id].click);
        }
        break;
      }
      case 'hit': await page.mouse.click(...await target(arg)); break;
      case 'drag': {
        const a=await target(arg), b=await target(extra);
        await page.mouse.move(...a); await page.mouse.down();
        await page.mouse.move(...b,{steps:16}); await page.mouse.up(); break;
      }
      case 'choose': await page.selectOption(arg,extra); break;
      case 'fill': await page.fill(arg,extra); break;
      case "click": await page.click(arg,{timeout:20000}); break;
      case 'mouse': await page.mouse.click(arg,extra); break;
      case 'key': await page.keyboard.press(arg,{delay:extra||0}); break;
      case 'wait': await page.waitForTimeout(arg); break;
      case 'wait-ripe': {
        assert(Number.isInteger(arg) && arg>=0 && arg<25,'Choose an existing plot');
        await page.waitForFunction(i=>plots[i].status==='ripe',arg,{timeout:190000});
        break;
      }
      case 'reload': await page.reload(); await ready(); break;
      case 'screen': await shot(arg||'current'); break;
      case 'resize': await page.setViewportSize({width:arg,height:extra}); break;
      case 'expect': {
        const actual=arg.split('.').reduce((o,k)=>o?.[k],await snapshot());
        assert.deepEqual(actual,extra,'Expected '+arg+' = '+JSON.stringify(extra)+', got '+JSON.stringify(actual));
        break;
      }
      case 'state': break;
      default: throw Error('Unknown command '+verb);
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
    return s;
  }
  try {
    const bundle=options.bundle || path.resolve(__dirname,'../public/index.html');
    await page.goto(pathToFileURL(bundle).href);
    await ready();
    await run({act,page,shot,snapshot,dir});
    assert.deepEqual(errors,[]);
  } catch(e){
    await shot('failure').catch(()=>{});
    const state=await snapshot().catch(()=>null);
    fs.writeFileSync(path.join(dir,'failure.json'),JSON.stringify({error:e.stack,errors,actions,state},null,2));
    console.error('Failed after',actions.at(-1),errors,dir);
    throw e;
  } finally {
    fs.writeFileSync(path.join(dir,'actions.json'),JSON.stringify(actions,null,2));
    fs.writeFileSync(path.join(dir,'timeline.json'),JSON.stringify(timeline,null,2));
    try {
      if (recordVideo) {
        const video=page.video();
        await page.context().close();
        await video.saveAs(path.join(dir,'playthrough.webm'));
        await video.delete();
      }
    } finally { await browser.close(); }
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
