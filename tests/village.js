// A complete solo campaign with pointer and keyboard input and no seeded save.
// After all nine letters, advance only the clock to revisit depleted resources.
const {finishNpcDialogue,finishDeliveryDialogue}=require('./npc-dialogue-helper');
const { session } = require('./play');
const assert = require('node:assert/strict');
session(async ({ page, act, snapshot, shot }) => {
  const key = (k) => act(['key', k]),
    hit = (id) => act(['hit', id]);
  const click = (sel) => act(['click', sel]),
    tab = (k) => click('[data-page=' + k + ']');
  const cam = (k) => act(['camera', k]);
  const selector = (action, k) => '[data-action="' + action + '"][data-key="' + k + '"]';
  const doIt = (action, k) => click(selector(action, k));
  const count = (s, k) => (['wood', 'ore'].includes(k) ? s[k] : s.village.bag[k] || 0);
  async function buy(k, n = 1) {
    for (let i = 0; i < n; i++) {
      const before = await snapshot(),
        s = await doIt('buy', k);
      assert.equal(count(s, k), count(before, k) + 1);
      assert(s.gold < before.gold);
    }
  }
  async function make(items, reload = false) {
    await tab('make');
    const original = await snapshot();
    for (const k of items) await doIt('start', k);
    const making = (await snapshot()).village.jobs;
    assert.equal(making.length, items.length);
    if (reload) {
      const saved = await act(['reload']);
      assert.deepEqual(saved.village.jobs, making);
      await key('v');
      await tab('make');
    }
    for (const k of items) {
      const s = await doIt('take', k);
      assert(count(s, k) > count(original, k));
    }
    assert.equal((await snapshot()).village.jobs.length, 0);
  }
  async function give(id, at) {
    await tab('stories');
    await click('[data-person=' + id + ']');
    const before = await snapshot(),
      s = await doIt('story', id);
    assert.equal(s.village.rep, at);
    assert.equal(s.village.story[id], before.village.story[id] + 1);
    assert(s.gold > before.gold);
    assert.equal(await page.locator('#npcDialogueModal[open][data-mode=delivery]').getAttribute('data-speaker'),id);
    await finishDeliveryDialogue(page,click);
    console.log(id, at, 'letter(s) delivered');
    return s;
  }
  await cam('farm');
  await hit('villager:0');await finishNpcDialogue(page,click);
  assert(await page.isDisabled(selector('story', 'mira')));
  await shot('mira');
  await doIt('plant', 'carrot');
  await hit('plot:20');
  await key('3');
  await hit('plot:20');
  await act(['wait-ripe',20]);
  await key('4');
  await hit('plot:20');
  await key('v');
  assert.equal((await give('mira', 1)).village.bag.carrot, 0);
  await tab('trade');
  await buy('carrot', 3);
  assert(await page.isDisabled(selector('buy', 'carrot')));
  const trade = await doIt('sell', 'carrot');
  assert.equal(trade.village.bag.carrot, 2);
  await shot('trade');
  await tab('bag');
  const stored = await doIt('store', 'carrot');
  assert.equal(stored.village.chest.carrot, 2);
  assert.equal(stored.village.bag.carrot, 0);
  await doIt('storage', 'toggle');
  const taken = await doIt('withdraw', 'carrot');
  assert.equal(taken.village.bag.carrot, 2);
  await tab('make');
  await doIt('pin', 'juice');
  assert(await page.locator('#recipePin').isVisible());
  await make(['juice', 'plank'], true);
  await key('Escape');
  await cam('orchard');
  await hit('villager:1');await finishNpcDialogue(page,click);
  assert.equal(await page.getAttribute('#villageModal','data-speaker'),'pip');
  assert.equal((await doIt('story','pip')).village.rep,2);
  await finishDeliveryDialogue(page,click);
  await key('Escape');
  await cam('iso');
  await key('x');
  for (let i = 0; i < 3; i++) await hit('tree:1');
  await key('z');
  await hit('ore:0');
  await hit('ore:0');
  await cam('quarry');
  await hit('villager:2');await finishNpcDialogue(page,click);
  assert.equal(await page.getAttribute('#villageModal','data-speaker'),'flint');
  await key('Escape');await key('v');
  await make(['lens', 'plank']);
  await give('flint', 3);
  await give('mira', 4);
  await tab('trade');
  await buy('mushroom');
  await buy('trout');
  await make(['chowder', 'lens']);
  await give('pip', 5);
  await make(['plank']);
  await make(['light']);
  await give('flint', 6);
  await page.waitForFunction(() => skywhale?.group.visible && !hasDialog());
  await act(['wait', 1500]);
  await shot('flight');
  let s = await act(['reload']);
  assert.equal(s.village.rep, 6);
  assert.deepEqual(s.village.story, { mira: 2, pip: 2, flint: 2 });
  await key('v');
  await page.evaluate(() => {
    // Read the result of the native boarding click before a render frame can land.
    byId('villageModal').addEventListener('click', event => {
      window.__villageBayBoarding = {
        trusted: event.isTrusted,
        route: mailFlight?.key ?? null,
        flightOpen: !byId('flightModal').classList.contains('hidden'),
      };
    }, {once: true});
  });
  await doIt('fly', 'bay');
  assert.deepEqual(await page.evaluate(() => window.__villageBayBoarding),
    {trusted: true, route: 'bay', flightOpen: true}, 'Bay flight must actually board');
  await act(['wait', 2100]);
  await shot('airmail');
  // Five simulation seconds can take much longer on software-rendered CI
  // because the animation loop credits at most 50 ms per frame.
  try {
    await page.waitForFunction(() => !mailFlight && byId('flightModal').classList.contains('hidden'),
      null, {polling: 250, timeout: 75000});
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const flight = await page.evaluate(() => ({
      route: mailFlight?.key ?? null, elapsed: mailFlight?.elapsed ?? null,
      hidden: document.hidden, player: [farmerObj.x, farmerObj.z],
      graphicsLost: renderer.getContext().isContextLost(),
    }));
    throw new Error('Skywhale did not land naturally: ' + JSON.stringify(flight), {cause: error});
  }
  const landed = await act(['state']);
  assert.deepEqual(landed.player, [22, 16]);
  await key('v');
  await doIt('fly', 'iso');
  await click('#landNow');
  assert.deepEqual((await snapshot()).player, [-3, 1.8]);
  await click('#btnNextDay');
  await key('v');
  await tab('trade');
  await buy('blueberry');
  await buy('honey');
  await buy('wheat', 2);
  await buy('carrot', 2);
  await buy('starberry');
  await make(['jam', 'bread']);
  await give('mira', 7);
  await make(['juice']);
  await make(['nectar']);
  await give('pip', 8);
  await tab('trade');
  await buy('ore', 3);
  await buy('wood', 3);
  await make(['plank', 'plank']);
  await give('flint', 9);
  await key('Escape');
  await click('#btnNextDay');
  // Calendar dawn does not refill the independent local resource clocks.
  await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+91000;});
  await page.waitForFunction(()=>choppableTrees[1].hp===3 && oreNodes[0].hp===2);
  await key('v');
  await tab('orders');
  assert(await page.isVisible(selector('order', 3)));
  await tab('trade');
  await buy('carrot');
  await buy('wood', 3);
  await buy('ore', 2);
  await key('Escape');
  await cam('iso');
  await key('x');
  for (let i = 0; i < 3; i++) await hit('tree:1');
  await key('i');
  const before = await snapshot();
  s = await doIt('eat', 'carrot');
  assert(s.village.energy > before.village.energy);
  await tab('farm');
  s = await doIt('build', 'beds');
  assert.equal(s.village.upgrades.beds, true);
  await key('Escape');
  await cam('farm');
  await act(['tool', 'seed_carrot']);
  await hit('plot:20');
  await key('3');
  await hit('plot:20');
  await act(['wait-ripe',20]);
  await key('4');
  s = await hit('plot:20');
  assert.equal(s.village.bag.carrot, 2);
  s = await act(['reload']);
  assert.equal(s.village.rep, 9);
  assert.deepEqual(s.village.upgrades, { beds: true });
  await act(['resize', 360, 720]);
  await key('v');
  await shot('mobile');
  for (const t of ['bag', 'trade', 'make', 'orders', 'farm', 'stories']) {
    await tab(t);
    assert(
      await page.evaluate(() => byId('marketContent').scrollWidth <= byId('marketContent').clientWidth),
      'Overflow on ' + t,
    );
  }
  await act(['resize', 1200, 800]);
  await key('Escape');
  await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+91000;});
  await page.waitForFunction(()=>oreNodes[0].hp===2);
  await cam('iso');
  await key('x');
  for (let i = 0; i < 3; i++) await hit('tree:0');
  await key('z');
  await hit('ore:0');
  await hit('ore:0');
  await key('v');
  await tab('trade');
  await buy('wheat', 2);
  await make(['bread', 'plank', 'lens']);
  await make(['light']);
  await tab('orders');
  s = await doIt('order', 3);
  assert.equal(s.village.medals, 1);
  assert.equal(s.village.bag.light, 0);
  assert.equal(s.village.bag.bread, 0);
  await act(['wait', 1300]);
  await shot('festival');
  assert.equal((await act(['reload'])).village.medals, 1);
  console.log('Campaign complete · 9 letters, Skywhale, merchant, recipes, save, food, upgrade, mobile');
}).catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
