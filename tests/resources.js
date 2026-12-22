const assert = require('node:assert/strict');
const {session}=require('./play');
const {assertNoWorkEnergyChange}=require('./resource-energy-witness');

session(async ({page,act,shot,snapshot}) => {
  const press = key => act(['key', key]);
  const click = selector => act(['click', selector]);
  const target = id => act(['hit', id]);
  const resource = page.locator('#resourceFocus');
  const detail = page.locator('#resourceDetails');
  const saved = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('skyhaven_save_v2')));
  const timerOf = async name => (await saved()).resourceCooldowns[name];
  const waitFor = text => page.waitForFunction(t => {
    const el = document.getElementById('resourceFocus');
    return el && !el.hidden && el.textContent.includes(t);
  }, text, {timeout:4000});
  const ready = await snapshot();
  await press('x');
  await target('tree:1');
  await waitFor('2 hits left');
  assert.equal((await snapshot()).trees[1],2);
  assert.equal((await snapshot()).wood, ready.wood);
  await shot('01-oak-progress');
  await act(['reload']);
  assert.equal((await snapshot()).trees[1],2,'partial hits must persist');
  await press('x');
  await target('tree:1'); await waitFor('1 hit left');
  await target('tree:1'); await waitFor('Regrows in');
  const oakBefore=await detail.innerText();
  await page.waitForFunction(text=>document.querySelector('#resourceDetails').textContent!==text, oakBefore);
  const cut = await snapshot();
  assert.equal(cut.wood, ready.wood+3);
  const oak = await timerOf('tree/-8.8/5.1');
  assert(oak > Date.now(), 'resource deadline persisted');
  await shot('02-oak-stump-countdown');
  const beforeSpam = await snapshot();
  await assertNoWorkEnergyChange(page,async()=>{
    for(let i=0;i<3;i++) await target('tree:1');
  },'Spent oak hits must not cost or grant energy');
  const afterSpam = await snapshot();
  assert.equal(afterSpam.wood,beforeSpam.wood);
  assert.equal(afterSpam.village.skills.wood,beforeSpam.village.skills.wood);
  assert.equal(await timerOf('tree/-8.8/5.1'),oak);

  await press('x'); // Wrong tool for ore cannot damage it or spend energy.
  await assertNoWorkEnergyChange(page,async()=>{
    await target('ore:0'); await waitFor('Pickaxe');
  },'Wrong-tool ore hit must not cost or grant energy');
  const afterWrong=await snapshot();
  assert.equal(afterWrong.rocks[0],2);
  await press('z');
  await target('ore:0'); await waitFor('1 hit left');
  assert.equal((await snapshot()).ore,ready.ore);
  await shot('03-vein-progress');
  await target('ore:0'); await waitFor('Regrows in');
  const oreDeadline=await timerOf('ore/-2/-7.4');
  assert(oreDeadline > oak);
  assert.equal((await snapshot()).ore,ready.ore+2);
  await shot('04-spent-vein-countdown');

  // Next Day advances the farm calendar, not a real timer.
  await click('#btnNextDay');
  let state = await snapshot();
  assert.deepEqual([state.trees[1],state.rocks[0]],[0,0]);
  await act(['reload']);
  assert.equal(await timerOf('tree/-8.8/5.1'),oak);
  assert.equal(await timerOf('ore/-2/-7.4'),oreDeadline);
  await target('tree:1'); await waitFor('Regrows in');
  // Advance only the clock in a disposable browser to verify offline expiry.
  await page.addInitScript(() => {
    const wallTime=Date.now.bind(Date);
    Date.now=()=>wallTime()+120000;
  });
  state = await act(['reload']);
  assert.deepEqual([state.trees[1],state.rocks[0]],[3,2]);
  assert.equal(Object.keys((await saved()).resourceCooldowns).length,0);
  assert.deepEqual([state.wood,state.ore],[ready.wood+3,ready.ore+2]);
  await press('x'); await target('tree:1'); await waitFor('2 hits left');
  assert(await resource.isVisible());
  console.log('Resource browser: correct hits; remaining hits; real tick; spent nodes; no duplicate yield/energy/XP; dawn, reload, elapsed-offline and reuse.');
}).catch(err => {console.error(err);process.exitCode=1});
