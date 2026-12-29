'use strict';
const assert = require('node:assert/strict');
const {session} = require('./play');

session(async ({page,act,shot,snapshot})=>{
  const pose=()=>page.evaluate(()=>({
    player:[farmerObj.x,farmerObj.z], camera:[camState.targetX,camState.targetZ],
    inside:cloudroot.inside(), walking:farmerObj.walking, mode:state.wasdMode
  }));
  const frame=()=>page.evaluate(()=>new Promise(requestAnimationFrame));
  const idle=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden);
  const projected=kind=>page.evaluate(kind=>{
    const canvas=byId('webglCanvas'),ray=new THREE.Raycaster();
    const samples=kind==='void'?[[36,9],[40,10],[52,10],[62,10],[67,9],[70,10]]:
      kind==='home'?[[2,2],[3,2],[4,3],[5,2],[8,3],[8,2],[7,4],[1,4]]:
      [[68,3],[66,2],[63,2],[52,1],[54,2],[39,3],[37,3],[38,-2],[37,-3],[40,0]];
    for(const [x,z] of samples) {
      const p=new THREE.Vector3(x,getTerrainHeight(x,z),z).project(camera);
      const at=[(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];
      if(document.elementFromPoint(...at)!==canvas)continue;
      ray.setFromCamera(p,camera);
      if(ray.intersectObjects(interactables,false).some(h=>canTarget(h.object.userData)))continue;
      const h=ray.intersectObjects(terrainWalkMeshes,false)[0];
      if(kind==='void'?!h:h&&cloudroot.inWorld(h.point.x)===(kind==='reserve'))return at;
    }
    return null;
  },kind);
  const before=await pose();
  const stats=async()=>{const s=await snapshot();return [s.gold,s.wood,s.ore,s.harvested,s.village.energy];};
  const inventory=await stats();
  const local=await projected('home');
  assert(local,'visible regular Home terrain');
  await page.mouse.click(...local);
  await idle();
  const afterLocal=await pose();
  assert(Math.hypot(afterLocal.player[0]-before.player[0],afterLocal.player[1]-before.player[1])>0.5,'ordinary ground click still moves farmer');
  assert(!afterLocal.inside);
  await act(['camera','atlas']);
  const clickOnly=process.env.CLOUDROOT_CLICK_ONLY==='1';
  // Pan with real held keys until the intended scene is framed. Free Cam
  // advances on rendered frames, and the game caps each frame's delta.
  const targetX=clickOnly?36:73;
  try {
    if(!clickOnly)await page.keyboard.down('Shift');
    await page.keyboard.down('d');
    await page.waitForFunction(x=>camState.targetX>=x,targetX,{polling:100,timeout:30000});
  } finally {
    await page.keyboard.up('d');
    if(!clickOnly)await page.keyboard.up('Shift');
  }
  await frame();
  const far=await pose();
  assert.deepEqual(far.player,afterLocal.player,'Free Cam should not move farmer');
  console.log(JSON.stringify({homePan:far}));
  if(process.env.CLOUDROOT_CLICK_ONLY!=='1')assert(far.camera[0]>=69,'Free Cam reaches the right edge while still on Home, X='+far.camera[0]);
  const voidAt=await projected('void');
  assert(voidAt,'visible empty sky beyond Home');
  await page.mouse.click(...voidAt);
  await idle();
  assert(!(await pose()).inside,'empty sky does not board lift');
  const reserve=await projected('reserve');
  assert(reserve,'visible and unobstructed Cloudroot ground');
  await shot('cloudroot-click-target');
  await page.mouse.click(...reserve);
  await frame();
  const intermediate=await pose();
  console.log(JSON.stringify({intermediate}));
  assert(!intermediate.inside&&intermediate.walking,'Cloudroot click should first walk on Home to the lift, not teleport or do nothing');
  await idle();
  const landed=await pose();
  assert(landed.inside&&Math.hypot(landed.player[0]-50.8,landed.player[1]-4.45)<.2,'board via the official landing');
  assert.deepEqual(await stats(),inventory,'no movement rewards or costs');
  await shot('cloudroot-landed');
  console.log(JSON.stringify({landed}));
}).catch(e=>{console.error(e);process.exitCode=1;});
