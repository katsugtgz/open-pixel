const assert=require('node:assert/strict');
const {session}=require('./play');

session(async ({page,act,shot,snapshot})=>{
  await page.locator('[data-tool=axe]').tap();
  for(let i=0;i<3;i++) {
    const coords=(await snapshot()).targets['tree:5'].click;
    assert(coords,'Oak target must be clickable by touch');
    await page.touchscreen.tap(...coords);
    await page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk);
    await page.waitForFunction(()=>!document.getElementById('resourceFocus').hidden);
  }
  const felled=await snapshot();
  assert.equal(felled.trees[5],0);
  assert.equal(felled.wood,7);
  const deadline = await page.evaluate(()=>choppableTrees[5].respawnAt);
  const touchReadout=await page.locator('#resourceFocus').innerText();
  assert.match(touchReadout,/Oak stump\s+Regrows in \d+s/);
  const bounds=await page.locator('#resourceFocus').boundingBox();
  assert(bounds?.x>=0 && bounds.x+bounds.width<=390,'touch readout clipped');
  await shot('timer-mobile');
  const remaining=deadline-Date.now();
  assert(remaining>60000 && remaining<=75000);
  // Prove real elapsed time without changing Date, fast-forward or reloading.
  await page.waitForFunction(()=>!choppableTrees[5].felled,null,{timeout:85000});
  const observed=Date.now();
  assert(observed>=deadline && observed-deadline<2500,'missed first post-deadline frames');
  const respawned=await snapshot();
  assert.equal(respawned.trees[5],3);
  assert.equal(felled.wood,respawned.wood);
  await shot('ready-mobile');
  console.log(JSON.stringify({observedDelayMs:observed-deadline,afterTapRemainingMs:remaining,viewport:'390x844',observed:'real touch and wall-clock regeneration without extra loot'}));
},{hasTouch:true,viewport:{width:390,height:844}}).catch(err=>{console.error(err);process.exitCode=1});
