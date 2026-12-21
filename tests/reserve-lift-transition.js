'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {session}=require('./play');
const touch=process.env.LIFT_TOUCH==='1';
const reduced=process.env.LIFT_REDUCED==='1';
session(async({page,act,snapshot,shot,dir})=>{
  await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
  const tap=s=>touch?page.locator(s).tap():page.locator(s).click();
  const idle=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&
    (document.querySelector('#cloudrootLiftCurtain')?.hidden??true),null,{timeout:30000});
  if(touch){
    await tap('#btnOpenGameMenu'); await tap('[data-menu-tab=settings]');await tap('#togglePad');await tap('#btnCloseGameMenu');
    await tap('#btnToggleCamBar'); await tap('[data-cam=trailhead]');
  }else await act(['camera','trailhead']);
  await idle();
  const original=await snapshot(), traces=[];
  const pressGate=async index=>{
    const p=(await snapshot()).targets['reserveGate:'+index]?.click;
    assert(p,'visible world lift required');
    if(touch)await page.touchscreen.tap(...p);else await page.mouse.click(...p);
  };
  const capture=async(label,action,x,z,azimuth)=>{
    await page.evaluate(()=>{
      const rows=[];
      let done=false;
      const sample=()=>{
        if(done)return;
        const cover=document.querySelector('#cloudrootLiftCurtain');
        rows.push({t:performance.now(),x:farmerObj.x,z:farmerObj.z,cx:camState.targetX,cz:camState.targetZ,
          distance:camState.distance,az:camState.azimuth,mode:state.wasdMode,opacity:cover&&!cover.hidden?+getComputedStyle(cover).opacity:0});
        requestAnimationFrame(sample);
      };
      window.liftProbe=()=>{done=true;return rows;};sample();
    });
    await action();
    await page.waitForFunction(x=>Math.abs(farmerObj.x-x)<.01,x,{timeout:20000});
    await idle();
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(r)));
    const rows=await page.evaluate(()=>window.liftProbe());
    traces.push({label,rows});
    fs.writeFileSync(path.join(dir,'camera-traces.json'),JSON.stringify(traces,null,2));
    await shot(label+'-settled');
    const final=rows.at(-1), switched=rows.findIndex(r=>Math.abs(r.x-x)<.01&&Math.abs(r.z-z)<.01);
    assert(switched>0,'capture origin, destination, and landing');
    assert(Math.abs(final.cx-x)<.02&&Math.abs(final.cz-z)<.02&&Math.abs(final.az-azimuth)<.02,'camera settles on the actual player, correct angle');
    assert.equal(final.mode,original.controls,'lift never turns Free Cam into follow');
    assert.equal(final.opacity,0,'cover clears before play resumes');
    if(reduced){
      assert(rows.every(r=>r.opacity===0),'reduced motion has no cover');
      assert(rows.slice(switched).every(r=>Math.abs(r.distance-11.9)<.02),'reduced motion has no zoom sweep');
    }else{
      assert(rows[switched].opacity>=.98,'geographic jump happens behind opaque lift cover');
      const visible=rows.slice(switched).filter(r=>r.opacity<.94&&Math.abs(r.distance-final.distance)>.1);
      assert(visible.length>=3,'several visible easing frames, not merely a fade and snap');
      assert(new Set(visible.map(r=>r.distance.toFixed(2))).size>=3,'camera actually eases across distinct distances');
      assert(rows.slice(switched).every(r=>Math.hypot(r.cx-x,r.cz-z)<1.1),'settle stays near landing, no flight across empty world');
      assert(rows[switched].t-final.t<=0&&final.t-rows[switched].t<1300,'short bounded reveal');
    }
    console.log(label,JSON.stringify({touch,reduced,swapped:rows[switched],final}));
  };
  await capture('outbound',()=>touch?tap('#boardCloudroot'):pressGate(0),50.8,4.45,.18);
  if(!reduced&&!touch){
    const beforeDrag=await page.evaluate(()=>[farmerObj.x,farmerObj.z,camState.azimuth]);
    const point=await page.evaluate(()=>{
      for(const fx of [.50,.40,.60])for(const fy of [.44,.53,.63]){
        const p=[innerWidth*fx,innerHeight*fy];
        if(document.elementFromPoint(...p)===byId('webglCanvas'))return p;
      }
      return null;
    });
    assert(point,'world canvas exposed for pointer drag after the reveal');
    await page.mouse.move(...point);await page.mouse.down();
    await page.mouse.move(point[0]+30,point[1],{steps:5});await page.mouse.up();
    const afterDrag=await page.evaluate(()=>[farmerObj.x,farmerObj.z,camState.azimuth]);
    assert.deepEqual(afterDrag.slice(0,2),beforeDrag.slice(0,2),'camera drag does not move the farmer');
    assert(Math.abs(afterDrag[2]-beforeDrag[2])>.15,'real camera drag is available after the reveal');
    console.log('PASS real pointer drag after lift reveal');
    await page.keyboard.press('d',{delay:160});
    const continued=await page.evaluate(()=>[farmerObj.x,camState.targetX]);
    assert(continued[0]===50.8&&continued[1]>51,'Free Cam is available without pressing F');
    // Use the original trail-map route to the return point after manual input.
    await tap('#reserveNav summary');await tap('[data-reserve-way=dock]');await idle();
  }
  await capture('homeward',()=>touch?tap('#btnActionNear'):pressGate(1),-9.61,3.58,-1.25);
  const returned=await snapshot();
  for(const key of ['gold','wood','ore','quests','day','tool'])assert.deepEqual(returned[key],original[key],key+' unchanged by lift');
  console.log('PASS lift camera '+(touch?'touch ':'desktop ')+(reduced?'reduced motion':'eased'));
},touch?{hasTouch:true,viewport:{width:390,height:844}}:{}).catch(e=>{console.error(e);process.exitCode=1});
