const assert=require('node:assert/strict');
const {session}=require('./play');
const {assertNoWorkEnergyChange}=require('./resource-energy-witness');
session(async ({page,act,shot,snapshot})=>{
  const run=(...args)=>act(args);
  const save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skyhaven_save_v2')));
  const count=(state,key)=>(state.village.bag[key]||0)+(state.village.chest[key]||0);
  const need=async text=>page.waitForFunction(value=>!document.querySelector('#resourceFocus').hidden &&
      document.querySelector('#resourceDetails').textContent.includes(value),text,{timeout:5000});
  const stock=await snapshot();
  await run('camera','cottage');
  await run('hit','beehive:0');
  await need('Honey in');
  assert.equal(count(await snapshot(),'honey'),count(stock,'honey')+1);
  const h=(await save()).resourceCooldowns['beehive/8.8/-2.2'];
  const preHoney=await snapshot();
  await assertNoWorkEnergyChange(page,()=>run('hit','beehive:0'),'Spent beehive tap must not cost or grant energy');
  assert.equal(count(await snapshot(),'honey'),count(preHoney,'honey'));
  assert.equal((await save()).resourceCooldowns['beehive/8.8/-2.2'],h);
  await shot('05-beehive-cooldown');

  await run('camera','sakura');
  await run('hit','mushroom:0');
  await need('Regrows in');
  assert.equal(count(await snapshot(),'mushroom'),count(stock,'mushroom')+1);
  await shot('06-spent-mushroom');
  const spent=await save();
  assert(spent.resourceCooldowns['mushroom/-15.2/-2.2'] > Date.now());
  await run('click','#btnNextDay');
  const dawn=await snapshot();
  assert.equal(dawn.targets['beehive:0'].ready,false);
  assert.equal(dawn.targets['mushroom:0'].ready,false);
  const reloaded = await run('reload');
  assert.equal(reloaded.targets['beehive:0'].ready,false);
  assert.equal(reloaded.targets['mushroom:0'].ready,false);
  assert.deepEqual((await save()).resourceCooldowns,spent.resourceCooldowns);

  // v7 save fixture: prior builds lacked resourceCooldowns but did keep charges.
  await page.evaluate(()=>{
    const s = JSON.parse(localStorage.getItem('skyhaven_save_v2'));
    delete s.resourceCooldowns;
    s.trees[1]=0;
    s.rocks[0]=1;
    localStorage.setItem('skyhaven_save_v2',JSON.stringify(s));
  });
  void await run('reload');
  const migrated = await save();
  assert(migrated.resourceCooldowns['tree/-8.8/5.1'] > Date.now());
  assert(migrated.resourceCooldowns['beehive/8.8/-2.2'] > Date.now());
  assert(migrated.resourceCooldowns['mushroom/-15.2/-2.2'] > Date.now());
  assert(!Object.hasOwn(migrated.resourceCooldowns,'ore/-2/-7.4'));
  assert.equal(migrated.rocks[0],1);
  void await run('reload');
  assert.deepEqual((await save()).resourceCooldowns,migrated.resourceCooldowns);

  await page.addInitScript(()=>{
    const now=Date.now.bind(Date); Date.now=()=>now()+95000;
  });
  const ripened=await run('reload');
  assert.equal(ripened.targets['beehive:0'].ready,true);
  assert.equal(ripened.targets['mushroom:0'].ready,true);
  assert.equal(ripened.trees[1],3);
  assert.equal(ripened.rocks[0],1);
  assert.equal(count(ripened,'honey'),count(preHoney,'honey'));
  assert.equal(count(ripened,'mushroom'),count(stock,'mushroom')+1);
  console.log('PASS: world honey and mushroom pickups, single awards, independent clocks, legacy depletion/partial saving, no reload restart.');
}).catch(err=>{console.error(err);process.exitCode=1});
