const assert=require('node:assert/strict');
const {session}=require('./play');
session(async ({act,page,shot})=>{
  const click=s=>act(['click',s]), hit=s=>act(['approach',s]);
  if(process.env.PROBE_BASELINE){
    await act(['key','v']);await click('[data-page=travel]');await click('[data-action=travel][data-key=bramble]');
    const before=await act(['state']);await shot('before-click');
    const picked=await hit('gather');await shot('after-click');
    assert.equal(picked.village.energy,before.village.energy-2);assert.equal(picked.village.bag.popberry,2);
    console.log('World click picked two berries for two energy; daily command disabled:',await page.isDisabled('#visitGather'));
    console.log('Bramblebank world targets:',Object.keys(picked.district.targets));
    assert.equal(Object.keys(picked.district.targets).filter(x=>x.startsWith('bed:')).length,6,'Six individually interactive farm beds required');
    return;
  }
  const snap=()=>act(['state']);
  await act(['camera','falls']);
  const initial=await snap();assert(initial.targets['ferry:0']?.click,'Visible ferry sign by pier');
  await shot('home-ferry-sign');await act(['hit','ferry:0']);
  assert(await page.isVisible('#ferryBoard'));await shot('route-board');
  await click('[data-sail=copper]');assert.equal((await snap()).visiting,'copper');
  await click('[data-zone=lookout]');assert.match((await snap()).visitMessage,/closed/);
  await click('#visitHome');await act(['hit','ferry:0']);await click('[data-sail=bramble]');
  let s=await snap();assert.equal(s.visiting,'bramble');const homeField=s.field;
  console.log('Wharf targets',Object.fromEntries(Object.entries(s.district.targets).map(([id,t])=>[id,t.visible])));
  const ids=Array.from({length:6},(_,i)=>'bed:'+i);
  assert(ids.every(id=>s.district.targets[id]?.visible),'Six plots visible on arrival');
  await shot('arrival-six-beds');
  const money=s.gold;
  const point=s.district.targets['bed:0'];
  await page.mouse.click(point.x,point.y);await page.waitForFunction(()=>district.current?.actionName==='seed:0'&&district.current.pulse>.62);
  await shot('seed-toss-into-bed');await page.waitForFunction(()=>!journey.walking);
  for(const id of ids.slice(1))await hit(id);
  s=await snap();assert(s.brambleBeds.every(p=>p.status==='planted'&&p.cropType==='popberry'&&!p.watered));
  assert.equal(s.gold,money-6*12);assert.deepEqual(s.field.map(p=>p.cropType),homeField.map(p=>p.cropType));
  for(const id of ids)await hit(id);
  s=await snap();assert(s.brambleBeds.every(p=>p.watered&&p.status==='planted'));
  const wetBeds=s.brambleBeds;
  const due=wetBeds.map(p=>p.growAt);const energy=s.village.energy,wetGold=s.gold;
  const savedWet=await page.evaluate(()=>JSON.parse(localStorage.getItem(localKey('skyhaven_save_v2')))?.brambleBeds);
  assert.deepEqual(savedWet,wetBeds,'All six watered beds and original deadlines are saved');
  for(let n=0;n<3;n++)await hit('bed:1');
  s=await snap();assert.deepEqual(s.brambleBeds.map(p=>p.growAt),due);
  assert.equal(s.gold,wetGold);assert(s.village.energy>=energy);assert.match(await page.innerText('#bedState'),/Watered.+s/);
  await shot('watered-six');await act(['reload']);
  await act(['camera','falls']);await act(['hit','ferry:0']);await click('[data-sail=bramble]');
  const restored=await page.evaluate(()=>({now:Date.now(),beds:brambleGarden.beds,ripeStage:CROPS.popberry.stages}));
  assert.equal(restored.beds.length,wetBeds.length,'All six beds restored');
  for(const [i,bed] of restored.beds.entries()){
    const expected=wetBeds[i];
    if(bed.status==='ripe'){
      assert(restored.now>=expected.growAt,'Bed '+i+' cannot ripen before its saved deadline');
      assert.deepEqual(bed,{...expected,status:'ripe',stage:restored.ripeStage,growAt:0},'Bed '+i+' reached maturity without losing its crop');
    }else{
      assert.deepEqual(bed,expected,'Bed '+i+' retains its exact saved deadline and crop while planted');
    }
  }
  const before=await snap();const basket=await hit('gather');
  assert.equal((basket.village.bag.popberry||0)-(before.village.bag.popberry||0),2);
  assert(await page.isDisabled('#visitGather'));await click('#visitOther');
  assert.equal((await snap()).visiting,'copper');await click('#visitOther');
  await page.waitForFunction(()=>brambleGarden.beds.every(p=>p.status==='ripe'),null,{timeout:90000});
  await shot('six-ripe');const ripe=await snap();
  for(const id of ids)await hit(id);
  s=await snap();assert.equal(s.harvested-ripe.harvested,6);assert(s.brambleBeds.every(p=>p.status==='planted'&&!p.watered));
  const bounty=ids.reduce((n,_,i)=>n+1+Number(ripe.season.crop==='popberry' && ripe.season.row===Math.floor(i/3)),0);
  assert.equal(s.village.bag.popberry-ripe.village.bag.popberry,bounty,'Apply home seasonal row bonus exactly once');
  console.log('Six legal harvests, '+bounty+' berries including the seasonal row bonus.');
  await act(['resize',390,844]);await shot('phone-beds');await click('#visitHome');assert.equal((await snap()).visiting,null);
  console.log('Native ferry → both destinations → home, locked trail, one daily basket, six plant/water/real deadlines/harvest, independent home field, saved reload and mobile home OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
