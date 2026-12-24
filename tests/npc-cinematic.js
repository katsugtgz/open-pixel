'use strict';
const assert=require('node:assert/strict');
const {session}=require('./play');
const touch=process.env.NPC_TOUCH==='1';
const viewport=touch?{width:390,height:844}:{width:1200,height:800};
const subject='#npcDialogueModal';
const options='#villageModal';
session(async({page,act,snapshot,shot})=>{
 const press=async s=>touch?page.locator(s).tap():page.locator(s).click();
 const idle=async()=>{
   await page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length,null,{timeout:30000});
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 };
 const camera=async name=>{
   if(!await page.isVisible('#camBarPanel'))await press('#btnToggleCamBar');
   await press('[data-cam="'+name+'"]');await idle();
 };
 const point=async name=>{
   // Real camera/ray only for navigation. No story state is mutated here.
   const result=await page.evaluate(name=>{
     const target=worldNodes.find(n=>n.villagerId===name);
     const mesh=interactables.find(m=>m.userData.node===target), canvas=byId('webglCanvas');
     const p=mesh.getWorldPosition(new THREE.Vector3()).project(camera);
     const pt=[(p.x+1)*innerWidth/2,(1-p.y)*innerHeight/2];
     const ray=new THREE.Raycaster();
     for(const d of [0,6,12,24,36])for(let a=0;a<8;a++){
       const x=pt[0]+d*Math.cos(a*Math.PI*.25),y=pt[1]+d*Math.sin(a*Math.PI*.25);
       if(document.elementFromPoint(x,y)!==canvas)continue;
       ray.setFromCamera(new THREE.Vector2(2*x/innerWidth-1,1-2*y/innerHeight),camera);
       if(ray.intersectObjects(interactables,false).find(h=>canTarget(h.object.userData))?.object===mesh)return [x,y];
     }
     return null;
   },name);
   assert(result,'NPC '+name+' must have an exposed actual hit point');
   if(touch)await page.touchscreen.tap(...result);else await page.mouse.click(...result);
 };
 const ledger=async()=>page.evaluate(()=>({gold:byId('goldValue').textContent,goods:byId('harvestValue').textContent,stories:state.village.rep,bag:{...state.village.bag}}));
 const camPose=()=>page.evaluate(()=>({...camState}));
 const open=async(name,view)=>{
    await camera(view);const prior=await camPose();
    await point(name);
    await page.locator(subject).waitFor({state:'visible',timeout:30000});
    assert.equal(await page.locator(subject).getAttribute('data-speaker'),name);
    const portrait=page.locator('#npcDialoguePortrait');
    assert(await portrait.isVisible(),'speaking portrait must be visible');
    await portrait.evaluate(img=>img.decode());
    assert(await portrait.evaluate((img,id)=>img.naturalWidth>0 && img.currentSrc===villagerPortrait(id),name),
      'speaking portrait must decode the actual '+name+' artwork');
    assert.equal(await page.locator(options).isVisible(),false,'NO OPTIONS on first actual world click');
    assert.equal(await page.locator('[data-action=story]:visible,[data-action=plant]:visible,[data-track^="story:"]:visible').count(),0,'NO story mutations before final line');
    await idle();
    assert((await camPose()).distance<prior.distance*.45,'actual 3D zoom, not only cropped UI');
    return prior;
 };
 // Deliberate natural inputs. Use slow-motion clock only to examine one frame
 // with time-sensitive text; the game itself advances at its normal speed.
 const state=async()=>({line:await page.locator(subject).getAttribute('data-line'),typing:await page.locator(subject).getAttribute('data-typing')});
 const reveal=async(sel='#npcDialogueLine')=>{
    if((await state()).typing==='true')await press(sel);
 };
 const base=await ledger(), prior=await open('mira','farm');
 assert.equal((await state()).line,'0');
 const film=await page.locator('#npcDialogueLine').innerText();
 await reveal();
 assert.equal((await state()).line,'0','first tap only reveals current line');
 assert((await page.locator('#npcDialogueLine').innerText()).length>=film.length);
 await shot('01-mira-zoom-dialog-only');
 await press('#npcDialogueNext');assert.equal((await state()).line,'1');
 await reveal('#npcDialogueNext');assert.equal((await state()).line,'1');
 if(!touch) {
    await page.keyboard.press('Tab');assert(await page.evaluate(()=>byId('npcDialogueModal').contains(document.activeElement)));
    await page.keyboard.press('Shift+Tab');assert(await page.evaluate(()=>byId('npcDialogueModal').contains(document.activeElement)));
    await page.locator('#npcDialogueNext').focus();
    await page.keyboard.press('Enter');
 } else await press('#npcDialogueNext');
 assert.equal((await state()).line,'2');
 await reveal();
 assert.equal(await page.isVisible(options),false);
 // The native second click can hit the new backdrop at the old button's
 // coordinate. Neither dismiss the choices nor dispatch one during the handoff.
 const last=await page.locator('#npcDialogueNext').boundingBox();
 const x=last.x+last.width/2,y=last.y+last.height/2;
 if(touch){await page.touchscreen.tap(x,y);await page.touchscreen.tap(x,y);}
 else await page.mouse.dblclick(x,y,{delay:30});
 await page.locator(options+'[data-speaker=mira]').waitFor({state:'visible'});
 assert.equal(await page.locator('#marketTabs button:visible,[data-person]:visible').count(),0);
 assert.match(await page.locator('#marketContent').innerText(),/A little orange/);
 await shot('02-only-mira-actions');
 assert.deepEqual(await ledger(),base,'only opening actions cannot spend materials or deliver');
 await page.keyboard.press('Escape');await idle();
 assert.equal(await page.isVisible(options),false);
 assert.deepEqual(await camPose(),prior);
 assert.equal(await page.evaluate(()=>document.activeElement.id),'webglCanvas');
 if(!touch){
   for(const [id,view] of [['pip','orchard'],['flint','quarry']]){
     const before=await open(id,view);await reveal();await shot('03-'+id+'-dialog-only');
     await page.keyboard.press('Escape');await idle();assert.deepEqual(await camPose(),before);
     assert.equal(await page.isVisible(subject),false);
   }
   await page.keyboard.press('v');
 } else {
   const previous=await open('mira','farm');await press('#npcDialogueClose');await idle();assert.deepEqual(await camPose(),previous);
   await press('#villageButton');
 }
 assert.equal(await page.locator('#marketTabs button:visible').count(),7,'deliberate Village launch still opens ordinary hub');
 assert.deepEqual(await ledger(),base);
 console.log('PASS dialogue first, visible camera and letterbox, 3 lines, pointer/key, speaker-scoped options and return',viewport);
},{hasTouch:touch,viewport}).catch(e=>{console.error(e);process.exitCode=1});
