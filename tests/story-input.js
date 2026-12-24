'use strict';
const {finishNpcDialogue,finishDeliveryDialogue}=require('./npc-dialogue-helper');
const assert=require('node:assert/strict');
const {session}=require('./play');

const selector='[data-action="story"][data-key="mira"]';
const recorded=process.env.LETTER_INPUT||'pointer';
const full=process.env.LETTER_FULL==='1';
process.env.REPORT ||= 'test-results/story-input/'+recorded+(full?'-full':'');

session(async ({page,act,shot,snapshot})=>{
  const click=s=>act(['click',s]);
  if(process.env.LETTER_REDUCED==='1')await page.emulateMedia({reducedMotion:'reduce'});
  await click('#btnOpenGameMenu');await click('[data-menu-tab="studios"]');await click('#btnToggleEngine');
  const [download]=await Promise.all([page.waitForEvent('download'),click('#btnEngineExportJson')]);
  const fs=require('node:fs'),payload=JSON.parse(fs.readFileSync(await download.path()));
  // Synthetic export fixture: ensure both consecutive letters are ready, so a
  // disabled follow-up button cannot make the double-click regression pass.
  payload.village.bag.carrot=1;
  payload.village.bag.plank=2;
  payload.village.feats.harvest=1;
  const [picker]=await Promise.all([page.waitForEvent('filechooser'),click('#engineDock label:has(#engineImportInput)')]);
  const loaded=page.waitForEvent('load');
  await picker.setFiles({name:'local-mira-two-letters.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(payload))});
  await loaded;
  await page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
  if(!full)await act(['camera','farm']);
  const open=async()=>{
    if(full)await click('#villageButton');
    else if(recorded==='touch') {
      const p=(await snapshot()).targets['villager:0']?.click;
      assert(p,'Mira must have an exposed touch point');
      await page.touchscreen.tap(p[0],p[1]);
    } else await act(['hit','villager:0']);
    if(!full)await finishNpcDialogue(page,sel=>recorded==='touch'?page.locator(sel).tap():page.locator(sel).click());
    await page.locator('#villageModal').waitFor();
    assert.equal(await page.locator('#villageModal').getAttribute('data-speaker'),full?null:'mira');
  };
  await open();
  const deliver=page.locator(selector);
  assert.equal(await deliver.getAttribute('data-ref'),'0');
  assert(await deliver.isEnabled());
  const visibleGold=async()=>Number(await page.locator('#goldValue').textContent());
  const read=()=>page.evaluate(()=>({stage:state.village.story.mira,rep:state.village.rep,plank:state.village.bag.plank||0,carrot:state.village.bag.carrot||0,xp:state.cozyXp}));
  const before=await visibleGold(), old=await read();
  await page.evaluate(()=>{
    window.__letterInputs=[];
    document.addEventListener('click',e=>{
      const button=e.target.closest?.('[data-action="story"]');
      if(button)window.__letterInputs.push({trusted:e.isTrusted,detail:e.detail,pointer:e.pointerType||null,key:button.dataset.key,stage:button.dataset.ref});
    },{capture:true});
  });
  if(recorded==='keyboard'){
    await deliver.focus();
    await page.keyboard.down('Enter');
    try {
      // Native key repeat may dispatch again after the content was replaced.
      for(let i=0;i<5;i++)await page.keyboard.down('Enter');
    } finally {await page.keyboard.up('Enter');}
  } else {
    const point=await deliver.boundingBox();
    const x=point.x+point.width/2,y=point.y+point.height/2;
    if(recorded==='touch'){
      // Both inputs go through Chromium's real touch path at the same pixel.
      await page.touchscreen.tap(x,y);
      await page.touchscreen.tap(x,y);
    } else await page.mouse.dblclick(x,y,{delay:30});
  }
  const trace=await page.evaluate(()=>window.__letterInputs);
  const after=await read();
  console.log(JSON.stringify({recorded,full,before,afterGold:await visibleGold(),after,trace}));
  await shot('after-one-gesture');
  assert(trace.length && trace.every(e=>e.trusted),'Delivery events must be native');
  if(recorded==='touch')assert(trace.every(e=>e.pointer==='touch'),'Touch path must not be a mouse emulation');
  if(recorded==='pointer'||recorded==='touch')assert.deepEqual(trace.map(e=>[e.stage,e.detail]),[['0',1]],'Receipt catches the second pointer input before another quest');
  const receipt=page.locator('#npcDialogueModal[open][data-mode=delivery][data-speaker=mira]');
  await receipt.waitFor({timeout:6000});
  assert(await page.locator('#villageModal').isHidden(),'Next quest choices remain hidden while Mira speaks');
  assert.equal(await page.locator('#marketContent').evaluate(el=>el.inert),true,'Next quest is inert until receipt closes');
  assert.equal(await visibleGold(),before+42,'One deliberate gesture earns only Letter 1');
  assert.deepEqual(after,{...old,stage:1,rep:old.rep+1,plank:2,carrot:0,xp:old.xp+15});
  if(recorded==='keyboard'){
    await page.keyboard.press('Escape');
    await receipt.waitFor({state:'hidden'});
    await page.waitForFunction(()=>!byId('marketContent').inert);
  }else await finishDeliveryDialogue(page,sel=>recorded==='touch'?page.locator(sel).tap():page.locator(sel).click());
  assert.equal(await deliver.getAttribute('data-ref'),'1');
  assert(await deliver.isEnabled(),'The next letter stays available without a cooldown');
  assert.match(await page.locator('#marketContent').textContent(),/Letter 2 of 3/);
  // A separate single click while reviewing the visible next stage also works.
  // Touch and keyboard additionally close/reopen to prove their normal routes.
  if(recorded==='touch'){
    await page.locator('#closeMarket').tap();
    await page.locator('#villageModal').waitFor({state:'hidden'});
    await page.locator('#villageButton').tap();
    await page.locator('#villageModal').waitFor();
    assert.match(await page.locator('#marketContent').textContent(),/Letter 2 of 3/);
  } else if(recorded==='keyboard'){
    await act(['key','Escape']);await page.locator('#villageModal').waitFor({state:'hidden'});
    await open();
  }
  if(recorded==='keyboard'){await deliver.focus();await page.keyboard.press('Enter');}
  else if(recorded==='touch')await deliver.tap();
  else await click(selector);
  assert.equal(await visibleGold(),before+42+105);
  assert.deepEqual(await read(),{...old,stage:2,rep:old.rep+2,plank:0,carrot:0,xp:old.xp+30});
  console.log(JSON.stringify({deliberate:await read(),gold:await visibleGold(),trace:await page.evaluate(()=>window.__letterInputs)}));
  await shot('deliberate-second-letter');
  await finishDeliveryDialogue(page,sel=>recorded==='touch'?page.locator(sel).tap():page.locator(sel).click());
  assert(await deliver.isDisabled(),'Letter 3 without jam stays unavailable');
  const poor=await deliver.boundingBox();
  if(recorded==='touch')await page.touchscreen.tap(poor.x+poor.width/2,poor.y+poor.height/2);
  else await page.mouse.click(poor.x+poor.width/2,poor.y+poor.height/2);
  assert.equal(await receipt.count(),0,'Failed or disabled delivery never opens thanks');
  assert.equal(await visibleGold(),before+42+105,'No reward for insufficient items');
  console.log('PASS: exact two-stage rewards/materials, but never both in one action');
},recorded==='touch'?{hasTouch:true,viewport:{width:390,height:844}}:{}).catch(e=>{console.error(e);process.exitCode=1;});
