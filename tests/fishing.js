// Browser-only input at both piers. Observe the live rig and inventory as the
// cast progresses, including a hands-free catch and a second input mid-reel.
const assert = require('node:assert/strict');
const { session } = require('./play');

session(async ({act, page, snapshot}) => {
  const before = await act(['camera','falls']);
  const xp = s => 100*s.level + s.xp;
  const phase = name => page.waitForFunction(key => activeCast?.phase === key, name, {timeout:30000});
  await page.evaluate(() => {
    window.fishingCues = [];
    const play = playSfx;
    playSfx = (...args) => {
      if (['cast','bobber','bite','reel'].includes(args[0])) fishingCues.push(args[0]);
      play(...args);
    };
  });
  await page.mouse.click(...before.targets['fishing:0'].click);
  await phase('wait');
  assert(await page.evaluate(() => {
    const {float, points, group, ring, fish} = fishingRig;
    const end = new THREE.Vector3().fromBufferAttribute(points, points.count-1);
    return group.visible && farmerObj.arm.visible && ring.visible && float.visible && !fish.visible &&
      end.distanceTo(float.position) < .001 && !state.village.bag.trout;
  }));
  await phase('bite');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => activeCast?.phase === 'reel' && fishingRig.fish.visible);
  assert(await page.evaluate(() => fishingRig.fish.visible &&
    fishingRig.fish.material.map === SPRITE_TEX.trout && !fishingRig.float.visible));
  await page.keyboard.press('Space');
  const first = await act(['state']);
  assert.equal(first.village.bag.trout,1);
  assert.equal(first.harvested,before.harvested+1);
  assert.equal(xp(first),xp(before)+24);
  assert.deepEqual(await page.evaluate(() => fishingCues),['cast','bobber','bite','reel']);

  await act(['resize',390,844]);
  await act(['camera','bay']);
  const second = await act(['hit','fishing:1']);
  assert.equal(second.village.bag.trout,2);
  assert.equal(xp(second),xp(first)+16);
  assert(await page.evaluate(() => !fishingRig.group.visible && !farmerObj.arm.visible && reelButton.hidden));

  const pier = (await snapshot()).targets['fishing:1'];
  await page.mouse.click(...pier.click);
  await phase('bite');
  await page.click('#reelIn:enabled');
  const third = await act(['state']);
  assert.equal(third.village.bag.trout,3);
  assert.equal(third.harvested,before.harvested+3);
  assert.equal(xp(third),xp(second)+24);
  assert.equal(third.perf.geometries,second.perf.geometries);
  const saved = await act(['reload']);
  assert.equal(saved.village.bag.trout,3);
  await act(['key','i']);
  assert(await page.evaluate(() =>
    document.querySelector('[data-goods^="sky trout"] img')?.src === ASSETS.trout && ASSETS.trout !== ASSETS.fishing));
  console.log('PASS Both piers, float, reel, timing bonus, auto catch, touch layout and saved trout art');
}).catch(error => { console.error(error); process.exitCode=1; });
