const { session } = require('./play');
const assert = require('node:assert/strict');

// Exercise persisted payloads, separate from the input-only campaign.
session(async ({ page, act, snapshot }) => {
  const legacy = await page.evaluate(() => {
    const data = getSerializableWorldPayload();
    data.version = '6.0.0';
    data.orderDone = true;
    data.gold = 177;
    delete data.brambleBeds;
    delete data.village;
    delete data.trackedQuest;
    for (const p of data.field) delete p.growAt;
    validateExport(data);
    return data;
  });
  const load = async (data) => {
    await page.evaluate((save) => localStorage.setItem('skyhaven_save_v2', JSON.stringify(save)), data);
    return act(['reload']);
  };
  let s = await load(legacy);
  assert.equal(s.trackedQuest, null);
  assert(s.brambleBeds.length===6 && s.brambleBeds.every(p=>p.status==='tilled'));
  assert(await page.evaluate(()=>{
    const data=getSerializableWorldPayload();data.brambleBeds[2]={...data.brambleBeds[2],status:'planted',cropType:'wheat',growAt:0};
    try{validateExport(data);return false}catch{return true}
  }));
  assert(s.orderDone && s.gold === 177 && s.village.delivered.includes(0));
  await act(['key', 'v']);
  await act(['click', '[data-page=orders]']);
  assert(await page.isDisabled('[data-action=order][data-key="0"]'));
  await act(['key', 'Escape']);
  const data = await page.evaluate(() => getSerializableWorldPayload());
  data.village.story.mira = 1;
  data.trackedQuest = 'story:mira:0';
  data.village.rep = 1;
  data.village.bag.carrot = 2;
  delete data.village.chest;
  delete data.village.seeds;
  delete data.village.seedDay;
  delete data.village.cellarDue;
  delete data.village.keepsakes;
  delete data.village.closings;
  delete data.village.shipped;
  data.field[2].growAt = Date.now() - 180000;
  s = await load(data);
  assert.equal(s.trackedQuest, null);
  assert.equal(s.village.rep, 1);
  assert.equal(s.village.bag.carrot, 2);
  assert.deepEqual(s.village.chest, {});
  assert.equal(s.field[2].status, 'ripe');
  const ok = await page.evaluate(() => {
    const data = getSerializableWorldPayload();
    validateExport(data);
    data.village.bag.carrot = -4;
    try {
      validateExport(data);
      return false;
    } catch {
      return state.village.bag.carrot === 2;
    }
  });
  assert(ok);
  await act(['camera', 'pasture']);
  const hitSheep = async () => {
    // Sheep wander behind trees; wait for the normal world ray to reach
    // the same visible animal, then use the original trusted input.
    const deadline = Date.now() + 12000;
    let sheep;
    do {
      sheep = (await snapshot()).targets['animal:0'];
      if (sheep?.click) return act(['hit', 'animal:0']);
      await page.waitForTimeout(100);
    } while (Date.now() < deadline);
    assert.fail('Fluffy Sheep never became reachable: ' + JSON.stringify(sheep));
  };
  const after = await hitSheep();
  const another = await hitSheep();
  assert(after.fedToday.includes('sheep'));
  assert.equal(another.gold, after.gold);
  const reloaded = await act(['reload']);
  assert(reloaded.fedToday.includes('sheep'));
  const dawn = await act(['click', '#btnNextDay']);
  assert.equal(dawn.gold, after.gold);
  assert.deepEqual(dawn.fedToday, []);
  const guild = await page.evaluate(() => getSerializableWorldPayload());
  guild.oresMined = 2;
  guild.trackedQuest = 'q_crystal';
  await load(guild);
  assert.match(await page.innerText('#trackedStep'), /Claim/);
  await act(['click', '#openTracked']);
  const claimed = await act(['click', '.questActions:has([data-track=q_crystal]) button:not([data-track])']);
  assert(claimed.quests.q_crystal);
  assert.equal(claimed.trackedQuest, null);
  assert.equal((await act(['reload'])).trackedQuest, null);
  console.log(
    'Legacy farm, chest migration, fulfilled daily order, passive crop growth and invalid export OK',
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
