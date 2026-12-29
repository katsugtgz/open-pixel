// Focused integration checks for the animation clock, repeated actions and Web Audio.
// In contrast to the browser playthrough, these also exercise same-frame reentry.
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const launch = require('./launch');

async function run() {
  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 640 }, offline: true });
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    await page.goto(pathToFileURL(path.resolve(__dirname, '../public/index.html')).href);
    await page.waitForFunction(() => document.body.dataset.ready);
    // A real user gesture unlocks audio. Sample the mix in memory, without a microphone.
    await page.keyboard.press('c');
    await page.waitForFunction(() => foleyCtx?.state === 'running');
    await page.evaluate(() => {
      window.probe = { peak: 0, events: [], tree: choppableTrees.find(t => t.x === -4.8), ore: oreNodes[0] };
      const meter = foleyCtx.createAnalyser();
      meter.fftSize = 8192;
      foleyMaster.connect(meter);
      const data = new Float32Array(meter.fftSize);
      function sample() {
        meter.getFloatTimeDomainData(data);
        for (const value of data) probe.peak = Math.max(probe.peak, Math.abs(value));
        requestAnimationFrame(sample);
      }
      sample();
      const play = playSfx;
      playSfx = (type, extra) => {
        const rig=farmerObj.axeGrip;
        probe.events.push({type,tool:farmerObj.toolSprite.visible,arm:!!farmerObj.arm?.visible,
          gloves:rig?.hands.filter(p=>p.visible).length||0,sleeves:rig?.arms.flat().filter(p=>p.visible).length||0});
        play(type, extra);
      };
    });
    const idle = () => page.waitForFunction(() => !farmerObj.walking && !farmerObj.acting && !queuedWalk);
    await page.keyboard.down('a');
    await page.waitForFunction(() => probe.events.some(e => e.type === 'footstep'));
    await page.keyboard.up('a');
    await idle();
    assert.deepEqual(await page.evaluate(() => [
      detectSurfaceAt(-6, 0), detectSurfaceAt(-9, 3), detectSurfaceAt(0, 2.8), detectSurfaceAt(-16, -14)
    ]), ['soil', 'grass', 'wood', 'stone']);

    // An unreachable click used to invoke its callback remotely and leave walking latched.
    await page.evaluate(() => {
      walkFarmerSmart(-8, -2, 'farmerIdle');
      walkFarmerSmart(999, 999, 'farmerIdle', () => { probe.remote = true; });
    });
    assert(await page.evaluate(() => !farmerObj.walking && !probe.remote));

    for (const kind of ['tree', 'ore']) {
      await page.keyboard.press(kind === 'tree' ? 'x' : 'z');
      await page.evaluate(kind => {
        // An existing swing should complete once and retain at most one queued swing.
        const action = kind === 'tree' ? interactWithTree : interactWithOre;
        const target = probe[kind];
        action(target);
        return new Promise((resolve, reject) => {
          const deadline = performance.now() + 10000;
          function repeat() {
            if (performance.now() > deadline) return reject(new Error('No swing for '+kind));
            if (!farmerObj.acting) return requestAnimationFrame(repeat);
            for (let i = 0; i < 100; i++) action(target);
            resolve();
          }
          repeat();
        });
      }, kind);
      await idle();
      if (kind === 'tree') {
        assert.equal(await page.evaluate(() => probe.tree.hp), 1);
        await page.evaluate(() => interactWithTree(probe.tree));
        await page.waitForFunction(() => probe.tree.felled && !probe.tree.crownGroup.visible);
        await idle();
      }
    }
    const result = await page.evaluate(() => ({
      tree: state.treesChopped, ore: state.oresMined, wood: state.wood, crystals: state.ore,
      peak: probe.peak,
      events: probe.events.filter(e => ['swing', 'mine', 'chop'].includes(e.type)),
      tool: farmerObj.toolSprite.visible, arm: !!farmerObj.arm?.visible,
      axeParts: [...(farmerObj.axeGrip?.arms.flat()||[]), ...(farmerObj.axeGrip?.hands||[])].filter(p=>p.visible).length
    }));
    assert.deepEqual([result.tree, result.ore, result.wood, result.crystals], [1, 1, 7, 4]);
    assert.deepEqual(result.events.map(e => e.type), ['chop','chop','chop','mine','mine'].flatMap(v => ['swing', v]));
    // Both the wind-up sound and impact must have the matching *visible* rig.
    assert.deepEqual(result.events.map(e=>[e.tool,e.arm,e.gloves,e.sleeves]), [
      ...Array.from({length:6},()=>[true,false,2,2]), // one continuous sleeve and glove per arm
      ...Array.from({length:4},()=>[true,true,0,0])   // two pickaxe swings/impacts
    ]);
    assert(!result.tool&&!result.arm&&result.axeParts===0,'No tool or arm may linger at rest');
    assert(result.peak > 0.04, 'Silent mix');
    await page.evaluate(() => { advanceNextDay(); applyWeather('rain'); });
    assert(await page.evaluate(() => probe.tree.felled && probe.ore.mined && !!foleyRainSource));
    await page.evaluate(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+91000;});
    await page.waitForFunction(() => probe.tree.hp === 3 && probe.tree.crownGroup.visible &&
      probe.ore.hp === 2 && !probe.ore.mined && !!foleyRainSource);
    await page.evaluate(() => document.getElementById('btnToggleAudio').click());
    await page.waitForFunction(() => !foleyRainSource && foleyMaster.gain.value < 0.001);
    assert.deepEqual(errors, []);
    console.log('PASS: gait, 200 repeat requests, 5 synchronized strikes, regrowth, rain and mute. Mix peak', result.peak.toFixed(3));
  } finally {
    await browser.close();
  }
}

run().then(require('./food-audio')).catch(err => { console.error(err); process.exitCode = 1; });
