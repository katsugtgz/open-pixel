const assert=require('node:assert/strict');
const {session}=require('./play');
session(async({page,act,shot})=>{
  const click=selector=>act(['click',selector]);
  const key=k=>act(['key',k]);
  const menu=async tab=>{await click('#btnOpenGameMenu');await click('[data-menu-tab='+tab+']');};
  await key('f');
  await shot('farmer');
  assert(await page.evaluate(()=>{
    const check = new THREE.Raycaster();
    check.setFromCamera(new THREE.Vector2(0,0),camera);
    check.far=camState.distance-.1;
    return check.intersectObjects(flagMeshes).length===0;
  }),'Flag obstructed farmer focus');
  await act(['camera','iso']);
  await menu('studios');
  await click('#btnOpenAssets');
  const sprites = await page.evaluate(() => Object.keys(ASSETS).filter(k => k !== 'heroBanner').length);
  assert(sprites >= 63);
  assert.equal(await page.locator('#assetGalleryGrid img').count(),sprites);
  // The cinematic portrait is populated by the speaker only when a conversation starts.
  const imageState=await page.evaluate(()=>({
    unloaded:[...document.images].filter(i=>!i.complete || !i.naturalWidth)
      .map(i=>({id:i.id,src:i.getAttribute('src'),closed:!!i.closest('dialog:not([open])'),rects:i.getClientRects().length})),
    decodedSprites:[...document.querySelectorAll('#assetGalleryGrid img')].filter(i=>i.complete && i.naturalWidth>0).length
  }));
  assert.equal(imageState.decodedSprites,sprites,'every actual gallery sprite decodes offline');
  assert.deepEqual(imageState.unloaded,[{id:'npcDialoguePortrait',src:null,closed:true,rects:0}],
    'only the hidden, never-opened dialogue portrait may be empty');
  await key('Escape');
  await menu('studios');
  await click('#btnMenuRemotion');
  await click('#btnCloseRemotion');
  await menu('studios');
  await click('#btnToggleEngine');
  await click('#btnCloseEngine');
  await click('#btnHudCrest');
  await key('Escape');
  await menu('almanac');
  const crops = await page.evaluate(() => Object.keys(CROPS).length);
  assert(crops >= 8);
  assert.equal(await page.locator('#almanacCropList img').count(),crops);
  await key('Escape');
  for(const [w,h] of [[320,630],[375,812],[390,844],[500,750],[700,845],[844,390],[911,550],[1024,768],[1280,720]]){
    await act(['resize',w,h]);
    const failures=await page.evaluate(()=>[...document.querySelectorAll('#actions button,#profile,#resources,#questCardWrap,#foldBelt')].filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left<0||r.right>innerWidth||r.bottom>innerHeight||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(e=>e.id));
    assert.deepEqual(failures,[],w+'px layout: '+failures);
  }
  console.log('Farmer focus, gallery, studios, almanac and 9 viewport checks OK');
  const track = id => click('[data-track="' + id + '"]');
  await key('j');
  await track('q_herald');
  await key('Escape');
  assert.equal((await act(['reload'])).trackedQuest, 'q_herald');
  assert.match(await page.innerText('#trackedStep'), /Pet farm animals · 0\/3/);
  await click('#openTracked');
  assert.equal(await page.innerText('[data-track=q_herald]'), 'Untrack');
  await track('q_crystal');
  assert.equal(await page.innerText('[data-track=q_herald]'), 'Track');
  await key('Escape');
  await act(['resize',320,630]);
  await key('v');
  await click('[data-person=flint]');
  await track('story:flint:0');
  await key('Escape');
  assert.equal((await act(['reload'])).trackedQuest, 'story:flint:0');
  assert.equal(await page.innerText('#trackedStep'), 'Mine a vein');
  await click('#openTracked');
  assert(await page.isVisible('[data-action=story][data-key=flint]'));
  await click('[data-page=orders]');
  await track('order:1:1');
  await key('Escape');
  assert.match(await page.innerText('#trackedStep'), /Ready to deliver/);
  await click('#openTracked');
  const delivered = await click('[data-action=order][data-key="1"]');
  assert(delivered.village.delivered.includes(1));
  assert.equal(delivered.trackedQuest, null);
  await track('order:1:0');
  await key('Escape');
  assert.equal((await click('#btnNextDay')).trackedQuest, null);
  await key('j');
  await track('q_timber');
  await key('Escape');
  await click('#clearTracked');
  assert.equal((await act(['reload'])).trackedQuest, null);
  assert(await page.isHidden('#trackedQuest'));
  await key('v');
  await click('[data-page=travel]');
  await track('q_cellar');
  await key('Escape');
  await click('#openTracked');
  assert(await page.evaluate(() => {
    const btn = document.querySelector('#qcPane_quests [data-track=q_cellar]');
    const r = btn.getBoundingClientRect();
    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === btn;
  }), 'Travel quest should scroll into view in the journal');
  console.log('Quest tracking, handoff, mobile shortcuts, day expiry and reload OK');
}).catch(e=>{console.error(e);process.exitCode=1});
