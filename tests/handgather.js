'use strict';
const assert=require('node:assert/strict');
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
async function waitStart(page,c){
  await page.waitForFunction(()=>{const p=byId('resourceProgress');return p&&!p.hidden&&!byId('resourceFocus').hidden;},null,{timeout:10000});
  assert.match(await page.locator('#resourceDetails').innerText(),c.verb);
  assert.equal(await page.locator('#resourceName').innerText(),c.label);
}
async function collect({page,act,shot},id,c){
  await act(['camera',c.camera]);await act(['camera',c.camera]); // ensure ray/camera settled
  const xy=await point(page,c),before=await observed(page,c),standing=await texture(page);
  assert.equal(before.ready,true);await shot(id+'-before');
  const start=Date.now();await action(page,xy);await waitStart(page,c);
  const toProgressMs=Date.now()-start;
  const mid=await observed(page,c),p1=await page.locator(progress).evaluate(e=>e.value);
  assert.equal(mid.ready,true,'node remains available visually before hand contact');
  assert.equal(mid.visible,true);assert.equal(mid.id,before.id);assert.equal(mid.bag,before.bag);assert(mid.energy>=before.energy);assert.equal(mid.xp,before.xp);
  const firstPose=await texture(page);
  if(id==='hive')assert.equal(mid.badge,true);
  await page.waitForFunction(()=>{const p=byId('resourceProgress');return p&&!p.hidden&&p.value>=.43;},null,{timeout:2000});
  const crouch=await texture(page);
  assert.notEqual(crouch,standing,'the actor has an actual new pose texture, not just a floating status');
  if(reduced)assert.equal(crouch,firstPose,'reduced motion holds one still contact pose');
  const p2=await page.locator(progress).evaluate(e=>e.value);
  assert(p2>p1,'progress increases with time');
  await shot(id+'-during');
  // Repeat the same live pointer input while the actor is collecting. It must not restart or award early.
  await action(page,xy);await action(page,xy);
  await page.waitForFunction(({pos})=>!worldNodes.find(n=>n.x===pos[0]&&n.z===pos[1]).ready,c,{timeout:8000});
  const after=await observed(page,c);
  assert.equal(after.bag,before.bag+1);assert.equal(after.harvested,before.harvested+1);
  assert.equal(after.energy,before.energy+recovered(before,after)-2);assert.equal(after.xp,before.xp+3);assert.equal(after.day,before.day);
  assert.equal(after.actor,false);assert.equal(await texture(page),standing);
  if(id==='hive')assert.equal(after.badge,false);
  assert.equal(after.visible,true,'depleted hive or mushroom remains visually identifiable');
  assert(after.deadline>Date.now()+c.cooldown-3000);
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
async function interrupt({page,act,shot},id,c){
  await act(['camera',c.camera]);await act(['camera',c.camera]);
  const xy=await point(page,c),before=await observed(page,c);
  assert(before.ready,'fresh spec must start ready');await action(page,xy);await waitStart(page,c);
  if(id==='mushroom')await page.keyboard.press('Escape');
  else {
    if(touch)await page.reload();
    else {
      // A real non-target canvas click requests another path while the hand is still out.
      const alternative=await page.evaluate(()=>{
        const ray=new THREE.Raycaster();
        for(const [x,y] of [[.51,.68],[.48,.65],[.55,.70],[.52,.59],[.63,.68],[.34,.59]]) {
          const a=Math.round(x*innerWidth),b=Math.round(y*innerHeight);
          if(document.elementFromPoint(a,b)!==byId('webglCanvas'))continue;
          ray.setFromCamera(new THREE.Vector2(x*2-1,1-y*2),camera);
          if(ray.intersectObjects(terrainWalkMeshes,false).length &&
            !ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData)))return [a,b];
        }
        return null;
      });
      assert(alternative,'should find ordinary nearby terrain');
      await action(page,alternative);
    }
  }
  if(touch&&id==='hive')await page.waitForFunction(()=>document.body.dataset.ready);
  await page.waitForTimeout(1000);
  const end=await observed(page,c);
  assert.deepEqual(stable(end),stable(before),'cancel/move/reload must not spoil or grant a hidden pickup');
  assert(end.energy>=before.energy,'Cancellation cannot consume energy');
  assert.equal(await page.locator(progress).isHidden(),true);
  await shot(id+'-canceled');
  await page.keyboard.press('Escape').catch(()=>{});
  if(await page.locator('#gameMenuModal').isVisible())await page.locator('#btnCloseGameMenu').click();
  console.log(JSON.stringify({id,interrupt:id==='mushroom'?'escape':touch?'reload':'terrain pointer',unchanged:true}));
}
session(async a=>{
  if(reduced)await a.page.emulateMedia({reducedMotion:'reduce'});
  for(const [id,c] of Object.entries(targets)){
    if(process.env.RED_ONLY!=='1')await interrupt(a,id,c);
    await collect(a,id,c);
  }
  console.log('PASS actual canvas '+(touch?'touch':'mouse')+' approach, stop, progress, one award and persisted cooldown'+(reduced?' with reduced motion':''));
},{hasTouch:touch,viewport:touch?{width:390,height:844}:{width:1200,height:800}}).catch(e=>{console.error(e);process.exitCode=1;});
