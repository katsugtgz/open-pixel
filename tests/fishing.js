// Browser-only input at both piers. Observe the live rig and inventory as the
// cast progresses, including a hands-free catch and a second input mid-reel.
const assert = require('node:assert/strict');
const { session } = require('./play');

session(async ({act, page, snapshot, shot}) => {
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
  await act(['key','Escape']);
  const click = id => act(['click',id]);
  await act(['key','m']);
  await click('[data-set-weather=rain]');
  await click('[data-set-time="3"]');
  assert.match(await page.innerText('#bayCatch'),/Lantern squid/);
  assert.match(await page.innerText('#fallsCatch'),/River koi/);
  await click('[data-menu-cam=bay]');
  await page.mouse.click(...(await snapshot()).targets['fishing:1'].click);
  await phase('wait');
  assert.match(await page.innerText('#reelIn'),/Lantern squid/);
  assert(await page.evaluate(() => {
    const {fish, outline} = fishingRig;
    const pos = outline.geometry.attributes.position;
    const point = i => new THREE.Vector3().fromBufferAttribute(pos,i).applyMatrix4(outline.matrixWorld).project(camera);
    const a = point(12), b = point(13);
    const width = Math.hypot((a.x-b.x)*innerWidth/2, (a.y-b.y)*innerHeight/2);
    return width >= 2 && width < 5 && fish.material.map === SPRITE_TEX.squid && activeCast.bite < 1.75;
  }), 'Line should stay readable on a phone in night rain');
  await shot('night-rain');
  const squid=await act(['state']);
  assert.equal(squid.village.bag.squid,1);
  await act(['camera','falls']);
  const koi=await act(['fish','fishing:0']);
  assert.equal(koi.village.bag.koi,1);
  assert.equal(koi.village.bag.trout,3);
  await act(['key','v']);
  await click('[data-page=make]');
  await click('[data-action=start][data-key=platter]');
  const plate=await click('[data-action=take][data-key=platter]');
  assert.equal(plate.village.bag.platter,1);
  assert.equal(plate.village.bag.squid,0);
  assert.equal(plate.village.bag.koi,0);
  assert.equal((await act(['reload'])).village.bag.platter,1);
  console.log('PASS Both piers, float, timed and automatic catches, rain, night, phone, three species and Pier platter');
}).catch(error => { console.error(error); process.exitCode=1; });
