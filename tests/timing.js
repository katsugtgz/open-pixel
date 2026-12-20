// Optional instrumented run. Times reflect this browser and device. The probe
// observes input, pose and sound dispatch and never advances the simulation.
const { session } = require('./play');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

session(async ({page, act, dir}) => {
  await page.evaluate(() => {
    const log = window.timeline = [];
    let sample, start;
    const elapsed = () => Math.round(performance.now() - start);
    byId('webglCanvas').addEventListener('pointerdown', () => {
      start = performance.now();
      sample = { poses: [], cues: [] };
      log.push(sample);
    }, true);
    const play = playSfx;
    playSfx = function(type,...args) {
      if (sample && ['footstep','seed','water','harvest','swing','mine','chop'].includes(type))
        sample.cues.push({type, ms:elapsed(), tool:farmerObj.toolSprite.visible});
      return play(type,...args);
    };
    function frame(){
      if (sample) {
        const f = farmerObj;
        if (f.walking) sample.walkMs ??= elapsed();
        if (f.acting && f.toolSprite.visible) {
          sample.poses.push({ms:elapsed(), angle:+f.toolSprite.material.rotation.toFixed(3)});
        } else if (sample.poses.length) {
          sample.idleMs = elapsed();
          sample = null;
        }
      }
      requestAnimationFrame(frame);
    }
    frame();
  });
  await act(['camera','farm']);
  await act(['tool','seed_popberry']);
  await act(['hit','plot:20']);
  await act(['key','3']);
  await act(['hit','plot:20']);
  await act(['hit','plot:20']);
  await act(['key','4']);
  await act(['hit','plot:20']);
  await act(['camera','iso']);
  await act(['key','x']);
  await act(['hit','tree:1']);
  await act(['key','z']);
  await act(['hit','ore:0']);
  const samples = await page.evaluate(()=>window.timeline);
  fs.writeFileSync(path.join(dir,'timing.json'), JSON.stringify(samples,null,2));
  const expected = ['seed','water','water','harvest','chop','mine'];
  assert.equal(samples.length,expected.length);
  const results = samples.map(({walkMs,poses,cues,idleMs},i)=>{
    const impacts = cues.filter(c=>c.type===expected[i]);
    assert.equal(impacts.length,1,expected[i]+' should have one impact');
    const impact = impacts[0];
    assert(impact.tool && impact.ms <= idleMs,expected[i]+' must sound during the action');
    assert(new Set(poses.map(p=>p.angle)).size >= 2,expected[i]+' should visibly change pose');
    return {action:impact.type, walkMs, firstPoseMs:poses[0].ms, cueMs:impact.ms, idleMs, frames:poses.length};
  });
  console.table(results);
}).catch(e=>{console.error(e);process.exitCode=1});
