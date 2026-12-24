'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {session}=require('./play');
const touch=process.env.TOUCH==='1';
const reduced=process.env.REDUCED==='1';
const targets={
  mushroom:{key:'mushroom',label:'Crystal Mushroom',pos:[-15.2,-2.2],camera:'sakura',verb:/Picking mushroom/,cooldown:60000},
  hive:{key:'honey',label:'Royal Beehive',pos:[8.8,-3.6],camera:'cottage',verb:/Gathering honey/,cooldown:90000},
};
const stable=({id,energy,restAt,at,...state})=>state;
const recovered=(before,after)=>before.restAt?Math.max(0,Math.floor((after.at-before.restAt)/12000)):0;
const progress='#resourceProgress';
const texture=async page=>page.evaluate(()=>farmerObj.spriteMat.map?.uuid);
async function observed(page,c){
  return page.evaluate(({pos,key})=>{
    const [x,z]=pos,n=worldNodes.find(n=>n.x===x&&n.z===z);
    return {ready:n.ready,visible:n.sprite.visible,badge:n.badge?.visible??null,
      id:n.sprite.material.map.uuid,bag:economy.stock(state,key)+(state.village.chest[key]||0),
      harvested:state.harvested,energy:state.village.energy,restAt:state.village.restAt,at:Date.now(),xp:state.village.skills.farm,day:state.day,
      deadline:n.respawnAt??null, actor:farmerObj.acting};
  },c);
}
async function point(page,c){
  return page.evaluate(({pos,label})=>{
    const [x,z]=pos,node=worldNodes.find(n=>n.x===x&&n.z===z);
    if(node?.label!==label)return null;
    const canvas=byId('webglCanvas'),r=canvas.getBoundingClientRect();
    const p=node.hitbox.getWorldPosition(new THREE.Vector3()).project(camera);
    const cx=(p.x+1)*r.width/2,cy=(1-p.y)*r.height/2;
    const ray=new THREE.Raycaster();
    for(const radius of [0,4,8,12,18,25,35])
      for(let j=0;j<8;j++){
        const a=j*Math.PI/4,sx=Math.round(cx+Math.cos(a)*radius),sy=Math.round(cy+Math.sin(a)*radius);
        if(document.elementFromPoint(sx,sy)!==canvas) continue;
        ray.setFromCamera(new THREE.Vector2(sx/r.width*2-1,1-sy/r.height*2),camera);
        if(ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object===node.hitbox)return [sx,sy];
      }
    return null;
  },c);
}
async function action(page,xy){
  assert(xy,'interactive sprite must actually be in reach of pointer');
  if(touch)await page.touchscreen.tap(...xy);
  else {await page.mouse.move(...xy);await page.mouse.click(...xy);}
}
// Click walking now advances by rendered simulation steps (at most 50 ms a
// frame). Keep the 10 s no-progress contract, but measure a real progressing
// route separately from the short contact animation. This never excuses an
// unaccepted click, wrong target, stalled walk, or missing visible progress.
async function armStart(page,c,xy){
  await page.evaluate(({pos,xy})=>{
    const node=worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]);
    const now=performance.now();
    const witness=window.__gatherStart={armed:now,lastFrameAt:now,lastMotion:now,clicked:null,
      frame:renderer.info.render.frame,position:[farmerObj.x,farmerObj.z],
      routeFrames:0,simulatedMs:0,distance:0,visible:null};
    function capture(e){
      if(e.clientX!==xy[0]||e.clientY!==xy[1])return;
      const r=byId('webglCanvas').getBoundingClientRect(),ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
      const hit=ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object;
      witness.clicked={at:performance.now(),trusted:e.isTrusted,receiver:e.target.id,
        target:hit?.userData.node?.label??hit?.userData.kind??null,
        exact:hit===node.hitbox,tool:state.selectedTool,position:[farmerObj.x,farmerObj.z]};
      window.removeEventListener('pointerup',capture,true);
    }
    window.addEventListener('pointerup',capture,true);
  },{pos:c.pos,xy});
}
function waitStart(page,c,collect=false){
  return page.waitForFunction(({pos,label,verb,collect})=>{
    const w=window.__gatherStart,now=performance.now(),node=worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]);
    const h=handGather,p=byId('resourceProgress'),frame=renderer.info.render.frame;
    const position=[farmerObj.x,farmerObj.z];
    if(w.clicked&&(!w.clicked.trusted||!w.clicked.exact||w.clicked.receiver!=='webglCanvas'))
      throw new Error('Native gather click did not hit the requested resource: '+JSON.stringify(w));
    if(frame!==w.frame){
      const delta=Math.hypot(position[0]-w.position[0],position[1]-w.position[1]);
      if(h?.node===node&&h.started===null&&farmerObj.walking&&delta>.002){
        w.routeFrames+=frame-w.frame;
        w.simulatedMs+=Math.min(50*(frame-w.frame),now-w.lastFrameAt);
        w.distance+=delta;
        w.lastMotion=now;
      }
      w.frame=frame;
      w.lastFrameAt=now;
      w.position=position;
    }
    if(now-w.lastMotion>10000||w.simulatedMs>10000||now-w.armed>30000)
      throw new Error('Gather did not start within its movement/contact budget: '+JSON.stringify(w));
    if(w.clicked&&h?.node===node&&h.started!=null&&p&&!p.hidden&&p.offsetWidth&&
      !byId('resourceFocus').hidden&&byId('resourceName').textContent===label&&
      new RegExp(verb).test(byId('resourceDetails').textContent)&&
      (!collect||window.__handGatherTrace.frames.length>0)){
      w.visible={at:now,started:h.started,frame,position,p:p.value};
      return true;
    }
    return false;
  },{pos:c.pos,label:c.label,verb:c.verb.source,collect},{timeout:31000});
}
async function readStart(page,c,dir,id){
  const w=await page.evaluate(()=>window.__gatherStart);
  fs.writeFileSync(path.join(dir,id+'-start.json'),JSON.stringify(w,null,2));
  assert(w.clicked?.trusted&&w.clicked.exact&&w.clicked.receiver==='webglCanvas');
  assert(w.visible&&Math.hypot(w.visible.position[0]-c.pos[0],w.visible.position[1]-c.pos[1])<=1.3);
  const from=w.clicked.position, travelled=Math.hypot(w.visible.position[0]-from[0],w.visible.position[1]-from[1]);
  if(travelled>1)assert(w.routeFrames>0&&w.distance>=travelled-.4,'Native approach must show real rendered movement to the resource');
}
// Record actual visible frames before issuing any native input. A 790 ms
// gather can complete while a slow caller reads multiple separate locators.
async function armCollect(page,c){
  await page.evaluate(({pos,key})=>{
    const n=worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]);
    const trace=window.__handGatherTrace={frames:[],inputs:[],contact:null};
    const stopAt=performance.now()+32000;
    function pointer(e){
      const h=handGather;
      trace.inputs.push({trusted:e.isTrusted,pointer:e.pointerType,x:e.clientX,y:e.clientY,
        active:h?.node===n&&h.started!==null,started:h?.started??null,
        bag:economy.stock(state,key)+(state.village.chest[key]||0)});
    }
    window.addEventListener('pointerup',pointer,true);
    function sample(){
      const p=byId('resourceProgress'),panel=byId('resourceFocus');
      if(!p.hidden&&!panel.hidden&&p.offsetWidth&&panel.offsetWidth&&!document.hidden){
        const pose=farmerObj.spriteMat.map;
        const f={p:p.value,name:byId('resourceName').textContent,
          details:byId('resourceDetails').textContent,pose:pose?.uuid,
          poseKey:[...gatherTextures].find(([,t])=>t===pose)?.[0]??null,
          frame:renderer.info.render.frame,started:handGather?.started??null,
          ready:n.ready,visible:n.sprite.visible,badge:n.badge?.visible??null,
          id:n.sprite.material.map.uuid,bag:economy.stock(state,key)+(state.village.chest[key]||0),
          harvested:state.harvested,energy:state.village.energy,restAt:state.village.restAt,
          at:Date.now(),xp:state.village.skills.farm,actor:farmerObj.acting};
        trace.frames.push(f);
        if(!trace.contact&&f.p>=.43&&f.p>trace.frames[0].p&&f.poseKey&&pose.image instanceof HTMLCanvasElement)
          trace.contact={frame:f.frame,p:f.p,pose:f.pose,png:pose.image.toDataURL('image/png')};
      }
      if((trace.frames.length&&!n.ready)||performance.now()>=stopAt){
        window.removeEventListener('pointerup',pointer,true);
        return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  },c);
}
async function collect({page,act,shot,dir},id,c){
  await act(['camera',c.camera]);await act(['camera',c.camera]); // ensure ray/camera settled
  const xy=await point(page,c),before=await observed(page,c),standing=await texture(page);
  assert.equal(before.ready,true);await shot(id+'-before');
  // Chromium acknowledges each Playwright tap only after its touchStart/end
  // have traversed the browser. Queue both complete native taps together so
  // the second isn't delayed by a remote round-trip during the 790ms gather.
  const touchInput=touch?await page.context().newCDPSession(page):null;
  await armCollect(page,c);
  await armStart(page,c,xy);
  const start=Date.now();
  // Begin the wait before clicking, and send the repeats immediately on the
  // first real progress frame rather than after a screenshot or diagnostics.
  const repeats=waitStart(page,c,true)
    .then(async()=>{
      if(touch){
        const [x,y]=xy;
        await Promise.all(['touchStart','touchEnd','touchStart','touchEnd'].map(type=>
          touchInput.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchStart'?[{x,y}]:[]})));
        await touchInput.detach();
      }else await page.mouse.dblclick(...xy);
    });
  await action(page,xy);
  await repeats;
  await readStart(page,c,dir,id+'-collect');
  await page.waitForFunction(({pos})=>!worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]).ready,c,{timeout:8000});
  const trace=await page.evaluate(()=>window.__handGatherTrace);
  fs.writeFileSync(path.join(dir,id+'-progress.json'),JSON.stringify({frames:trace.frames,inputs:trace.inputs},null,2));
  const mid=trace.frames[0],p1=mid.p,toProgressMs=mid.at-start;
  assert(trace.contact,'Need a later actually sampled crouch/reach texture at 43% progress or more');
  const contact=trace.frames.find(f=>f.frame===trace.contact.frame&&f.p===trace.contact.p);
  const p2=contact.p,crouch=contact.pose;
  assert(p2>p1&&contact.frame!==mid.frame,'Progress increases across actual rendered frames');
  assert.notEqual(crouch,standing,'The actor has an actual new pose texture, not just a floating status');
  assert(Number(contact.poseKey.split('/')[2])>0,'Actual contact texture has a bent pose');
  if(reduced)assert(trace.frames.every(f=>f.pose===mid.pose),'Reduced motion holds one still contact pose');
  const started=mid.started;
  assert(Number.isFinite(started));
  for(const f of trace.frames){
    assert.equal(f.name,c.label);assert.match(f.details,c.verb);
    assert.equal(f.started,started,'Repeat input may not restart the gather clock');
    assert.equal(f.ready,true);assert.equal(f.visible,true);assert.equal(f.id,before.id);
    assert.equal(f.bag,before.bag);assert.equal(f.harvested,before.harvested);
    assert(f.energy>=before.energy);assert.equal(f.xp,before.xp);assert.equal(f.actor,true);
    if(id==='hive')assert.equal(f.badge,true);
  }
  assert(trace.frames.every((f,i)=>!i||f.p>=trace.frames[i-1].p),'Visible progress never moves backward');
  const activeRepeats=trace.inputs.filter(e=>e.trusted&&e.active&&e.started===started&&
    e.pointer===(touch?'touch':'mouse')&&e.x===xy[0]&&e.y===xy[1]);
  assert.equal(activeRepeats.length,2,'Two real repeat inputs must reach the active gather');
  assert(activeRepeats.every(e=>e.bag===before.bag),'Repeat inputs cannot award before contact finishes');
  fs.writeFileSync(path.join(dir,id+'-contact-pose.png'),Buffer.from(trace.contact.png.split(',')[1],'base64'));
  const after=await observed(page,c);
  assert.equal(after.bag,before.bag+1);assert.equal(after.harvested,before.harvested+1);
  assert.equal(after.energy,before.energy+recovered(before,after)-2);assert.equal(after.xp,before.xp+3);assert.equal(after.day,before.day);
  assert.equal(after.actor,false);assert.equal(await texture(page),standing);
  if(id==='hive')assert.equal(after.badge,false);
  assert.equal(after.visible,true,'depleted hive or mushroom remains visually identifiable');
  assert(after.deadline>after.at+c.cooldown-3000);
  await shot(id+'-after');
  await action(page,xy);await page.waitForTimeout(900);
  const repeated=await observed(page,c);
  assert.deepEqual(stable(repeated),stable(after),'A repeat on depleted target has no new reward or reset deadline');
  assert(repeated.energy>=after.energy);
  await act(['reload']);const saved=await observed(page,c);
  assert.equal(saved.bag,after.bag);assert.equal(saved.deadline,after.deadline);assert.equal(saved.ready,false);
  assert.equal(await page.locator(progress).isHidden(),true);
  console.log(JSON.stringify({id,toProgressMs,p1,p2,waited:true,before,mid,after,touch,reduced}));
}
async function terrainPoint(page,c){
  return page.evaluate(({pos})=>{
    const ray=new THREE.Raycaster();
    for(const [x,y] of [[.51,.68],[.48,.65],[.55,.70],[.52,.59],[.63,.68],[.34,.59],[.65,.5],[.40,.46],[.50,.45],[.58,.58],[.25,.55]]) {
      const a=Math.round(x*innerWidth),b=Math.round(y*innerHeight);
      if(document.elementFromPoint(a,b)!==byId('webglCanvas'))continue;
      ray.setFromCamera(new THREE.Vector2(a/innerWidth*2-1,1-b/innerHeight*2),camera);
      const ground=ray.intersectObjects(terrainWalkMeshes,false)[0];
      if(ground&&!ground.object.userData.cloudrootTerrain&&
        Math.hypot(ground.point.x-pos[0],ground.point.z-pos[1])>1.5&&
        !ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData)))return [a,b];
    }
    return null;
  },c);
}
async function armInterrupt(page,c,kind,alternative){
  await page.evaluate(({pos,key,kind,alternative,pointer})=>{
    const node=worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]);
    window.__handInterruptInput=null;
    const type=kind==='escape'?'keydown':'pointerup';
    function capture(e){
      if(type==='keydown' ? e.key!=='Escape' :
        e.clientX!==alternative[0]||e.clientY!==alternative[1])return;
      const h=handGather,p=byId('resourceProgress');
      const input={trusted:e.isTrusted,active:h?.node===node&&h.started!==null,
        actor:farmerObj.acting,ready:node.ready,progress:p.value,at:performance.now(),
        started:h?.started??null,bag:economy.stock(state,key)+(state.village.chest[key]||0),
        from:[farmerObj.x,farmerObj.z]};
      if(type==='pointerup'){
        const ray=new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2),camera);
        const ground=ray.intersectObjects(terrainWalkMeshes,false)[0];
        input.pointer=e.pointerType;
        input.terrain=e.pointerType===pointer&&document.elementFromPoint(e.clientX,e.clientY)===byId('webglCanvas')&&
          Boolean(ground&&!ground.object.userData.cloudrootTerrain)&&
          !ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData));
      }
      window.__handInterruptInput=input;
      window.removeEventListener(type,capture,true);
    }
    window.addEventListener(type,capture,true);
  },{pos:c.pos,key:c.key,kind,alternative,pointer:touch?'touch':'mouse'});
}
async function interrupt({page,act,shot,dir},id,c,kind=id==='mushroom'?'escape':touch?'reload':'move'){
  await act(['camera',c.camera]);await act(['camera',c.camera]);
  const xy=await point(page,c);
  // Resolve the real terrain destination before the 790 ms contact animation,
  // not between visible progress and the time-critical native cancel click.
  const alternative=kind==='move'?await terrainPoint(page,c):null;
  if(kind==='move')assert(alternative,'Should find ordinary nearby terrain');
  const before=await observed(page,c);
  assert(before.ready,'fresh spec must start ready');
  if(kind!=='reload')await armInterrupt(page,c,kind,alternative);
  await armStart(page,c,xy);
  // Register the visible-start wait first. Do not serialize a handle, query
  // the terrain, move the pointer or take a screenshot before interrupting.
  const interruption=waitStart(page,c).then(async()=>{
    if(kind==='escape')await page.keyboard.press('Escape');
    else if(kind==='reload')await page.reload();
    else if(touch)await page.touchscreen.tap(...alternative);
    else await page.mouse.click(...alternative);
  });
  await action(page,xy);
  await interruption;
  if(kind!=='reload')await readStart(page,c,dir,id+'-'+kind);
  if(kind==='reload')await page.waitForFunction(()=>document.body.dataset.ready);
  await page.waitForTimeout(1000);
  const end=await observed(page,c);
  if(kind!=='reload'){
    const evidence=await page.evaluate(()=>({input:window.__handInterruptInput,
      player:[farmerObj.x,farmerObj.z],walking:farmerObj.walking}));
    fs.writeFileSync(path.join(dir,id+'-'+kind+'-interrupt-input.json'),JSON.stringify(evidence,null,2));
    const input=evidence.input;
    assert(input?.trusted&&input.active&&input.actor&&input.ready&&input.progress<1,
      'The real interruption must reach a still-active gather');
    assert.equal(input.bag,before.bag,'No reward at the moment of cancellation');
    if(kind==='move'){
      assert(input.terrain,'The trusted move must actually hit ordinary terrain at input time');
      assert(evidence.walking||Math.hypot(evidence.player[0]-input.from[0],evidence.player[1]-input.from[1])>.02,
        'The cancellation click requests real movement');
    }
  }
  assert.deepEqual(stable(end),stable(before),'cancel/move/reload must not spoil or grant a hidden pickup');
  assert(end.energy>=before.energy,'Cancellation cannot consume energy');
  assert.equal(await page.locator(progress).isHidden(),true);
  await shot(id+'-'+kind+'-canceled');
  await page.keyboard.press('Escape').catch(()=>{});
  if(await page.locator('#gameMenuModal').isVisible())await page.locator('#btnCloseGameMenu').click();
  console.log(JSON.stringify({id,interrupt:kind==='move'?'terrain '+(touch?'touch':'pointer'):kind,unchanged:true}));
}
session(async a=>{
  if(reduced)await a.page.emulateMedia({reducedMotion:'reduce'});
  for(const [id,c] of Object.entries(targets)){
    if(process.env.RED_ONLY!=='1'){
      await interrupt(a,id,c);
      if(touch&&id==='hive')await interrupt(a,id,c,'move');
    }
    await collect(a,id,c);
  }
  console.log('PASS actual canvas '+(touch?'touch':'mouse')+' approach, stop, progress, one award and persisted cooldown'+(reduced?' with reduced motion':''));
},{hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1200,height:800}}).catch(e=>{console.error(e);process.exitCode=1;});
