'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawnSync}=require('node:child_process');
const root=fs.mkdtempSync(path.join(process.env.REPORT||os.tmpdir(),'route-compare-'));
const modes=['mouse','keyboard-lift','touch'];
const base=['frame-farm','plant-carrot','water-carrot','ride-to-cloudroot','gather-cloudroot-timber','return-via-lift','reload-save'];

function fixtures(label,modify){
  const fixture=path.join(root,label);
  for(const side of ['a','b'])for(const mode of modes){
    const names=mode==='touch'?base.toSpliced(3,0,'enable-dpad'):base;
    const run={mode,fixture:'synthetic receipt',harnessSha256:'0'.repeat(64),
      bundleSha256:(side==='a'?'1':'2').repeat(64),chromium:'synthetic',node:process.version,
      inputSurface:mode,viewport:{width:390,height:844},uncovered:[],
      boot:{status:'PASS',storageKeysBeforeGame:0},status:'PASS',
      stages:names.map(name=>({name,intent:name,status:'PASS',began:0,ended:10}))};
    modify?.(side,mode,run);
    const dir=path.join(fixture,side,mode);
    fs.mkdirSync(dir,{recursive:true});
    fs.writeFileSync(path.join(dir,'run.json'),JSON.stringify(run));
  }
  const out=path.join(fixture,'out');
  const exec=spawnSync(process.execPath,[path.join(__dirname,'compare-play-routes.js'),
    path.join(fixture,'a'),path.join(fixture,'b'),out],{encoding:'utf8'});
  return {out,exec};
}

try{
  const duplicate=fixtures('duplicate',(side,mode,run)=>{
    if(side==='b'&&mode==='mouse')run.stages.unshift({...run.stages[0],status:'PRODUCT_POSTCONDITION'});
  });
  assert.equal(duplicate.exec.status,1,'Malformed duplicate must not be accepted');
  assert.match(duplicate.exec.stderr,/Duplicate stage/);
  assert.equal(fs.existsSync(duplicate.out),false);
  const incomplete=fixtures('incomplete',(side,mode,run)=>{
    if(side==='b'&&mode==='mouse')run.stages.pop();
  });
  assert.equal(incomplete.exec.status,1,'Incomplete checkpoint set must not claim PASS');
  assert.match(incomplete.exec.stderr,/PASS run requires/);
  const failed=fixtures('failed',(side,mode,run)=>{
    if(side==='b'&&mode==='mouse'){
      run.status='FIXTURE';
      run.failedStage='unspecified';
    }
  });
  assert.equal(failed.exec.status,0,failed.exec.stderr);
  assert.match(failed.exec.stdout,/mouse: PASS \(7\/7 checkpoints\) → FIXTURE \(7\/7 checkpoints\)/);
  const html=fs.readFileSync(path.join(failed.out,'compare.html'),'utf8');
  assert.match(html,/Status sesi: <strong>FIXTURE<\/strong>/);
  assert.match(html,/Tahap gagal: unspecified/);
  const failedJson=JSON.parse(fs.readFileSync(path.join(failed.out,'compare.json'),'utf8')).rows[0];
  assert.equal(failedJson.after.result,'FIXTURE');
  assert.equal(failedJson.after.totals.pass,7);
  assert(failedJson.checkpoints.every(c=>!c.comparable&&c.pairedMs===null));
  const valid=fixtures('valid');
  assert.equal(valid.exec.status,0,valid.exec.stderr);
  const rows=JSON.parse(fs.readFileSync(path.join(valid.out,'compare.json'),'utf8')).rows;
  assert.deepEqual(rows.map(r=>r.after.totals.pass),[7,7,8]);
  assert(rows.every(r=>r.checkpoints.every(c=>c.comparable&&c.pairedMs.every(ms=>ms===10))));
  console.log('PASS 4 comparator controls: duplicate rejected, incomplete PASS rejected, failed run visible, valid timings paired');
}finally{
  fs.rmSync(root,{recursive:true,force:true});
}
