'use strict';
const assert = require('node:assert/strict');
const {session} = require('./play');

const touch=process.env.LIFT_TOUCH==='1';
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
session(async ({page,act,snapshot,shot}) => {
  const pose = () => page.evaluate(() => {
    const screen = new THREE.Vector3(farmerObj.x,farmerObj.group.position.y+.72,farmerObj.z).project(camera);
    return {person:[farmerObj.x,farmerObj.z],looking:[camState.targetX,camState.targetZ],azimuth:camState.azimuth,
      screen:[screen.x,screen.y],mode:state.wasdMode,label:byId('activeCamLabel').textContent};
  });
  const visible=p=>p.screen.every(n=>Math.abs(n)<1);
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const idle=async()=>{
    await page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden,null,{timeout:30000});
    await frame();
  };
  const hold = async (key, ms=170) => {
    await page.keyboard.press(key,{delay:ms});
    await frame();
  };
  const click=selector=>touch?page.locator(selector).tap():page.locator(selector).click();
  const tapLift=async index=>{
    const lift=(await snapshot()).targets['reserveGate:'+index];
    assert(lift?.click,'visible lift platform can be selected');
    if(touch)await page.touchscreen.tap(...lift.click);else await page.mouse.click(...lift.click);
    await idle();
  };
  const walkTo=async place=>{
    if(!await page.locator('#reserveNav[open]').count())await click('#reserveNav summary');
    await click('[data-reserve-way="'+place+'"]');
    await idle();
  };
  if(touch){
    await click('#btnOpenGameMenu');
    await click('[data-menu-tab=settings]');
    await click('#togglePad');
    await click('#btnCloseGameMenu');
    assert(await page.locator('#touchControls').isVisible());
    await click('#btnToggleCamBar');
    await click('[data-cam=trailhead]');
    await idle();
  } else await act(['camera','trailhead']);

  const resources=({gold,wood,ore,quests})=>({gold,wood,ore,quests});
  const original=resources(await snapshot());
  await tapLift(0);
  const landed=await pose();
  assert.equal(landed.mode,'camera');
  assert.equal(landed.label,'Cloudroot Reserve');
  assert(landed.person[0]>49&&near(landed.looking,landed.person)<1);
  await shot('01-landed-cloudroot');
  if(touch){
    // Native Chromium touch, not fabricated DOM click or state mutation.
    const pad=await page.locator('[data-move=left]').boundingBox();
    const client=await page.context().newCDPSession(page);
    try{
      await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pad.x+pad.width/2,y:pad.y+pad.height/2}]});
      await page.waitForFunction(x=>farmerObj.x<x-.45,landed.person[0],{timeout:5000});
    } finally {
      await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await client.detach();
    }
    await idle();
    const walked=await pose();
    assert(walked.person[0]<landed.person[0]-.45&&visible(walked));
    await page.waitForTimeout(250);
    assert.deepEqual((await pose()).person,walked.person,'touch release stops the farmer');
    console.log(JSON.stringify({touch:{landed,walked}}));
    await shot('02-touch-walk');
  } else {
    // No F: the first brief pan must follow D, not jump back to the home-world boundary.
    await hold('d');
    const panned=await pose();
    await shot('02-first-wasd');
    console.log(JSON.stringify({landed,panned}));
    assert.deepEqual(panned.person,landed.person,'camera keys do not walk the farmer');
    assert(panned.looking[0]>landed.looking[0]+.18,'D pans towards Prism Ridge, not Skyhaven');
    assert(visible(panned),'farmer stays visible after a small pan');
    // Wait for the camera's actual frame-driven pan, not a wall-clock hold.
    await page.keyboard.down('d');
    try {
      await page.waitForFunction(()=>camState.targetX>62,null,{polling:100,timeout:15000});
    } finally {
      await page.keyboard.up('d');
    }
    await frame();
    const cameraRidge=await pose();
    assert(cameraRidge.looking[0]>62,'free camera reaches the next island');
    assert.deepEqual(cameraRidge.person,landed.person,'panning does not board or move the avatar');
    await shot('03-free-camera-ridge');
    await walkTo('glade');
    await hold('c');
    const moveToward=async ([x,z])=>{
      // Movement advances on rendered frames, not key-hold milliseconds.
      // Keep each real key down until the farmer has moved or needs a
      // steering correction. A slow renderer must not get mostly idle frames.
      const deadline=Date.now()+45000;
      while(Date.now()<deadline){
        const p=await pose(),dx=x-p.person[0],dz=z-p.person[1];
        if(Math.hypot(dx,dz)<.85)return p;
        const cos=Math.cos(p.azimuth),sin=Math.sin(p.azimuth);
        const mx=dx*cos-dz*sin, mz=dx*sin+dz*cos;
        // Center the bridge before advancing horizontally.
        const centering=Math.abs(dz)>.45;
        const key=centering? (dz>0?'s':'w') :
          Math.abs(mx)>=Math.abs(mz)? (mx>0?'d':'a') : (mz>0?'s':'w');
        await page.keyboard.down(key);
        try {
          await page.waitForFunction(({x,z,start,centering,horizontal})=>{
            const dx=x-farmerObj.x,dz=z-farmerObj.z;
            return Math.hypot(dx,dz)<.85||
              (centering?Math.abs(dz)<.2:horizontal&&Math.abs(dz)>.45)||
              Math.hypot(farmerObj.x-start[0],farmerObj.z-start[1])>=(centering?.45:1);
          },{x,z,start:p.person,centering,horizontal:key==='a'||key==='d'},{
            timeout:Math.max(1,Math.min(5000,deadline-Date.now()))
          });
        } finally {
          await page.keyboard.up(key);
        }
      }
      assert.fail('WASD bridge walk did not reach '+[x,z]+'; '+JSON.stringify(await pose()));
    };
    const ridge=await moveToward([62.5,0]);
    assert(ridge.mode==='farmer'&&visible(ridge)&&near(ridge.looking,ridge.person)<2);
    await shot('04-wasd-farmer-ridge');
    const grove=await moveToward([42.5,0]);
    assert(grove.mode==='farmer'&&visible(grove)&&near(grove.looking,grove.person)<2);
    await shot('05-wasd-farmer-grove');
    console.log(JSON.stringify({cameraRidge,ridge,grove}));
  }

  await act(['reload']);
  await idle();
  const loaded=await pose();
  assert(loaded.person[0]>31&&visible(loaded)&&near(loaded.looking,loaded.person)<1,'reloaded reserve stays correctly framed');
  assert.equal(loaded.mode,'camera','reload preserves normal default, not a held key');
  if(!touch){
    // A short timed press may fall entirely between slow renderer frames.
    // Keep trusted W held until its actual camera movement is observable.
    await page.keyboard.down('w');
    try {
      await page.waitForFunction(z=>camState.targetZ<z-.2,loaded.looking[1],{timeout:5000});
    } finally { await page.keyboard.up('w'); }
    await frame();
    const p=await pose();
    assert(near(p.person,loaded.person)<.01&&near(p.looking,loaded.looking)<3&&p.looking[1]<loaded.looking[1]-.2);
  }
  if(touch){
    // Back at the landing, the visible D-pad ★ is the touch equivalent of E.
    await click('#btnActionNear');
    await idle();
  } else {
    await walkTo('dock');
    await tapLift(1);
  }
  const home=await pose();
  assert(home.person[0]<0&&visible(home)&&near(home.looking,home.person)<1,'the real lift returns the camera and farmer together');
  await shot('06-home-lift');
  if(!touch){
    await hold('d');
    const homePan=await pose();
    assert(near(homePan.person,home.person)<.01&&near(homePan.looking,home.looking)>.18&&visible(homePan),'home free camera works after return');
    await hold('c');
    await hold('e',50);
    await idle();
    const keyedLift=await pose();
    assert(keyedLift.person[0]>49&&near(keyedLift.looking,keyedLift.person)<1&&visible(keyedLift),'E boards the nearby lift normally in farmer mode');
    await hold('e',50);
    await idle();
    const keyedBack=await pose();
    assert(keyedBack.person[0]<0&&near(keyedBack.looking,keyedBack.person)<1&&visible(keyedBack),'E also returns from the nearby Home Lift');
  }
  const stopped=await pose();
  await page.waitForTimeout(250);
  assert.deepEqual((await pose()).person,stopped.person,'no stuck movement keys after return');
  assert.deepEqual(resources(await snapshot()),original,'viewing and riding do not grant or spend resources');
  console.log('PASS lift, camera, reload, physical return, no F; '+(touch?'390px native touch':'WASD both bridges, mouse and E'));
},touch?{hasTouch:true,viewport:{width:390,height:844}}:{}).catch(e => { console.error(e); process.exitCode = 1; });
