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
  assert.equal(await page.locator('#assetGalleryGrid img').count(),63);
  assert(await page.evaluate(()=>Array.from(document.images).every(i=>i.complete && i.naturalWidth)));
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
  assert.equal(await page.locator('#almanacCropList img').count(),8);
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
}).catch(e=>{console.error(e);process.exitCode=1});
