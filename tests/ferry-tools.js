// E and the touchscreen ★ use the same target selection. A working tool
// remains equipped; boarding isn't a crop or resource action.
const assert=require('node:assert/strict');
const {session}=require('./play');
const fs=require('node:fs');const path=require('node:path');
const touch=process.env.FERRY_TOUCH==='1';
session(async({page,act,shot,snapshot,dir})=>{
  const board=page.locator('#ferryBoard');
  const open=async()=>{
    await board.waitFor({state:'visible',timeout:3500});
    assert.equal((await snapshot()).visiting,null,'Opening the board is not boarding');
  };
  const idle=()=>page.waitForFunction(()=>!farmerObj.acting&&!farmerObj.walking&&!queuedWalk);
  await act(['camera','falls']);
  const start=await snapshot(),sign=start.targets['ferry:0']?.click;
  assert(sign,'Ferry sign visible from Falls & Ferry Pier');
  // A dock click must first walk there. Software rendering can extend
  // frame-capped travel, not the board's original 3.5 s no-progress bound.
  await page.evaluate(()=>{
    const now=performance.now(),f=farmerObj,node=worldNodes.find(n=>n.type==='ferry');
    const w=window.__ferryApproach={armed:now,lastMotion:now,frame:renderer.info.render.frame,
      frameAt:now,position:[f.x,f.z],frames:0,simulatedMs:0,distance:0,clicked:null,arrived:null};
    window.addEventListener('pointerup',e=>{
      const c=byId('webglCanvas'),r=c.getBoundingClientRect(),ray=new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2),camera);
      const hit=ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object.userData;
      w.clicked={at:performance.now(),trusted:e.isTrusted,canvas:e.target===c,exact:hit?.node===node,
        pointer:e.pointerType,position:[f.x,f.z],tool:state.selectedTool,point:[e.clientX,e.clientY]};
    },{capture:true,once:true});
  });
  if(touch)await page.touchscreen.tap(...sign);else await page.mouse.click(...sign);
  try{
    await page.waitForFunction(pointer=>{
      const w=window.__ferryApproach,f=farmerObj,now=performance.now(),frame=renderer.info.render.frame;
      if(!w.clicked?.trusted||!w.clicked.canvas||!w.clicked.exact||w.clicked.pointer!==pointer)
        throw new Error('Trusted ferry sign click did not hit the exact node: '+JSON.stringify(w));
      if(now-w.lastMotion>3500||w.simulatedMs>3000||now-w.armed>15000)
        throw new Error('Ferry approach stalled before opening its board: '+JSON.stringify(w));
      if(frame!==w.frame&&document.visibilityState==='visible'&&!renderer.getContext().isContextLost()){
        const pos=[f.x,f.z],moved=Math.hypot(pos[0]-w.position[0],pos[1]-w.position[1]);
        const near=Math.hypot(pos[0]+2.04,pos[1]-6.25)<1;
        if(moved>.002&&(f.walking||near)){
          w.frames+=frame-w.frame;w.simulatedMs+=Math.min(50*(frame-w.frame),now-w.frameAt);
          w.distance+=moved;w.lastMotion=now;
        }
        const board=byId('ferryBoard');
        if(board.open&&board.offsetWidth&&near&&!f.walking&&!f.acting){
          w.arrived={at:now,frame,position:pos};return true;
        }
        w.position=pos;w.frame=frame;w.frameAt=now;
      }
      return false;
    },touch?'touch':'mouse',{timeout:16000,polling:100});
  }finally{
    const witness=await page.evaluate(()=>window.__ferryApproach);
    fs.writeFileSync(path.join(dir,'ferry-approach.json'),JSON.stringify(witness,null,2));
  }
  const approach=await page.evaluate(()=>window.__ferryApproach);
  const distance=Math.hypot(approach.arrived.position[0]-approach.clicked.position[0],approach.arrived.position[1]-approach.clicked.position[1]);
  assert(approach.frames>0&&approach.distance>=distance-.4,'Ferry opens only after native rendered movement to the dock');
  await open();await idle();
  const atPier=(await snapshot()).player;
  assert(Math.hypot(atPier[0]+2.04,atPier[1]-6.25)<1,'Walked to dock');
  if(!touch)await page.keyboard.press('Escape');else await board.locator('[data-close]').tap();
  if(touch){
    await page.locator('#btnOpenGameMenu').tap();
    await page.locator('[data-menu-tab=settings]').tap();
    await page.locator('#togglePad').tap();
    await page.locator('#btnCloseGameMenu').tap();
  }else if((await snapshot()).controls!=='farmer')await act(['key','c']);
  for(const [tool,key] of [['pickaxe','z'],['axe','x']]){
    if(touch){
      const fold=page.locator('#foldBelt[aria-expanded=false]');
      if(await fold.isVisible())await fold.tap();
      await page.locator('[data-hotbar-cat=tools]').tap();
      await page.locator('[data-tool='+tool+']').tap();
      assert(await page.locator('#btnActionNear').isVisible(),'Nearby ★ exposed on mobile');
      await page.evaluate(()=>{
        window.__ferryAction=null;
        byId('btnActionNear').addEventListener('click',e=>{
          window.__ferryAction={trusted:e.isTrusted,receiver:e.currentTarget.id,tool:state.selectedTool,
            position:[farmerObj.x,farmerObj.z]};
        },{capture:true,once:true});
      });
      await page.locator('#btnActionNear').tap();
    }else{
      await act(['key',key]);
      await page.evaluate(()=>{
        window.__ferryAction=null;
        window.addEventListener('keydown',e=>{
          window.__ferryAction={trusted:e.isTrusted,receiver:e.code,tool:state.selectedTool,mode:state.wasdMode,
            position:[farmerObj.x,farmerObj.z]};
        },{capture:true,once:true});
      });
      await page.keyboard.press('e');
    }
    const input=await page.evaluate(()=>window.__ferryAction);
    assert(input?.trusted&&input.receiver===(touch?'btnActionNear':'KeyE')&&input.tool===tool);
    if(!touch)assert.equal(input.mode,'farmer');
    assert(Math.hypot(input.position[0]+2.04,input.position[1]-6.25)<1,'E/★ is pressed at actual dock');
    fs.writeFileSync(path.join(dir,'ferry-'+tool+'-input.json'),JSON.stringify(input,null,2));
    assert.equal((await snapshot()).tool,tool,tool+' remained equipped');
    await open();await idle();
    await shot((touch?'touch-star-':'keyboard-e-')+tool);
    if(!touch)await page.keyboard.press('Escape');else await board.locator('[data-close]').tap();
    assert(!(await board.isVisible()));
    const after=await snapshot();
    assert.deepEqual([after.gold,after.wood,after.ore,after.village.energy],[start.gold,start.wood,start.ore,start.village.energy]);
  }
  console.log((touch?'Touch ★':'Keyboard E')+' at physical ferry with axe and pickaxe: both passed, no resource or cost changes.');
},{viewport:touch?{width:390,height:844}:undefined,hasTouch:touch}).catch(e=>{console.error(e);process.exitCode=1;});
