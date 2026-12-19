const { session } = require('./play');
const assert = require('node:assert/strict');

// Exercise persisted payloads, separate from the input-only campaign.
session(async ({ page, act }) => {
  const legacy = await page.evaluate(() => {
    const data = getSerializableWorldPayload();
    data.version = '6.0.0';
    data.orderDone = true;
    data.gold = 177;
    delete data.village;
    for (const p of data.field) delete p.growAt;
    validateExport(data);
    return data;
  });
  const load = async (data) => {
    await page.evaluate((save) => localStorage.setItem('skyhaven_save_v2', JSON.stringify(save)), data);
    return act(['reload']);
  };
  let s = await load(legacy);
  assert(s.orderDone && s.gold === 177 && s.village.delivered.includes(0));
  await act(['key', 'v']);
  await act(['click', '[data-page=orders]']);
  assert(await page.isDisabled('[data-action=order][data-key="0"]'));
  await act(['key', 'Escape']);
  const data = await page.evaluate(() => getSerializableWorldPayload());
  data.village.story.mira = 1;
  data.village.rep = 1;
  data.village.bag.carrot = 2;
  delete data.village.chest;
  data.field[2].growAt = Date.now() - 180000;
  s = await load(data);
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
  const after = await act(['hit', 'animal:0']);
  const another = await act(['hit', 'animal:0']);
  assert(after.fedToday.includes('sheep'));
  assert.equal(another.gold, after.gold);
  const reloaded = await act(['reload']);
  assert(reloaded.fedToday.includes('sheep'));
  const dawn = await act(['click', '#btnNextDay']);
  assert.equal(dawn.gold, after.gold);
  assert.deepEqual(dawn.fedToday, []);
  console.log(
    'Legacy farm, chest migration, fulfilled daily order, passive crop growth and invalid export OK',
  );
}).catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
