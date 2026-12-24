'use strict';
// Pure reporting: compare two sets of existing, exact, per-mode browser receipts.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const [before,after,out,iterationLog]=process.argv.slice(2);
assert(before&&after&&out,'usage: node tests/compare-play-routes.js <before dir> <after dir> <output dir> [iteration-log.json]');
const modes=['mouse','keyboard-lift','touch'];
const base=['frame-farm','plant-carrot','water-carrot','ride-to-cloudroot','gather-cloudroot-timber','return-via-lift','reload-save'];
const stages=mode=>mode==='touch'?[...base.slice(0,3),'enable-dpad',...base.slice(3)]:base;
const read=(root,mode)=>JSON.parse(fs.readFileSync(path.join(root,mode,'run.json')));
const statuses=new Set(['PASS','FIXTURE','UNREACHED','PRODUCT_POSTCONDITION','UNCLASSIFIED']);
const normalize=(run,mode,side)=>{
  const label=side+' '+mode;
  assert(statuses.has(run.status),label+': Invalid run status');
  assert(Array.isArray(run.stages),label+': Missing stage receipts');
  const planned=stages(mode),seen=new Map();
  for(const [i,item] of run.stages.entries()){
    assert(!seen.has(item.name),label+': Duplicate stage '+item.name);
    assert.equal(item.name,planned[i],label+': Unexpected or out-of-order stage');
    assert(statuses.has(item.status),label+': Invalid stage status for '+item.name);
    assert(Number.isFinite(item.began)&&Number.isFinite(item.ended)&&item.began>=0&&item.ended>=item.began,
      label+': Invalid duration for '+item.name);
    assert(typeof item.intent==='string'&&item.intent.trim(),label+': Missing stage intent for '+item.name);
    seen.set(item.name,item);
  }
  if(run.status==='PASS')assert(run.boot.status==='PASS'&&seen.size===planned.length&&run.stages.every(x=>x.status==='PASS'),
    label+': PASS run requires a passing boot and every planned stage to pass');
  return planned.map(name=>{
    const hit=seen.get(name);
    return {name,status:hit?.status||'NOT_RUN',intent:hit?.intent,
      elapsedMs:hit?hit.ended-hit.began:null,reason:hit?.error?.split('\n')[0]};
  });
};
const totals=arr=>({
  planned:arr.length,entered:arr.filter(x=>x.status!=='NOT_RUN').length,
  pass:arr.filter(x=>x.status==='PASS').length,
  fixture:arr.filter(x=>x.status==='FIXTURE').length,
  unreached:arr.filter(x=>x.status==='UNREACHED').length,
  product:arr.filter(x=>x.status==='PRODUCT_POSTCONDITION').length,
  unclassified:arr.filter(x=>x.status==='UNCLASSIFIED').length,
  notRun:arr.filter(x=>x.status==='NOT_RUN').length
});
const rows=modes.map(mode=>{
  const a=read(before,mode),b=read(after,mode);
  assert.match(a.harnessSha256,/^[0-9a-f]{64}$/);
  assert.match(a.bundleSha256,/^[0-9a-f]{64}$/);assert.match(b.bundleSha256,/^[0-9a-f]{64}$/);
  for(const key of ['harnessSha256','mode','fixture','chromium','node','inputSurface','viewport'])
    assert.deepEqual(a[key],b[key],mode+': no timing comparison across different '+key);
  assert.equal(a.mode,mode);
  assert.equal(a.boot.storageKeysBeforeGame,0);assert.equal(b.boot.storageKeysBeforeGame,0);
  const left=normalize(a,mode,'before'),right=normalize(b,mode,'after');
  return {mode,fixture:a.fixture,viewport:a.viewport,harness:a.harnessSha256,chromium:a.chromium,node:a.node,
    before:{label:a.buildLabel||a.bundleSha256,bundle:a.bundleSha256,result:a.status,failedStage:a.failedStage??null,totals:totals(left)},
    after:{label:b.buildLabel||b.bundleSha256,bundle:b.bundleSha256,result:b.status,failedStage:b.failedStage??null,totals:totals(right)},
    checkpoints:left.map((x,i)=>{
      const y=right[i];
      if(x.intent&&y.intent)assert.equal(x.intent,y.intent);
      const comparable=a.status==='PASS'&&b.status==='PASS'&&x.status==='PASS'&&y.status==='PASS'&&x.intent===y.intent;
      return {name:x.name,intent:x.intent||y.intent,before:x,after:y,comparable,
        pairedMs:comparable?[x.elapsedMs,y.elapsedMs]:null};
    }),uncovered:a.uncovered};
});
for(const side of ['before','after'])assert.equal(new Set(rows.map(x=>x[side].bundle)).size,1,'Use one pinned '+side+' product bundle across all modes');
assert.equal(new Set(rows.map(x=>x.harness)).size,1,'Do not combine different harness revisions');
assert.notEqual(rows[0].before.bundle,rows[0].after.bundle,'Product A/B requires two different pinned bundles');
const result={protocol:'same test code / authored Day 1 on fresh browser storage / one run per mode and variant',
  caveat:'Timing is one wall-clock observation including UI waits and evidence capture. It is not a performance claim.',
  rows,iterations:iterationLog?JSON.parse(fs.readFileSync(iterationLog)):[]};
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={pass:'Lulus',entered:'Tahap dimulai',fixture:'Masalah setup',unreached:'Tidak tercapai',product:'Hasil aplikasi menyimpang',unclassified:'Belum diklasifikasi',notRun:'Belum dijalankan'};
const meter=(n,max)=>'<meter min="0" max="'+max+'" value="'+n+'"></meter> '+n+'/'+max;
const sessionCell=side=>{
  const cols=['pass','entered','fixture','unreached','product','unclassified','notRun'];
  return '<td>Status sesi: <strong>'+esc(side.result)+'</strong><br>'+
    (side.failedStage?'Tahap gagal: '+esc(side.failedStage)+'<br>':'')+
    cols.map(c=>esc(labels[c])+': '+meter(side.totals[c],side.totals.planned)).join('<br>')+'</td>';
};
const summaries=rows.map(r=>'<tr><th>'+esc(r.mode)+'</th>'+sessionCell(r.before)+sessionCell(r.after)+'</tr>').join('');
const duration=(c,i)=>c.comparable
  ? '<meter min="0" max="'+Math.max(...c.pairedMs,1)+'" value="'+c.pairedMs[i]+'"></meter> '+c.pairedMs[i]+' ms'
  : '';
const durations=rows.flatMap(r=>r.checkpoints.map(c=>'<tr><td>'+esc(r.mode)+'</td><th>'+esc(c.name)+'</th><td>'+
  esc(c.before.status)+' '+duration(c,0)+'</td><td>'+esc(c.after.status)+' '+duration(c,1)+'</td></tr>')).join('');
const history=result.iterations.map(x=>'<li><strong>'+esc(x.mode)+'</strong> '+esc(x.diagnosis)+' → '+esc(x.adjustment)+' → '+esc(x.rerun)+'</li>').join('');
const html='<!doctype html><html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Skyhaven: uji rute A/B</title>'
  +'<style>body{font:16px system-ui;margin:2rem auto;padding:0 1rem;max-width:960px;color:#e8eee9;background:#13251e}table{border-collapse:collapse;width:100%;margin:1rem 0}td,th{border-bottom:1px solid #76927d;padding:.5rem;text-align:left;vertical-align:top}code{overflow-wrap:anywhere}meter{width:7em}</style>'
  +'<h1>Skyhaven: uji rute A/B</h1><p>Kedua build memakai alat uji, browser, mode kontrol, dan save baru Hari 1 yang sama. Satu percobaan per mode pada setiap build.</p><p>Waktu mencakup tunggu UI dan pencatatan bukti. Ini observasi, bukan klaim performa.</p>'
  +'<p>Sebelum <code>'+esc(rows[0].before.label)+' · '+esc(rows[0].before.bundle)+'</code><br>Sesudah <code>'+esc(rows[0].after.label)+' · '+esc(rows[0].after.bundle)+'</code><br>Versi alat uji <code>'+esc(rows[0].harness)+'</code></p>'
  +'<h2>Cakupan per mode kontrol</h2><table><tr><th>Mode</th><th>Sebelum</th><th>Sesudah</th></tr>'+summaries+'</table>'
  +'<h2>Waktu per tahap</h2><p>Hanya dibandingkan jika kedua sesi dan tahap yang sama lulus. Dua batang per tahap memakai skala yang sama.</p><table><tr><th>Mode</th><th>Tahap</th><th>Sebelum</th><th>Sesudah</th></tr>'+durations+'</table>'
  +'<h2>Temuan, koreksi, uji ulang</h2><ul>'+history+'</ul><h2>Di luar cakupan</h2><ul>'+rows[0].uncovered.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></html>';
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,'compare.json'),JSON.stringify(result,null,2)+'\n');
fs.writeFileSync(path.join(out,'compare.html'),html+'\n');
const outcome=side=>side.result+' ('+side.totals.pass+'/'+side.totals.planned+' checkpoints)';
console.log(rows.map(x=>x.mode+': '+outcome(x.before)+' → '+outcome(x.after)).join('\n'));
