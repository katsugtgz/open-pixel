'use strict';
const assert = require('node:assert/strict');
const {session} = require('./play');

session(async ({page,act,snapshot,shot}) => {
  const pose = () => page.evaluate(() => {
    const screen = new THREE.Vector3(farmerObj.x,farmerObj.group.position.y+.72,farmerObj.z).project(camera);
    return {person:[farmerObj.x,farmerObj.z],looking:[camState.targetX,camState.targetZ],
      screen:[screen.x,screen.y],mode:state.wasdMode,label:byId('activeCamLabel').textContent};
  });
  const frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const hold = async (key, ms=170) => {
    await page.keyboard.press(key,{delay:ms});
    await frame();
  };
  await act(['camera','trailhead']);
  await act(['hit','reserveGate:0']);
  await frame();
  const landed = await pose();
  assert.equal(landed.mode,'camera');
  assert.equal(landed.label,'Cloudroot Reserve');
  assert(landed.person[0]>49 && Math.abs(landed.looking[0]-landed.person[0])<1);
  await shot('01-landed-cloudroot');
  // No F: free camera can pan locally without kidnapping the view.
  await hold('d');
  const panned = await pose();
  await shot('02-first-wasd');
  console.log(JSON.stringify({landed,panned}));
  assert.deepEqual(panned.person,landed.person,'camera keys do not walk the farmer');
  assert(panned.looking[0]>landed.looking[0]+.18,
    'D should pan towards Prism Ridge, not jump back to the home-world boundary');
  assert(panned.screen.every(n=>Math.abs(n)<1),'farmer remains visible after a small pan');
}).catch(e => { console.error(e); process.exitCode = 1; });
