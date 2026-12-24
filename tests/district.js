// Use the projected positions of the actual 3D targets through the same
// browser controls as the player. Check render resource growth on repeat trips.
const assert = require('node:assert/strict');
const {session} = require('./play');

session(async ({page,act,shot})=>{
  const click=selector=>act(['click',selector]);
  const key=k=>act(['key',k]);
  const hit=id=>act(['approach',id]);
  const board=async()=>{
    await key('v');
    await click('[data-page=travel]');
    await click('[data-action=travel][data-key=copper]');
  };
  await board();
  await shot('copperwick');
  const start=await hit('door');
  assert.equal(start.district.kind,'forge');
  assert(await page.isHidden('#visitGifts'));
  await shot('lantern-forge');
  const yaw=()=>page.evaluate(()=>district.current.yaw);
  const before=await yaw();
  await page.mouse.move(290,492);await page.mouse.down();
  await page.mouse.move(421,478,{steps:12});await page.mouse.up();
  assert(Math.abs((await yaw())-before)>.3);
  await key('h');
  assert(await page.isHidden('#visitTalk'));
  await shot('forge-turned');
  await key('h');
  await hit('left');
  assert.match((await act(['state'])).visitMessage,/fire softens/);
  await hit('anvil');
  await page.waitForFunction(()=>lastSfxByType.anvil && district.current.pulse<.82);
  await shot('smithing');
  await hit('right');
  assert.match((await act(['state'])).visitMessage,/wax/);
  assert.equal((await act(['state'])).ore,start.ore);
  await hit('talk');
  assert(await page.isVisible('#visitGifts'));
  await hit('exit');
  await click('#visitOther');
  await shot('bramblebank');
  assert.equal((await hit('door')).district.kind,'studio');
  await hit('left');
  await shot('nest-studio');
  await hit('talk');
  await shot('nell');
  await click('#visitHome');
  await key('v');
  await click('[data-page=farm]');
  await click('[data-action=cottage]');
  assert.equal((await hit('kitchen')).cottage.station,'kitchen');
  await shot('kitchen');
  assert.equal((await hit('cellar')).cottage.station,'cellar');
  await shot('cellar');
  await hit('exit');
  await page.evaluate(()=>{
    // The same renderer draws the district and Home. An existing Home mesh
    // may be registered for GPU accounting later when first seen by a camera.
    // Count those first uploads only, not new Home or district geometries.
    const existing=new Set();
    const liveLateHomeUploads=new Set(), liveRoomGeometry=new Set(), roomScopes=new WeakMap();
    const addListener=THREE.BufferGeometry.prototype.addEventListener;
    const dispose=THREE.BufferGeometry.prototype.dispose;
    const render=renderer.render;
    const memory=renderer.info.memory;
    let drawingHome=false, roomGeometry=null, pending=null, disposing=null, count=memory.geometries;
    THREE.BufferGeometry.prototype.addEventListener=function(type,listener){
      const result=addListener.call(this,type,listener);
      if(type==='dispose'){
        const id=this.id;
        pending=drawingHome&&existing.has(id)?{kind:'home',id}:
          roomGeometry?.has(id)&&!existing.has(id)?{kind:'room',id}:null;
      }
      return result;
    };
    THREE.BufferGeometry.prototype.dispose=function(){
      const previous=disposing;
      disposing=this.id;
      try{return dispose.call(this);}
      finally{disposing=previous;}
    };
    Object.defineProperty(memory,'geometries',{
      configurable:true,enumerable:true,get:()=>count,
      set(value){
        if(pending&&value===count+1)(pending.kind==='home'?liveLateHomeUploads:liveRoomGeometry).add(pending.id);
        if(disposing!==null&&value===count-1){
          liveRoomGeometry.delete(disposing);
          liveLateHomeUploads.delete(disposing);
        }
        pending=null;
        count=value;
      },
    });
    renderer.render=function(world,view){
      drawingHome=world===scene;
      const room=district.current;
      if(room?.world===world){
        if(!roomScopes.has(world)){
          const ids=new Set([...room.geometries].map(geometry=>geometry.id));
          world.traverse(object=>{if(object.isMesh)ids.add(object.geometry.id);});
          roomScopes.set(world,ids);
        }
        roomGeometry=roomScopes.get(world);
      }
      pending=null;
      try{return render.call(this,world,view);}
      finally{drawingHome=false;roomGeometry=null;pending=null;}
    };
    window.__districtGeometryWitness={
      liveLateHomeUploads,liveRoomGeometry,
      startHomeBaseline(){
        scene.traverse(object=>{if(object.geometry)existing.add(object.geometry.id);});
        return {...memory};
      },
    };
  });
  let warm;
  for(let i=0;i<5;i++){
    await board();
    await hit('door');
    await click('#visitOther');
    await hit('door');
    const home=await click('#visitHome');
    assert.equal(home.district,null);
    assert.equal(home.ore,start.ore);
    assert.equal(home.gold,start.gold);
    const observed=await page.evaluate(()=>({
      ...renderer.info.memory,
      home:[...window.__districtGeometryWitness.liveLateHomeUploads],
      room:[...window.__districtGeometryWitness.liveRoomGeometry],
    }));
    assert.deepEqual(observed.room,[],'unreleased district renderer geometries');
    if(i===1)warm=await page.evaluate(()=>window.__districtGeometryWitness.startHomeBaseline());
    if(i>1){
      assert(observed.geometries-observed.home.length<=warm.geometries+2,
        'geometry leak: '+JSON.stringify({warm,observed}));
      assert(observed.textures<=warm.textures+2,'texture leak');
      console.log('Warm Home geometry uploads',observed.home);
    }
    console.log('Return',i+1,home.perf);
  }
  console.log('Projected doors, walking, orbit, hidden controls, anvil, workshops and repeated GPU cleanup OK');
}).catch(e=>{console.error(e);process.exitCode=1});
