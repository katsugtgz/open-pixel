// Three independent saves sharing a beacon via a temporary, real Express host.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const launch = require('./launch');
const report = path.resolve(process.env.REPORT || 'test-results/cooperative');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyhaven-beacon-'));
process.env.SKYHAVEN_COOP_DIR = dir;
const app = require('../server');

// Software rendering may take longer to finish the first frame in CI.
const ready = async page => {
  const started = Date.now();
  try {
    await page.waitForFunction(() => document.body.dataset.ready && typeof renderer !== 'undefined' &&
      renderer && renderer.info.render.calls > 0 && !renderer.getContext().isContextLost(),
    null, {timeout:45000,polling:100});
    console.log('BOOT READY',Date.now()-started,'ms',await page.evaluate(()=>({
      v:document.visibilityState,calls:renderer.info.render.calls,
    })));
  } catch(e) {
    const snapshot=await page.evaluate(()=>({
      documentReady:document.readyState,visible:document.visibilityState,gameReady:document.body?.dataset.ready,
      renderCalls:typeof renderer!=='undefined'&&renderer?.info.render.calls,
      contextLost:typeof renderer!=='undefined'&&renderer?.getContext().isContextLost(),
    })).catch(e=>String(e));
    console.error('BOOT FAIL',JSON.stringify(snapshot));
    throw e;
  }
};
const panel = async page => {
  await page.click('#villageButton');
  await page.click('#coopButton');
};
const join = async (page,name) => {
  await panel(page);
  await page.fill('#beaconName', name);
  await page.fill('#beaconCode','STARS');
  await page.click('#beaconConnect');
  await page.waitForFunction(()=>byId('beaconRoster').textContent.includes('(you)'));
  await page.click('#beaconReturn');
};
// Three SwiftShader clients can starve a one-second GSAP tween: lag
// smoothing preserves its animation instead of skipping straight to the end.
// Keep the original 12.5 s no-progress bound, with a separate finite ceiling
// for a trusted click whose camera actually advances in rendered frames.
const selectCamera = async (page,key) => {
  if(!await page.isVisible('#camBarPanel'))await page.click('#btnToggleCamBar');
  await page.evaluate(key=>{
    const now=performance.now(),preset=CAM_PRESETS[key];
    const state=window.__coopCamera={armed:now,lastMotion:now,clicked:null,key,
      preset,firstFrame:renderer.info.render.frame,frame:renderer.info.render.frame,
      progress:0,draws:0,motion:[],arrived:null,
      error:Math.max(...Object.entries(preset).map(([k,value])=>Math.abs(camState[k]-value))),
      position:camera.position.toArray()};
    function capture(e){
      const button=e.target.closest('[data-cam]');
      state.clicked={at:performance.now(),trusted:e.isTrusted,key:button?.dataset.cam,
        visible:document.visibilityState,frame:renderer.info.render.frame};
    }
    document.addEventListener('click',capture,{capture:true,once:true});
  },key);
  await page.click('[data-cam='+key+']');
  try{
    await page.waitForFunction(()=>{
      const w=window.__coopCamera,now=performance.now(),frame=renderer.info.render.frame;
      if(w.clicked&&(!w.clicked.trusted||w.clicked.key!==w.key))
        throw new Error('Requested camera did not receive trusted click: '+JSON.stringify(w));
      if(now-w.lastMotion>12500||now-w.armed>45000)
        throw new Error('Camera did not reach a rendered preset within its progress budget: '+JSON.stringify(w));
      const tween=gsap.getTweensOf(camState)[0],progress=tween?.progress()??1;
      const error=Math.max(...Object.entries(w.preset).map(([k,value])=>Math.abs(camState[k]-value)));
      const selected=document.querySelector('[data-cam='+w.key+']')?.classList.contains('active-tool');
      const p=w.preset,sin=Math.sin(p.polar),position=camera.position.toArray();
      const destination=[p.targetX+p.distance*sin*Math.sin(p.azimuth),p.targetY+p.distance*Math.cos(p.polar),
        p.targetZ+p.distance*sin*Math.cos(p.azimuth)];
      const positionError=Math.hypot(...position.map((v,i)=>v-destination[i]));
      if(frame!==w.frame){
        const moved=Math.hypot(...position.map((v,i)=>v-w.position[i]));
        if(w.clicked&&selected&&tween&&progress>w.progress&&error<w.error&&moved>1e-7&&
           document.visibilityState==='visible'&&!renderer.getContext().isContextLost()){
          w.lastMotion=now;
          w.draws+=frame-w.frame;
          w.motion.push({at:now,frame,progress,error,position});
          w.progress=progress;
          w.error=error;
        }
        if(!tween&&error<1e-5&&positionError<1e-5&&selected&&frame>w.clicked?.frame) {
          // Require a further actual render after the final camera state.
          if(w.arrived===null)w.arrived={at:now,frame,error,positionError};
          else if(frame>w.arrived.frame&&document.visibilityState==='visible'&&!renderer.getContext().isContextLost()){
            w.finished={at:now,frame,error,positionError};
            return true;
          }
        }
        w.frame=frame;
        w.position=position;
      }
      return false;
    },null,{timeout:46000,polling:100});
  } finally {
    const witness=await page.evaluate(()=>window.__coopCamera);
    fs.writeFileSync(path.join(report,'camera-'+key+'.json'),JSON.stringify(witness,null,2));
  }
  const witness=await page.evaluate(()=>window.__coopCamera);
  assert(witness.clicked?.trusted&&witness.clicked.key===key&&witness.arrived&&witness.finished.frame>witness.arrived.frame);
};
const hitPlot = async (page,index) => {
  // A camera tween can settle before its final frame is drawn. Target the
  // actual canvas after that draw, never a seed button obscuring a plot.
  const visiblePoint = async () => {
    const frame=await page.evaluate(()=>renderer.info.render.frame);
    await page.waitForFunction(f=>renderer.info.render.frame>f,frame);
    return page.evaluate(i=>{
      const mesh=plots[i].mesh,canvas=byId('webglCanvas'),rect=canvas.getBoundingClientRect();
      const pt=mesh.getWorldPosition(new THREE.Vector3()).project(camera);
      const cx=Math.round(rect.left+(pt.x+1)*rect.width/2),cy=Math.round(rect.top+(1-pt.y)*rect.height/2);
      const ray=new THREE.Raycaster(),blocked=[];
      for(const [dx,dy] of [[0,0],[-6,0],[6,0],[0,-6],[0,6],[-12,0],[12,0],[0,-12],[0,12],[-8,-8],[8,-8],[-8,8],[8,8]]){
        const x=cx+dx,y=cy+dy,receiver=document.elementFromPoint(x,y);
        ray.setFromCamera(new THREE.Vector2((x-rect.left)*2/rect.width-1,1-(y-rect.top)*2/rect.height),camera);
        const hit=ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object;
        if(receiver===canvas&&hit===mesh)return {point:[x,y],blocked};
        if(hit===mesh&&receiver?.closest('#farmingHotbar'))blocked.push({x,y,tool:receiver.closest('[data-tool]')?.dataset.tool});
      }
      return {point:null,blocked};
    },index);
  };
  let target=await visiblePoint();
  if(!target.point&&target.blocked.length&&await page.locator('#foldBelt[aria-expanded=true]').isVisible()){
    // Use the ordinary in-game fold control rather than clicking through UI.
    await page.click('#foldBelt');
    target=await visiblePoint();
  }
  assert(target.point,'Plot '+index+' has no visible native input point: '+JSON.stringify(target));
  assert.equal(await page.evaluate(()=>state.selectedTool),'seed_wheat');
  // Confirm the actual trusted pointer-down still lands on this exact plot,
  // not merely that the projected position was reachable at an earlier frame.
  await page.evaluate(i=>{
    window.__coopPlotClick=null;
    const plot=plots[i],f=farmerObj,v=state.village,now=performance.now();
    const sample=()=>({
      at:Date.now(),gold:state.gold,seeds:v.seeds.wheat||0,
      energy:v.energy,restAt:v.restAt,maxEnergy:economy.maxEnergy(v),farm:v.skills.farm,
      cozy:100*state.cozyLevel+state.cozyXp,level:state.cozyLevel,
      bag:economy.stock(state,'wheat')+(v.chest.wheat||0),harvested:state.harvested,
      crops:plots.map(p=>p.cropType),crop:plot.cropType,status:plot.status,
      watered:plot.watered,stage:plot.stage});
    const action=window.__coopPlotAction={armed:now,lastMotion:now,frame:renderer.info.render.frame,
      lastFrameAt:now,position:[f.x,f.z],wasWalking:false,pose:null,routeFrames:0,routeMs:0,distance:0,poses:[],
      before:null,lastLedger:null,commit:null,finished:null,sample};
    document.addEventListener('pointerdown',e=>{
      const canvas=byId('webglCanvas'),rect=canvas.getBoundingClientRect(),ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1,1-(e.clientY-rect.top)*2/rect.height),camera);
      const hit=ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object;
      window.__coopPlotClick={trusted:e.isTrusted,canvas:e.target===canvas,target:hit===plots[i].mesh};
      action.clicked={at:performance.now(),...window.__coopPlotClick,tool:state.selectedTool,
        position:[f.x,f.z],frame:renderer.info.render.frame};
      action.before=action.lastLedger=sample();
    },{capture:true,once:true});
  },index);
  await page.mouse.click(...target.point);
  assert.deepEqual(await page.evaluate(()=>window.__coopPlotClick),{trusted:true,canvas:true,target:true});
  // Walking is frame-capped and the seed toss is GSAP lag-smoothed. Under
  // three software renderers, count observable movement/pose changes rather
  // than treating those valid frames as an idle timeout. No click retries.
  try{
    await page.waitForFunction(i=>{
      const w=window.__coopPlotAction,now=performance.now(),frame=renderer.info.render.frame;
      const f=farmerObj,p=plots[i],pos=[f.x,f.z];
      if(!w.clicked?.trusted||!w.clicked.canvas||!w.clicked.target||w.clicked.tool!=='seed_wheat')
        throw new Error('Plot input not accepted: '+JSON.stringify(w));
      if(now-w.lastMotion>12500||w.routeMs>10000||now-w.armed>45000)
        throw new Error('Plot did not complete within its movement/action budget: '+JSON.stringify(w));
      if(frame!==w.frame&&document.visibilityState==='visible'&&!renderer.getContext().isContextLost()){
        const moved=Math.hypot(pos[0]-w.position[0],pos[1]-w.position[1]);
        const near=Math.hypot(pos[0]-p.x,pos[1]-p.z)<1.3;
        if((f.walking||(w.wasWalking&&near))&&moved>.002){
          w.routeFrames+=frame-w.frame;
          w.routeMs+=Math.min(50*(frame-w.frame),now-w.lastFrameAt);
          w.distance+=moved;
          w.lastMotion=now;
        }
        const pose=[f.toolMat.rotation,...f.toolSprite.position.toArray(),f.spriteMat.rotation];
        if(f.acting&&near&&f.toolSprite.visible&&f.toolMat.map?.name==='seed-sack:wheat'&&
           (!w.pose||Math.hypot(...pose.map((v,j)=>v-w.pose[j]))>1e-5)){
          w.poses.push({at:now,frame,position:pos,pose});
          w.pose=pose;
          w.lastMotion=now;
        }
        const ledger=w.sample();
        if(p.cropType==='wheat'&&!w.commit){
          w.commit={before:w.lastLedger,after:ledger,frame,position:pos};
          w.lastMotion=now;
        }
        if(p.cropType==='wheat'&&!f.acting&&!f.walking&&near&&frame>w.clicked.frame){
          w.finished={at:now,frame,position:pos,ledger};
          return true;
        }
        w.lastLedger=ledger;
        w.position=pos;
        w.wasWalking=f.walking;
        w.frame=frame;
        w.lastFrameAt=now;
      }
      return false;
    },index,{timeout:46000,polling:100});
  } finally {
    const witness=await page.evaluate(()=>{const {sample,...w}=window.__coopPlotAction;return w;});
    fs.writeFileSync(path.join(report,'plot-'+index+'-action.json'),JSON.stringify(witness,null,2));
  }
  const w=await page.evaluate(()=>{const {sample,...w}=window.__coopPlotAction;return w;});
  assert(w.finished&&w.commit,'Native plot must reach a real rendered, settled wheat crop');
  const {before,finished:{ledger:after}}=w;
  assert.equal(before.crop,null);assert(['untilled','tilled'].includes(before.status));
  assert.equal(after.status,'planted');assert.equal(after.stage,0);assert.equal(after.watered,false);
  assert.deepEqual(after.crops,before.crops.map((crop,j)=>j===index?'wheat':crop));
  assert.equal(after.seeds,before.seeds-(before.seeds>0?1:0));
  assert.equal(after.gold,before.gold-(before.seeds>0?0:10)+35*(after.level-before.level));
  assert.equal(after.farm,before.farm+2);assert.equal(after.cozy,before.cozy+10);
  assert.equal(after.bag,before.bag);assert.equal(after.harvested,before.harvested);
  const spend=before.farm>=60?1:2;
  const pre=w.commit.before,post=w.commit.after;
  const recovery=pre.restAt?Math.min(pre.maxEnergy-pre.energy,Math.max(0,Math.floor((post.at-pre.restAt)/12000))):0;
  assert(post.energy>=pre.energy-spend&&post.energy<=pre.energy+recovery-spend,'One seed action consumes bounded energy, allowing only elapsed passive recovery');
  const from=w.clicked.position,to=w.finished.position;
  const travel=Math.hypot(to[0]-from[0],to[1]-from[1]);
  if(travel>1)assert(w.routeFrames>0&&w.distance>=travel-.4,'Actual route must render movement to the planted bed');
  assert.equal(await page.evaluate(i=>plots[i].cropType,index),'wheat');
};
const hit = async (page,kind,index,count) => {
  for (let before=count; before; before--) {
    const coords = await page.evaluate(({kind,index})=>{
      const mesh = interactables.filter(m=>m.userData.kind===kind)[index];
      const pt = mesh.getWorldPosition(new THREE.Vector3()).project(camera);
      return [(pt.x+1)*innerWidth/2,(1-pt.y)*innerHeight/2];
    },{kind,index});
    await page.mouse.click(...coords);
    await page.waitForFunction(({kind,index,before})=>{
      const obj=(kind==='tree'?choppableTrees:oreNodes)[index];
      return obj.hp===before-1 && !farmerObj.walking && !farmerObj.acting;
    },{kind,index,before},{timeout:25000});
  }
};
const server = app.listen(0,'127.0.0.1',async()=>{
  const base = 'http://127.0.0.1:'+server.address().port;
  let browser;
  const pages = [], errors = [];
  fs.mkdirSync(report,{recursive:true});
  try {
    await require('./garden')();
    // Resolve simultaneous role claims once, even across retries.
    const packet={name:'Aspen',room:'COAST',farmer:'1'.repeat(32),x:1,z:1,facing:1,acting:false,tree:true,crystal:true,leave:false};
    const post=async fields=>(await fetch(base+'/api/v1/beacon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...packet,...fields})})).json();
    const claims=await Promise.all(Array.from({length:12},()=>post({})));
    assert(claims.every(p=>p.tree==='Aspen'&&!p.crystal));
    const isolated=await post({room:'HILLS',tree:false,crystal:false});
    assert(!isolated.tree&&!isolated.crystal);
    const complete=await post({name:'Bay',farmer:'2'.repeat(32)});
    assert(complete.tree==='Aspen'&&complete.crystal==='Bay');
    browser=await launch();
    for (let i=0;i<3;i++) {
      const page=await browser.newPage({viewport:{width:1200,height:800}});
      pages.push(page);
      page.setDefaultTimeout(12500);
      page.on('pageerror',e=>errors.push(e.stack));
      page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
      await page.goto(base);
      await ready(page);
    }
    const [a,b,c] = pages;
    assert.deepEqual(errors,[]);
    await join(a,'Aster');
    await join(b,'Briar');
    await join(c,'Cedar');
    for(const p of pages) await p.waitForFunction(()=>islandGroup.getObjectByName('beaconFarmer')!==undefined);
    await panel(b);
    assert.equal(await b.locator('#peerGardens button').count(),0);
    await panel(a);
    await a.check('#shareField');
    await a.click('#peerInvites button:text("Invite Briar")');
    await panel(c);
    await b.click('#peerGardens button');
    assert.equal(await b.textContent('#peerTitle'),'Aster · Live garden');
    assert.equal(await b.locator('#peerPlots button').count(),25);
    assert.equal(await c.locator('#peerGardens button').count(),0);
    await a.click('#beaconReturn');
    await selectCamera(a,'farm');
    await a.keyboard.press('5');
    const guestLedger=page=>page.evaluate(()=>({gold:state.gold,energy:state.village.energy,
      farm:state.village.skills.farm,seeds:{...state.village.seeds},bag:{...state.village.bag},
      harvested:state.harvested,crops:[plots[20].cropType,plots[21].cropType]}));
    const independent=[await guestLedger(b),await guestLedger(c)];
    await hitPlot(a,20);
    await b.waitForFunction(()=>byId('peerPlots').children[20].title.includes('growing'));
    assert.equal(await b.evaluate(()=>plots[20].cropType),null);
    await hitPlot(a,21);
    await b.waitForFunction(()=>byId('peerPlots').children[21].title.includes('growing'));
    assert.deepEqual([await guestLedger(b),await guestLedger(c)],independent,
      'Both native host crop transactions leave independent guest inventories, energy and soil unchanged');
    await b.setViewportSize({width:360,height:720});
    await b.screenshot({path:path.join(report,'garden.png')});
    await panel(a);
    await a.click('#peerInvites button:text("Invite Cedar")');
    await c.click('#peerGardens button');
    const bed = n => '#peerPlots button:nth-child('+(n+1)+')';
    const owner = () => a.evaluate(()=>[plots[20].watered,plots[20].stage,plots[21].watered,plots[21].stage]);
    // Record actual transitions at their point of execution, not after another
    // client's network acknowledgement (which can span a natural growth tick).
    const auditStart=await a.evaluate(()=>{
      const crop=p=>({stage:p.stage,watered:p.watered,growAt:p.growAt,status:p.status,cropType:p.cropType});
      const ledger=()=>({gold:state.gold,wood:state.wood,ore:state.ore,harvested:state.harvested,
        bag:{...state.village.bag},seeds:{...state.village.seeds},skills:{...state.village.skills},xp:state.cozyXp});
      window.__coopWaterAudit={events:[],start:[crop(plots[20]),crop(plots[21])],ledger:ledger()};
      for(const name of ['water','grow']){
        const original=economy[name];
        economy[name]=function(p,now){
          if(![20,21].some(i=>p===plots[i]))return original.call(this,p,now);
          const before=crop(p),result=original.call(this,p,now);
          if(name==='water'||result)window.__coopWaterAudit.events.push({name,index:p.index,now,before,after:crop(p),result});
          return result;
        };
      }
      window.__coopWaterSnapshot=()=>({...window.__coopWaterAudit,current:[crop(plots[20]),crop(plots[21])],currentLedger:ledger()});
      return window.__coopWaterAudit;
    });
    const waterRequests=[];
    for(const [guest,page] of [['Briar',b],['Cedar',c]])page.on('request',req=>{
      if(req.url()===base+'/api/v1/beacon'&&req.method()==='POST'){
        const packet=req.postDataJSON();if(packet?.water)waterRequests.push({guest,...packet.water});
      }
    });
    const nativeWater=async(page,index)=>{
      await page.evaluate(index=>{
        window.__coopNativeWater=null;
        document.addEventListener('click',function witness(e){
          if(e.target.closest('#peerPlots button')!==byId('peerPlots').children[index])return;
          document.removeEventListener('click',witness,true);window.__coopNativeWater={index,trusted:e.isTrusted};
        },true);
      },index);
      await page.click(bed(index));
      assert.deepEqual(await page.evaluate(()=>window.__coopNativeWater),{index,trusted:true});
    };
    const verifyWater=(trace,indices)=>{
      const expected=structuredClone(auditStart.start), accepted=[];
      for(const event of trace.events){
        const n=event.index-20,p=expected[n];assert.deepEqual(event.before,p);
        if(event.name==='water'){
          assert.equal(event.result,true);assert.equal(p.watered,false);assert.equal(p.stage,0);
          assert.equal(p.cropType,'wheat');assert.equal(p.status,'planted');
          accepted.push(event.index);p.watered=true;p.stage=1;
          p.growAt=Math.min(p.growAt,event.now+45000);
        }else{
          assert.equal(event.name,'grow');assert.equal(event.result,true);
          assert(p.growAt>0&&event.now>=p.growAt,'Natural growth cannot precede the saved deadline');
          const count=1+Math.floor((event.now-p.growAt)/(p.watered?45000:90000));
          p.stage=Math.min(2,p.stage+count);
          if(p.stage===2){p.status='ripe';p.growAt=0;}else p.growAt+=count*(p.watered?45000:90000);
        }
        assert.deepEqual(event.after,p,'Each real water/growth transition follows the crop clock');
      }
      assert.deepEqual(accepted,indices,'Each invited guest applies exactly one water transaction');
      assert.deepEqual(trace.current,expected);
      assert.deepEqual(trace.currentLedger,auditStart.ledger,'Guest water and growth do not award currency, goods or XP');
      const unique=[...new Map(waterRequests.map(r=>[r.ticket,r])).values()];
      assert.deepEqual(unique.map(r=>[r.guest,r.index]),indices.map(i=>[i===20?'Briar':'Cedar',i]));
      assert(unique.every(r=>r.ticket&&r.bed));
      return trace;
    };
    const checkWater=async(indices)=>{
      const trace=await a.evaluate(()=>window.__coopWaterSnapshot());
      fs.writeFileSync(path.join(report,'water-audit.json'),JSON.stringify({trace,waterRequests},null,2));
      verifyWater(trace,indices);
      if(indices.length===1){
        // Negative receipt controls only: never mutate the game or its save.
        const early=structuredClone(trace);early.events[0].after.stage=2;
        assert.throws(()=>verifyWater(early,indices),/Each real water\/growth transition/);
        const duplicate=structuredClone(trace);duplicate.events.push(duplicate.events[0]);
        assert.throws(()=>verifyWater(duplicate,indices));
      }
      return trace;
    };
    assert.deepEqual(await owner(),[false,0,false,0]);
    // First visitor uses one invitation. Second visitor sees the result and
    // may help a different bed, without drawing on either farmer's inventory.
    await nativeWater(b,20);
    await b.waitForFunction(()=>byId('peerHelp').textContent.includes('Watered bed 21'));
    assert.equal(await b.locator('#peerPlots button:enabled').count(),0);
    await checkWater([20]);
    await c.waitForFunction(()=>byId('peerPlots').children[20].disabled);
    if(process.env.COOP_PACED==='1'){
      // Deliberately let the earlier bed ripen on its actual saved deadline.
      await a.waitForFunction(()=>plots[20].status==='ripe',null,{timeout:95000,polling:100});
    }
    await nativeWater(c,21);
    await c.waitForFunction(()=>byId('peerHelp').textContent.includes('Watered bed 22'));
    await checkWater([20,21]);
    assert.deepEqual([await guestLedger(b),await guestLedger(c)],independent);
    if(process.env.COOP_PACED==='1')assert.equal(await a.evaluate(()=>plots[20].stage),2);
    assert(await b.evaluate(()=>byId('coopModal').scrollWidth <= innerWidth));
    assert.equal(await b.evaluate(()=>plots[20].cropType),null);
    await a.click('#peerInvites button:text("Revoke Cedar")');
    await c.waitForSelector('#peerView',{state:'hidden'});
    assert.equal(await c.locator('#peerPlots button').count(),0);
    assert(await b.isVisible('#peerView'));
    await c.click('#beaconLeave');
    await c.close();
    pages.pop();
    await b.setViewportSize({width:1200,height:800});
    await a.uncheck('#shareField');
    await b.waitForSelector('#peerView',{state:'hidden'});
    await a.click('#beaconReturn');
    await b.click('#beaconReturn');
    await selectCamera(a,'iso');
    await a.keyboard.press('u');
    await b.waitForFunction(()=>byId('toastContainer').textContent.includes('Aster says hello!'));
    await a.keyboard.press('x');
    await hit(a,'tree',1,3);
    const [x,z,gold] = await a.evaluate(()=>[farmerObj.x,farmerObj.z,state.gold]);
    await b.waitForFunction(([x,z])=>{
      const p=islandGroup.getObjectByName('beaconFarmer')?.position;
      return p && Math.hypot(p.x-x,p.z-z)<.12 && byId('beaconTree').textContent==='Aster';
    },[x,z]);
    assert.equal(await b.evaluate(()=>state.treesChopped),0);
    assert.equal(await b.textContent('#beaconCrystal'),'Open');
    await b.keyboard.press('z');
    await hit(b,'ore',0,2);
    for(const p of pages){
      await p.waitForFunction(()=>islandGroup.getObjectByName('twinflame') && preference('beaconGift',false));
      assert.equal(await p.textContent('#beaconCrystal'),'Briar');
    }
    assert.equal(await a.evaluate(()=>state.gold),gold+60);
    const rewarded = await b.evaluate(()=>state.gold);
    const saved=JSON.parse(fs.readFileSync(path.join(dir,'STARS.json'),'utf8'));
    assert.deepEqual(Object.keys(saved).sort(),['crystal','tree']);
    assert.equal(saved.tree.name,'Aster');
    assert.equal(saved.crystal.name,'Briar');
    await b.screenshot({path:path.join(report,'flight.png')});
    await panel(a);
    await a.check('#shareField');
    await a.click('#peerInvites button:text("Invite Briar")');
    await panel(b);
    await b.click('#peerGardens button');
    await a.context().setOffline(true);
    await a.waitForFunction(()=>!islandGroup.getObjectByName('beaconFarmer'));
    await a.context().setOffline(false);
    await a.waitForFunction(()=>islandGroup.getObjectByName('beaconFarmer')!==undefined);
    assert.equal(await a.evaluate(()=>state.gold),gold+60);
    assert(!await a.isChecked('#shareField'));
    await b.waitForSelector('#peerView',{state:'hidden'});
    await b.click('#beaconReturn');
    await a.screenshot({path:path.join(report,'beacon.png')});
    await a.click('#beaconLeave');
    await a.keyboard.press('Escape');
    await b.waitForFunction(()=>!islandGroup.getObjectByName('beaconFarmer'));
    assert.equal(await a.evaluate(()=>!!islandGroup.getObjectByName('twinflame')),false);
    await a.reload();
    await ready(a);
    assert(await a.evaluate(()=>[20,21].every(i=>plots[i].watered || plots[i].status==='ripe')));
    assert(!await a.isChecked('#shareField'));
    await panel(b);
    await b.click('#beaconLeave');
    await b.reload();
    await ready(b);
    await join(b,'Briar');
    await b.waitForFunction(()=>islandGroup.getObjectByName('twinflame')!==undefined);
    assert.equal(await b.evaluate(()=>state.gold),rewarded);
    await b.setViewportSize({width:360,height:720});
    await panel(b);
    assert(await b.evaluate(()=>byId('coopModal').scrollWidth<=innerWidth));
    await b.screenshot({path:path.join(report,'mobile.png')});
    await b.click('#beaconLeave');
    assert.deepEqual(errors,[]);
    console.log('Co-op: role races, room isolation, three real farmers, two invited helpers, revocation, hello, reconnect, live position, independent saves, shared tree and crystal, lanterns, reward, rejoin & mobile OK');
  } catch (e) {
    console.error(e,errors);
    for (const [i,p] of pages.entries()) await p.screenshot({path:path.join(report,'error-'+i+'.png')}).catch(()=>{});
    process.exitCode=1;
  } finally {
    await browser?.close();
    server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
