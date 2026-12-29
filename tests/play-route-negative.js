'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const dir=path.resolve(process.env.REPORT||'test-results/play-route-negative');
const run=(suffix,forced)=>{
  const out=path.join(dir,suffix);
  const child=spawnSync(process.execPath,[path.join(__dirname,'play-route.js')],{
    env:{...process.env,...forced,REPORT:out},encoding:'utf8',timeout:60000,
  });
  assert.equal(child.status,1,'Negative play route must stop (stdout: '+child.stdout+'; stderr: '+child.stderr+')');
  return {out,failure:JSON.parse(fs.readFileSync(path.join(out,'failure.json'))),run:JSON.parse(fs.readFileSync(path.join(out,'run.json')))};
};
const {out,failure,run:report}=run('masked-target',{PLAY_MODE:'masked-target',PLAY_BUNDLE_SHA:''});
assert.equal(failure.classification,'UNREACHED');
assert.equal(failure.stage,'masked-world-target');
assert.match(failure.fixture,/Day 1/);
assert.match(failure.bundleSha256,/^[0-9a-f]{64}$/);
assert.equal(failure.screenshot,'failure.png');
assert(fs.statSync(path.join(out,failure.screenshot)).size>500);
assert(fs.statSync(path.join(out,'timeline.json')).size>20);
assert.equal(report.attempts.at(-1).status,'UNREACHED');
assert.deepEqual(report.attempts.at(-1).inputs,[],'Do not try a blind click on a reported inaccessible target');
assert(report.attempts.at(-1).observed.probe.misses.some(m=>m.reason==='outside-world-surface'));
const bad=run('wrong-bundle-sha',{PLAY_MODE:'mouse',PLAY_BUNDLE_SHA:'0'.repeat(64)});
assert.equal(bad.failure.classification,'FIXTURE');
assert.equal(bad.failure.stage,'boot');
assert.equal(bad.run.boot.step,'read-bundle');
assert.equal(bad.failure.screenshot,null,'No fake screenshot before browser exists');
console.log('PASS negative harness controls: known masked target is UNREACHED with evidence, bad bundle is FIXTURE before browser launch');
