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
  const readBeds=()=>page.evaluate(()=>({now:Date.now(),beds:brambleGarden.beds,
    ripeStage:CROPS.popberry.stages,energy:state.village.energy,gold:state.gold,
    farmSkill:state.village.skills.farm,level:state.cozyLevel,xp:state.cozyXp,
    saved:JSON.parse(localStorage.getItem(localKey('skyhaven_save_v2')))?.brambleBeds}));
  function assertBedProgress(bed,expected,now,ripeStage,i){
    if(bed.status==='ripe'){
      assert(now>=expected.growAt,'Bed '+i+' cannot ripen before its recorded deadline');
      assert.deepEqual(bed,{...expected,status:'ripe',stage:ripeStage,growAt:0},
        'Bed '+i+' reached maturity without losing its crop');
    }else{
      assert.deepEqual(bed,expected,'Bed '+i+' retains its exact deadline and crop while planted');
    }
  }
  // Six sequential native watering animations can take over 45 seconds on
  // software rendering. Record each real deadline instead of requiring every
  // previously watered bed to still be planted after the last action.
  await act(['choose','#gardenTool','water']);
  const wetBeds=[];
  for(const [i,id] of ids.entries()){
    const before=await readBeds(),prior=before.beds[i];
    assert.equal(prior.status,'planted');
    assert.equal(prior.watered,false);
    await hit(id);
    const after=await readBeds(),bed=after.beds[i];
    assert.equal(bed.status,'planted');
    assert.equal(bed.cropType,'popberry');
    assert.equal(bed.watered,true);
    assert.equal(bed.stage,after.ripeStage-1);
    assert(bed.growAt>after.now && bed.growAt<=after.now+45000,
      'Bed '+i+' has an actual watered deadline within 45 seconds');
    assert(bed.growAt>=Math.min(prior.growAt,before.now+45000),'One watering cannot accelerate beyond its deadline');
    assert.equal(after.farmSkill,before.farmSkill+1,'Each native watering applies exactly once');
    assert.equal(after.level*100+after.xp,before.level*100+before.xp+8,
      'One watering earns exactly its eight Cozy XP');
    assert.equal(after.gold-before.gold,35*(after.level-before.level),
      'Watering awards only the legitimate Cozy level-up gold');
    assert.deepEqual(after.saved[i],bed,'Each water action saves the original deadline');
    wetBeds.push(bed);
    if(i===1){
      // Repeat while this crop is newly watered. Explicit Water must never
      // silently turn into a harvest if real time passes.
      const baseline=after;
      for(let n=0;n<3;n++)await hit(id);
      const repeated=await readBeds();
      assertBedProgress(repeated.beds[i],bed,repeated.now,repeated.ripeStage,i);
      assert.equal(repeated.gold,baseline.gold);
      assert.equal(repeated.farmSkill,baseline.farmSkill);
      assert.equal(repeated.level,baseline.level);
      assert.equal(repeated.xp,baseline.xp);
      assert(repeated.energy>=baseline.energy);
      assert.match(await page.innerText('#bedState'),
        repeated.beds[i].status==='ripe'?/Ready to harvest/:/Watered.+s/);
    }
  }
  const wet=await readBeds();
  assert.equal(wet.beds.length,6);
  for(const [i,bed] of wet.beds.entries())assertBedProgress(bed,wetBeds[i],wet.now,wet.ripeStage,i);
  assert.deepEqual(wet.saved,wet.beds,'All six watered beds and natural maturity are saved');
  await shot('watered-six');await act(['reload']);
  await act(['camera','falls']);await act(['hit','ferry:0']);await click('[data-sail=bramble]');
  const restored=await readBeds();
  assert.equal(restored.beds.length,wetBeds.length,'All six beds restored');
  for(const [i,bed] of restored.beds.entries())
    assertBedProgress(bed,wetBeds[i],restored.now,restored.ripeStage,i);
  assert.deepEqual(restored.saved,restored.beds,'Reload retains the observed crop state');
  const before=await snap();const basket=await hit('gather');
  assert.equal((basket.village.bag.popberry||0)-(before.village.bag.popberry||0),2);
  assert(await page.isDisabled('#visitGather'));await click('#visitOther');
  assert.equal((await snap()).visiting,'copper');await click('#visitOther');
  await page.waitForFunction(()=>brambleGarden.beds.every(p=>p.status==='ripe'),null,{timeout:90000});
  await shot('six-ripe');const ripe=await snap();
  await act(['choose','#gardenTool','harvest']);
  const regrowing=[];
  for(const [i,id] of ids.entries()){
    const current=await hit(id),bed=current.brambleBeds[i];
    assert.equal(current.harvested,ripe.harvested+i+1,'Each native harvest is counted exactly once');
    assert.equal(bed.status,'planted');
    assert.equal(bed.cropType,'popberry');
    assert.equal(bed.watered,false);
    assert.equal(bed.stage,1);
    assert(bed.growAt>0,'Each harvested bush receives a regrowth deadline');
    regrowing.push(bed);
  }
  s=await snap();assert.equal(s.harvested-ripe.harvested,6);
  const final=await readBeds();
  for(const [i,bed] of final.beds.entries())assertBedProgress(bed,regrowing[i],final.now,final.ripeStage,i);
  const bounty=ids.reduce((n,_,i)=>n+1+Number(ripe.season.crop==='popberry' && ripe.season.row===Math.floor(i/3)),0);
  assert.equal(s.village.bag.popberry-ripe.village.bag.popberry,bounty,'Apply home seasonal row bonus exactly once');
  console.log('Six legal harvests, '+bounty+' berries including the seasonal row bonus.');
  await act(['resize',390,844]);await shot('phone-beds');await click('#visitHome');assert.equal((await snap()).visiting,null);
  console.log('Native ferry → both destinations → home, locked trail, one daily basket, six plant/water/real deadlines/harvest, independent home field, saved reload and mobile home OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
