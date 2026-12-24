const assert = require('node:assert/strict');
const {session}=require('./play');
session(async({act,page,shot})=>{
  const click=selector=>act(['click',selector]);
  const key=k=>act(['key',k]);
  const toggleDuringRefresh=async(id,open)=>{
    await page.evaluate(id=>{
      window.__ledgerRefresh={trusted:false,changes:0};
      // Arm against the current live book only on a trusted click: a market
      // refresh between preparing the input and clicking can replace the summary.
      const onClick=e=>{
        const book=byId(id),summary=e.target.closest?.('#'+id+' summary');
        if(!e.isTrusted||!summary||summary!==book?.querySelector('summary'))return;
        document.removeEventListener('click',onClick,true);
        window.__ledgerRefresh.trusted=true;
        // After native default changes .open, reproduce the same market refresh
        // as energy recovery before the queued toggle task can persist it.
        new MutationObserver((_,observer)=>{
          observer.disconnect();
          const intended=book.open;
          renderMarket(byId('marketNote').textContent,true);
          Object.assign(window.__ledgerRefresh,{changes:1,intended,replaced:!book.isConnected});
        }).observe(book,{attributes:true,attributeFilter:['open']});
      };
      document.addEventListener('click',onClick,true);
    },id);
    // A natural energy tick can replace the summary after arming, before input.
    await page.evaluate(()=>renderMarket(byId('marketNote').textContent,true));
    const after=await click('#'+id+' summary');
    assert.deepEqual(await page.evaluate(()=>window.__ledgerRefresh),
      {trusted:true,changes:1,intended:open,replaced:true});
    assert.equal(await page.locator('#'+id).evaluate(book=>book.open),open,'Native ledger intent survives market refresh');
    return after;
  };
  const trade=async()=>{
    await key('v');
    await click('[data-page=trade]');
    if (!await page.isVisible('#quoteKey')) await toggleDuringRefresh('freightBook',true);
  };
  await key('v');
  await click('[data-page=travel]');
  await click('[data-action=travel][data-key=bramble]');
  await click('#visitGather');
  await click('#visitHome');
  await trade();
  await toggleDuringRefresh('freightBook',false);
  await toggleDuringRefresh('freightBook',true);
  const before=await act(['choose','#quoteKey','popberry']);
  assert.equal(await page.locator('.quote').count(),1);
  const ship='[data-action=ship][data-key=copper]';
  const after=await click(ship);
  assert.equal(after.gold,before.gold+before.freight.copper.payout);
  assert.equal(after.village.bag.popberry,1);
  assert(await page.isDisabled(ship));
  await act(['reload']);
  await trade();
  assert(await page.isDisabled(ship));
  await key('Escape');
  for(let i=0;i<7;i++) await click('#btnNextDay');
  await act(['reload']);
  await act(['resize',360,740]);
  await trade();
  assert.equal(await page.locator('.quote').count(),7);
  assert.equal(await page.locator('.quote span').first().textContent(),'D2');
  assert(await page.isEnabled(ship));
  await act(['choose','#quoteKey','wine']);
  assert.match(await page.innerText('#quoteHistory'),/115G/);
  await toggleDuringRefresh('freightBook',false);
  await toggleDuringRefresh('freightBook',true);
  assert.equal(await page.inputValue('#quoteKey'),'wine');
  assert.match(await page.innerText('#quoteHistory'),/115G/);
  const fits=()=>page.evaluate(()=>byId('marketContent').scrollWidth<=byId('marketContent').clientWidth);
  assert(await fits());
  await shot('freight');
  await click('[data-page=make]');
  const preview=await toggleDuringRefresh('winePlan',true);
  assert.equal(preview.gold,after.gold);
  assert.equal(preview.village.bag.popberry,1);
  assert.deepEqual(preview.village.jobs,[]);
  assert.match(await page.innerText('#winePlan'),/345G/);
  assert(await fits());
  await shot('preview');
  console.log('Daily freight, saved receipt, rolling price history, narrow layout and preview without debits OK');
}).catch(e=>{console.error(e);process.exitCode=1});
