// A recovery scenario. Set only the starting resources in a saved farm, then
// play through seven real dawns with browser input and no purchases.
const assert = require('node:assert/strict');
const { session } = require('./play');

session(async ({page,act,shot}) => {
  await page.evaluate(()=>{
    const save=getSerializableWorldPayload();
    save.gold=0;
    save.village.energy=0;
    save.village.restAt=Date.now();
    localStorage.setItem('skyhaven_save_v2',JSON.stringify(save));
  });
  const start=await act(['reload']);
  assert.equal(start.gold,0);
  assert.equal(start.village.energy,0);
  await act(['camera','farm']);
  await act(['tool','seed_popberry']);
  const blocked=await act(['hit','plot:20']);
  assert.equal(blocked.field[20].cropType,null);
  const targets=[20,21,22,23,24,15,16];
  const click=selector=>act(['click',selector]);
  for (const i of targets) {
    const morning=await click('#btnNextDay');
    assert.equal(morning.village.energy,100);
    assert.equal(morning.gold,35*(morning.level-start.level));
    await act(['key','v']);
    await click('[data-page=trade]');
    const pouch=await click('[data-action=pouch]');
    const crop=morning.season.crop;
    assert.equal(pouch.village.seeds[crop],2);
    await click('[data-action=plant]');
    const planted=await act(['hit','plot:'+i]);
    assert.equal(planted.field[i].cropType,crop);
    assert.equal(planted.village.seeds[crop],1);
    // Level-ups can grant 35G even with no sales or purchases.
    assert.equal(planted.gold,morning.gold+35*(planted.level-morning.level));
    assert.deepEqual(planted.village.bought,{});
  }
  const after=await act(['reload']);
  assert.equal(after.day,8);
  assert.equal(after.season.crop,'sunflower');
  assert.equal(after.field[20].status,'ripe');
  assert.equal(after.village.seeds.popberry,1);
  assert.equal(after.village.seeds.sunflower,1);
  await act(['camera','farm']);
  await act(['key','4']);
  const picked=await act(['hit','plot:20']);
  assert.equal(picked.village.bag.popberry,1);
  await act(['key','v']);
  await click('[data-page=trade]');
  const sale=await click('[data-action=sell][data-key=popberry]');
  assert.equal(sale.gold,picked.gold+24);
  await shot('first-sale');
  console.log('Zero gold and energy, seven dawns without purchases, season rollover, regrowth and first sale OK');
}).catch(e=>{console.error(e);process.exitCode=1});
