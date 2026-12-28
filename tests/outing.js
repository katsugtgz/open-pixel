// One continuous first-day outing. No advances of the clock, save edits,
// extra watering or Next day. Use actual elapsed time on the ferry.
const assert = require('node:assert/strict');
const {session} = require('./play');
session(async ({act,page,shot})=>{
  const click = selector=>act(['click',selector]);
  const key = k=>act(['key',k]);
  const tab = name=>click('[data-page='+name+']');
  const board = stop=>click('[data-action=travel][data-key='+stop+']');
  await act(['camera','farm']);
  await act(['tool','seed_popberry']);
  await act(['hit','plot:20']);
  await key('3');
  const start = await act(['hit','plot:20']);
  assert.equal(start.field[20].stage,1);
  assert.equal(start.field[20].status,'planted');
  assert.equal(start.field[20].watered,true);
  const deadline=await page.evaluate(()=>({now:Date.now(),at:economy.ripensAt(plots[20])}));
  const harvestAt=deadline.at;
  assert(Number.isFinite(harvestAt)&&harvestAt>deadline.now&&harvestAt-deadline.now<=45000,
    'The watered crop has a real harvest deadline within 45 seconds');
  await key('v');
  await tab('farm');
  await click('[data-action=clock]');
  await tab('travel');
  await click('[data-track=q_cellar]');
  // A later starter crop can replace the latest-crop caption. Observe the
  // actual rendered green Pop Berry marker from the start of the first visit.
  await page.evaluate(deadline=>{
    window.__outingBerryReady=null;
    const observe=()=>{
      const now=Date.now();
      if(now>deadline+5000)return;
      const clock=document.querySelector('.outingClock.ready');
      if(plots[20].status==='ripe' && clock?.offsetWidth && clock.offsetHeight &&
        !document.hidden && clock.textContent.includes('Pop Berry')){
        window.__outingBerryReady={at:now,text:clock.textContent};
        return;
      }
      requestAnimationFrame(observe);
    };
    requestAnimationFrame(observe);
  },harvestAt);
  await board('bramble');
  assert.equal(await page.locator('.outingClock.ready').count(),0);
  await click('#visitGather');
  await click('[data-zone=house]');
  await click('#visitTalk');
  await click('[data-gift=wood]');
  await click('#visitOther');
  const honey = await click('#visitGather');
  assert.equal(honey.village.bag.honey,1);
  assert.equal(honey.village.bag.popberry,2);
  // This trip has not returned Home yet. A crop can ripen before the wine
  // workshop on a slow renderer; a later ferry ticket starts a new clock.
  await click('[data-zone=house]');
  await act(['resize',360,740]);
  const remaining=await page.evaluate(deadline=>deadline-Date.now(),harvestAt);
  await page.waitForFunction(()=>plots[20].status==='ripe' && window.__outingBerryReady,null,
    {timeout:Math.min(50000,Math.max(5000,remaining+5000))});
  const witness=await page.evaluate(()=>window.__outingBerryReady);
  assert(witness.at>=harvestAt&&witness.at<=harvestAt+5000,
    'Fresh Pop Berry appeared at its actual deadline');
  assert(witness.text.includes('Pop Berry ripe'));
  assert.equal(await page.locator('.outingClock').count(),1);
  assert(await page.isVisible('.outingClock.ready'));
  await shot('ripe');
  await act(['resize',1200,800]);
  await click('[data-zone=yard]');
  await click('#visitMake');
  await click('#winePlan summary');
  await click('[data-action=start][data-key=wine]');
  await tab('trade');
  await click('#freightBook summary');
  await act(['choose','#quoteKey','wine']);
  assert.match(await page.innerText('#quoteHistory'),/115G/);
  await tab('make');
  const made=await click('[data-action=take][data-key=wine]');
  await tab('travel');
  assert.equal((await board('ticket')).visiting,'copper');
  const paid=await click('#visitTalk');
  assert.equal(paid.gold,made.gold+165);
  assert.equal(paid.village.vintages,1);
  await click('[data-zone=house]');
  await act(['resize',360,740]);
  await shot('workshop');
  // Boarding with an already-ripe crop must show the real ready count,
  // not incorrectly call that crop a new harvest during this second visit.
  const clock=await page.evaluate(()=>({status:plots[20].status,
    ripe:plots.filter(p=>p.status==='ripe').length,
    text:outingClock?.button.textContent,title:outingClock?.button.title,
    ready:outingClock?.button.classList.contains('ready'),fresh:outingClock?.fresh,
    tracksBerry:outingClock?.growing.has(plots[20])}));
  assert.equal(clock.status,'ripe');
  assert.equal(clock.title.split(' · ')[0],clock.ripe+' ripe');
  assert(clock.text.endsWith(' · Back to field'));
  assert(!clock.tracksBerry&&!clock.fresh.includes('popberry')&&!clock.text.includes('Pop Berry ripe'));
  assert.equal(clock.ready,clock.fresh.length>0,'Only crops ripening on this visit may mark the clock fresh');
  assert.equal(await page.locator('.outingClock').count(),1);
  assert(await page.isVisible('.outingClock'));
  const field=await click('.outingClock');
  assert.equal(field.visiting,null);
  assert.equal(field.day,1);
  assert.equal(field.field[20].status,'ripe');
  assert(await page.isVisible('#trackedQuest.ready'));
  await act(['resize',1200,800]);
  await key('4');
  const picked=await act(['hit','plot:20']);
  assert.equal(picked.field[20].status,'planted');
  assert.equal(picked.village.bag.popberry,1);
  await key('v');
  await tab('trade');
  const shipped=await click('[data-action=ship][data-key=copper]');
  assert.equal(shipped.gold,picked.gold+picked.freight.copper.payout);
  assert.equal(shipped.village.bag.popberry,0);
  await tab('travel');
  assert.equal((await board('ticket')).neighbourhood.scene,'house');
  await click('#visitHome');
  await key('v');
  await tab('farm');
  await click('[data-action=cottage]');
  assert(await page.isVisible('#cottageModal .outingClock'));
  await click('.outingClock');
  await key('v');
  await tab('farm');
  await click('[data-action=clock]');
  await tab('travel');
  await board('ticket');
  assert.equal(await page.locator('.outingClock').count(),0);
  console.log('One watering, two stops, gift, wine, quotes, delivery, passive harvest, shipping and return ticket OK');
}).catch(e=>{ console.error(e);process.exitCode=1; });
