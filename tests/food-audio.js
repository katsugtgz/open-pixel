// Real offline Bag clicks; observe browser audio and same-event food receipts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { session } = require('./play');

async function testFoodAudio() {
  const report = path.resolve(process.env.REPORT || 'test-results/food-audio');
  const previousReport = process.env.REPORT;
  process.env.REPORT = report;
  try {
    await session(async ({ page, act, snapshot, dir }) => {
      const click = (selector) => act(['click', selector]);
      const key = (input) => act(['key', input]);
      const tab = (name) => click('[data-page="' + name + '"]');
      const button = (action, item) => '[data-action="' + action + '"][data-key="' + item + '"]';
      const buy = (item) => click(button('buy', item));
      const eat = async (item) => {
        const after = await click(button('eat', item));
        const receipt = await page.evaluate(() => foodProbe.receipt);
        return { ...after, receipt };
      };
      const capturing = process.env.CAPTURE_FOOD_AUDIO === '1';
      const evidence = {};
      await key('c');
      await page.waitForFunction(() => foleyCtx?.state === 'running');
      await page.evaluate(() => {
        // The cue must reach the same shared mix bus as normal game audio.
        // Turn off the test's background melody, not the game sound setting.
        clearInterval(musicTimer);
        const meter = foleyCtx.createAnalyser();
        meter.fftSize = 2048;
        foleyMaster.connect(meter);
        const waveform = new Float32Array(meter.fftSize);
        const probe = window.foodProbe = { cue: [], nodes: [], peak: 0, armed: false, start: false };
        // Capture the transaction on the same event. The idle/render wait in
        // act() can otherwise include a separate passive energy recovery tick.
        const modal = document.getElementById('villageModal');
        const purchases = new WeakMap();
        const readBag = (item) => ({
          bag: state.village.bag[item] || 0,
          gold: state.gold,
          energy: state.village.energy
        });
        modal.addEventListener('click', (e) => {
          const button = e.target.closest('button[data-action="eat"]:enabled');
          if (!probe.armed || !e.isTrusted || !button) return;
          const item = button.dataset.key;
          purchases.set(e, { item, before: readBag(item) });
        }, true);
        modal.addEventListener('click', (e) => {
          const attempt = purchases.get(e);
          if (!attempt) return;
          probe.receipt = {
            ...attempt, after: readBag(attempt.item),
            note: document.getElementById('marketNote').textContent
          };
        });
        const play = playSfx;
        playSfx = (type, extra) => {
          const track = probe.armed && (type === 'pet' || type === 'eat' || type === 'drink');
          if (track) probe.cue.push(type);
          probe.start = track;
          try { return play(type, extra); } finally { probe.start = false; }
        };
        for (const [kind, factory] of [['noise', 'createBufferSource'], ['tone', 'createOscillator']]) {
          const original = foleyCtx[factory].bind(foleyCtx);
          foleyCtx[factory] = () => {
            const node = original();
            if (probe.start) {
              const start = node.start.bind(node);
              node.start = (when, ...args) => {
                probe.nodes.push({ kind, when, ...(kind === 'tone' ? { wave: node.type } : {}) });
                return start(when, ...args);
              };
            }
            return node;
          };
        }
        function sample() {
          if (probe.armed) {
            meter.getFloatTimeDomainData(waveform);
            for (const n of waveform) probe.peak = Math.max(probe.peak, Math.abs(n));
          }
          requestAnimationFrame(sample);
        }
        sample();
      });
      async function arm(capture = false) {
        // Let the previously clicked shop/chest/world cue finish first.
        await page.waitForTimeout(550);
        await page.evaluate((capture) => {
          Object.assign(foodProbe,{cue:[],nodes:[],peak:0,armed:true,receipt:null});
          if (!capture) return;
          const output = foleyCtx.createMediaStreamDestination();
          const recorder = new MediaRecorder(output.stream);
          const chunks = [];
          recorder.ondataavailable = (e) => chunks.push(e.data);
          foodProbe.stopRecording = () => new Promise((resolve) => {
            recorder.onstop = async () => {
              foleyMaster.disconnect(output);
              for (const track of output.stream.getTracks()) track.stop();
              const bytes = new Uint8Array(await new Blob(chunks).arrayBuffer());
              resolve(Array.from(bytes));
            };
            recorder.stop();
          });
          foleyMaster.connect(output);
          recorder.start();
        },capture);
      }
      async function measured(name) {
        // The deepest noise and warm recovery note end before this read.
        await page.waitForTimeout(440);
        const result = await page.evaluate(async () => {
          foodProbe.armed = false;
          const { cue, nodes, peak, stopRecording } = foodProbe;
          delete foodProbe.stopRecording;
          return { cue, nodes, peak, capture: stopRecording ? await stopRecording() : null };
        });
        const {capture, ...compact} = result;
        if (capture) fs.writeFileSync(path.join(dir,name+'.webm'),Buffer.from(capture));
        evidence[name] = compact;
        fs.writeFileSync(path.join(dir,'food-audio.json'),JSON.stringify(evidence,null,2));
        return compact;
      }
      function exactTransaction(before, after, item) {
        const receipt = after.receipt;
        assert.equal(receipt?.item, item, 'Record one trusted Bag click for the expected food');
        assert.equal(receipt.before.bag, before.village.bag[item]);
        assert.equal(receipt.after.bag, receipt.before.bag - 1);
        assert.equal(after.village.bag[item] || 0, receipt.after.bag);
        assert.equal(receipt.after.gold, receipt.before.gold, 'Eating is not a purchase');
        assert.equal(after.gold, before.gold, 'Gold remains unchanged through render');
        assert(receipt.after.energy > receipt.before.energy && receipt.after.energy <= 100);
        const gain = receipt.after.energy - receipt.before.energy;
        assert.match(receipt.note, new RegExp('\\+'+gain+' energy'));
        return gain;
      }
      function sound(result, cue, noises) {
        assert.deepEqual(result.cue,[cue], 'Food must not reuse the blossom or UI cue');
        assert.deepEqual(result.nodes.map((n) => n.kind),[...Array(noises).fill('noise'),'tone']);
        assert(result.nodes.at(-1).when > result.nodes[0].when + .10,'Recovery tone must follow the tactile cue');
        assert(result.peak > .012 && result.peak < .36, 'Audio bus was silent or unexpectedly loud: '+result.peak);
      }

      await key('v');
      await tab('trade');
      for (let i=0;i<3;i++) await buy('carrot');
      await buy('mushroom');
      await tab('bag');
      const carrot = page.locator(button('eat','carrot'));
      assert.equal(await carrot.textContent(),'Eat +6');
      assert(await carrot.isDisabled());
      // Click the real disabled control with the mouse to ensure it cannot play or consume.
      const p = await carrot.boundingBox();
      const full = await snapshot();
      await arm();
      await page.mouse.click(p.x+p.width/2,p.y+p.height/2);
      const denied = await measured('full-energy');
      assert.deepEqual(denied.cue,[]);
      assert.deepEqual(denied.nodes,[]);
      assert(denied.peak < .001, 'Disabled food control emitted audio: '+denied.peak);
      const stillFull = await snapshot();
      assert.equal(stillFull.village.bag.carrot,full.village.bag.carrot);
      assert.equal(stillFull.village.energy,full.village.energy);

      await tab('make');
      await click(button('start','juice'));
      await page.locator(button('take','juice')).filter({ visible: true }).waitFor();
      await click(button('take','juice'));
      await tab('bag');
      assert.match(await page.locator(button('eat','juice')).textContent(),/^Drink \+/);
      const beforeEat = await snapshot();
      assert(beforeEat.village.energy > 94 && beforeEat.village.energy < 100, 'Use a real cap-clamped bite');
      await arm(capturing);
      const afterEat = await eat('carrot');
      const eaten = await measured('eat');
      assert.equal(exactTransaction(beforeEat, afterEat, 'carrot'),100 - afterEat.receipt.before.energy);
      sound(eaten,'eat',3);

      async function spendOneHit() {
        await key('Escape');
        await act(['camera','iso']);
        await key('x');
        await act(['hit','tree:1']);
        await key('i');
      }
      await spendOneHit();
      const beforeDrink = await snapshot();
      await arm(capturing);
      const afterDrink = await eat('juice');
      const drunk = await measured('drink');
      exactTransaction(beforeDrink, afterDrink, 'juice');
      sound(drunk,'drink',2);
      assert(!await page.locator(button('eat','juice')).count(),'Consumed drink is not in Bag');

      await spendOneHit();
      await key('Escape');
      await click('#btnToggleAudio');
      await key('i');
      const beforeMute = await snapshot();
      assert.equal(beforeMute.sound,false);
      await arm();
      const afterMute = await eat('mushroom');
      const silent = await measured('muted');
      exactTransaction(beforeMute, afterMute, 'mushroom');
      assert.deepEqual(silent.nodes,[]);
      assert(silent.peak < .001, 'Muted mix emitted audio: '+silent.peak);
      console.log('PASS: Bag bite + sip use quiet distinct cues; clamped recovery, full and mute verified.');
    });
  } finally {
    if(previousReport === undefined) delete process.env.REPORT;
    else process.env.REPORT = previousReport;
  }
}

module.exports = testFoodAudio;
if(require.main === module) testFoodAudio().catch(e => { console.error(e); process.exitCode = 1; });
