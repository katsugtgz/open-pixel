const {finishNpcDialogue}=require('./npc-dialogue-helper');
const assert=require('node:assert/strict');
const {session}=require('./play');
session(async({page,act,shot})=>{
  const click=s=>act(['click',s]), key=k=>act(['key',k]);
  const scope=()=>page.locator('#villageModal').getAttribute('data-speaker');
  await page.evaluate(()=>{
    const create=AudioContext.prototype.createOscillator, play=npcSpeech.play;
    let notes=null;
    window.voiceEvents=[];
    AudioContext.prototype.createOscillator=function(...args){
      const oscillator=create.apply(this,args);
      if(notes)notes.push(oscillator);
      return oscillator;
    };
    npcSpeech.play=function(id){
      notes=[];window.voiceEvents.push({id,notes});
      try{return play(id)}finally{notes=null}
    };
  });
  for(const [i,id,cam,service,includes,excludes] of [
    [0,'mira','farm','trade','carrot',''],[1,'pip','orchard','make','juice','plank'],[2,'flint','quarry','make','plank','juice']
  ]){
    await act(['camera',cam]); await act(['hit','villager:'+i]);await finishNpcDialogue(page,click);
    assert.equal(await page.locator('#marketTabs button:visible').count(),0,'world click must not open the Village directory');
    assert.equal(await scope(),id); assert(await page.isHidden('#coopButton'));
    assert.equal(await page.locator('[data-person]:visible').count(),0);
    assert(await page.isVisible('[data-action=story][data-key='+id+']')); assert(await page.isDisabled('[data-action=story][data-key='+id+']'));
    await click('[data-track="story:'+id+':0"]'); assert(await page.locator('[data-track="story:'+id+':0"]').getAttribute('aria-pressed')==='true');
    await shot(id); await click('[data-action=tab][data-key='+service+']');
    assert.equal(await scope(),id); assert(await page.isVisible('[data-item='+includes+']')); if(excludes)assert.equal(await page.locator('[data-item='+excludes+']').count(),0);
    await click('[data-action=tab][data-key=stories]'); await key('Escape'); assert(await page.isHidden('#villageModal'));
  }
  const voices=await page.evaluate(()=>window.voiceEvents.map(e=>[e.id,e.notes.map(n=>n.type)]));
  assert.deepEqual(voices,[...Array.from({length:3},()=>['mira',Array(4).fill('triangle')]),...Array.from({length:3},()=>['pip',Array(5).fill('sine')]),...Array.from({length:3},()=>['flint',Array(3).fill('square')])]);
  await key('v');assert.equal(await page.locator('#marketTabs button:visible').count(),7);
  assert.equal(await page.locator('[data-person]:visible').count(),3); await key('Escape');
  // Walk to Mira at desktop width, then focus our actual location on the narrow screen.
  await act(['camera','farm']);await act(['hit','villager:0']);await key('Escape');
  await act(['resize',360,740]);await key('f');await act(['hit','villager:0']);await finishNpcDialogue(page,click);
  assert(await page.evaluate(()=>byId('marketBook').scrollWidth<=innerWidth));
  await key('Tab'); assert(await page.evaluate(()=>byId('marketBook').contains(document.activeElement)));
  await shot('phone'); await key('Escape');
  // A disposable two-letter save reproduces the supplied screenshot. No player save is used.
  await act(['resize',1200,800]);
  const fixture=await page.evaluate(()=>{
    const save=getSerializableWorldPayload();save.village.story.mira=1;save.village.story.pip=1;
    save.village.rep=2;save.village.bag.plank=2;return save;
  });
  await page.addInitScript((save)=>localStorage.setItem('skyhaven_save_v2',JSON.stringify(save)),fixture);
  await act(['reload']);await act(['camera','farm']);await act(['hit','villager:0']);await finishNpcDialogue(page,click);
  assert.match(await page.innerText('#marketContent'),/Windproof crates/);
  const after=await click('[data-action=story][data-key=mira]');assert.equal(after.village.rep,3);
  assert.equal(after.village.story.mira,2);assert.equal(after.village.bag.plank,0);
  assert(await page.isDisabled('[data-action=story][data-key=mira]'));await key('Escape');
  console.log('Three actual NPC targets open own quest and service; global Village, tracking, focus, mobile and Escape OK');
}).catch(e=>{console.error(e);process.exitCode=1;});
