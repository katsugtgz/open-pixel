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
    if(i===1)warm=home.perf;
    if(i>1){
      assert(home.perf.geometries<=warm.geometries+2,'geometry leak');
      assert(home.perf.textures<=warm.textures+2,'texture leak');
    }
    console.log('Return',i+1,home.perf);
  }
  console.log('Projected doors, walking, orbit, hidden controls, anvil, workshops and repeated GPU cleanup OK');
}).catch(e=>{console.error(e);process.exitCode=1});
