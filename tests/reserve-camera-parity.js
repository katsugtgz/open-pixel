'use strict';
const assert=require('node:assert/strict');
const {session}=require('./play');

const touch=process.env.PARITY_TOUCH==='1';
const distance=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
session(async({page,act,snapshot,shot})=>{
  const click=async s=>touch?page.locator(s).tap():page.locator(s).click();
  const pressAt=async p=>touch?page.touchscreen.tap(...p):page.mouse.click(...p);
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const idle=async()=>{
    await page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden,null,{timeout:30000});
    await frame();
  };
  const pose=()=>page.evaluate(()=>{
    const s=new THREE.Vector3(farmerObj.x,farmerObj.group.position.y+.75,farmerObj.z).project(camera);
    return {actor:[farmerObj.x,farmerObj.z],target:[camState.targetX,camState.targetY,camState.targetZ],
      angles:[camState.azimuth,camState.polar],zoom:camState.distance,screen:[s.x,s.y],mode:state.wasdMode,
      region:byId('activeCamLabel').textContent};
  });
  const lift=async index=>{
    const point=(await snapshot()).targets['reserveGate:'+index]?.click;
    assert(point,'lift is physically visible');
    await pressAt(point); await idle();
  };
  const plainWalk=async label=>{
    const start=await pose();
    const point=await page.evaluate(()=>{
      // Raycast only to select a visible stretch of ground, not to move the farmer.
      const ray=new THREE.Raycaster(), canvas=byId('webglCanvas');
      for(let i=0;i<24;i++){
        const a=i*Math.PI/12, x=farmerObj.x+2*Math.cos(a),z=farmerObj.z+2*Math.sin(a);
        if(!isWalkable(x,z))continue;
        if(worldNodes.some(n=>n.type!=='decor'&&Math.hypot(x-n.x,z-n.z)<1.5))continue;
        const p=new THREE.Vector3(x,getTerrainHeight(x,z),z).project(camera);
        const X=(p.x+1)*innerWidth/2,Y=(1-p.y)*innerHeight/2;
        if(document.elementFromPoint(X,Y)!==canvas)continue;
        const plain=[[0,0],[-4,0],[4,0],[0,4],[0,-4]].every(([dx,dy])=>{
          ray.setFromCamera(new THREE.Vector2(p.x+2*dx/innerWidth,p.y-2*dy/innerHeight),camera);
          return !ray.intersectObjects(interactables,false).some(h=>canTarget(h.object.userData));
        });
        if(!plain)continue;
        ray.setFromCamera(new THREE.Vector2(p.x,p.y),camera);
        const hit=ray.intersectObjects(terrainWalkMeshes,false)[0]?.point;
        if(hit&&Math.hypot(hit.x-x,hit.z-z)<.30)return [X,Y];
      }
      return null;
    });
    assert(point,label+' has accessible plain terrain in the camera frame');
    await shot(label+'-before-walk');
    await pressAt(point);await idle();
    const end=await pose(), walking=distance(start.actor,end.actor), drift=distance(start.target,end.target);
    await shot(label+'-after-walk');
    assert(walking>1.5 && walking<2.5,label+' genuinely walked about two tiles; '+JSON.stringify({start,end,walking,point}));
    return {start,end,walking,drift,screenChange:distance(start.screen,end.screen)};
  };
  if(touch){
    await click('#btnToggleCamBar');await click('[data-cam=trailhead]');await idle();
  }else await act(['camera','trailhead']);
  await lift(0);await lift(1);
  const home=await plainWalk('01-Skyhaven');
  assert(home.drift<.01,'normal Skyhaven ground input does not move Free Cam');
  await lift(0);
  assert.equal((await pose()).region,'Cloudroot Reserve');
  const reserve=await plainWalk('02-Cloudroot');
  assert.equal(home.start.mode,reserve.start.mode);
  assert.equal(home.start.zoom,reserve.start.zoom);
  assert.equal(home.start.angles[1],reserve.start.angles[1]);
  console.log(JSON.stringify({touch,home,reserve}));
  assert(reserve.drift<.01,'same Free Cam ground input at Cloudroot preserves the chosen framing');
  assert(reserve.screenChange>.10,'farmer walks across the image instead of staying pinned');
  if(!touch){
    // Keep this a small pan while allowing enough real frames to start.
    await page.keyboard.down('d');
    try {
      await page.waitForFunction(target=>
        Math.hypot(camState.targetX-target[0],camState.targetY-target[1],camState.targetZ-target[2])>.5,
      reserve.end.target,{polling:100,timeout:7500});
    } finally {
      await page.keyboard.up('d');
    }
    await frame();
    const panned=await pose();
    assert(distance(panned.target,reserve.end.target)>.5,'WASD freely pans inside Cloudroot');
    assert.deepEqual(panned.actor,reserve.end.actor);
    const afterPan=await plainWalk('03-Cloudroot-after-manual-pan');
    assert(afterPan.drift<.01,'subsequent clicks preserve the independently panned framing');
    await page.keyboard.press('f');
    await idle();
    const recentered=await pose();
    assert.deepEqual(recentered.actor,afterPan.end.actor);
    assert.equal(recentered.mode,'camera');
    assert(distance(recentered.actor,[recentered.target[0],recentered.target[2]])<.02,
      'explicit F still recenters the camera without walking or changing mode');
    await page.keyboard.press('c');
    // A held-key walk progresses with rendered frames. Keep the existing
    // movement and follow distances even when software rendering is slow.
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(({actor,target})=>
        Math.hypot(farmerObj.x-actor[0],farmerObj.z-actor[1])>.6&&
        Math.hypot(camState.targetX-target[0],camState.targetY-target[1],camState.targetZ-target[2])>.3,
      recentered,{polling:100,timeout:10000});
    } finally {
      await page.keyboard.up('w');
    }
    await idle();
    const followed=await pose();
    assert.equal(followed.mode,'farmer');
    assert(distance(followed.actor,recentered.actor)>.6&&distance(followed.target,recentered.target)>.3,
      'Farmer WASD still walks with smooth follow, like Skyhaven');
  }
  // An explicit trail-map destination still frames the new landing.
  if(!await page.locator('#reserveNav[open]').count())await click('#reserveNav summary');
  await click('[data-reserve-way=dock]');
  await idle();
  const dock=await pose();
  assert(dock.actor[0]>31&&distance(dock.actor,[dock.target[0],dock.target[2]])<.02,
    'the explicit trail map frames the actual reserve dock');
  await lift(1);
  const returned=await pose();
  assert(returned.actor[0]<0&&distance(returned.actor,[returned.target[0],returned.target[2]])<.02);
  console.log('PASS camera parity, explicit controls and real lift return');
},touch?{hasTouch:true,viewport:{width:390,height:844}}:{}).catch(e=>{console.error(e);process.exitCode=1});
