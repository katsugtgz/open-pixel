'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {createHash}=require('node:crypto');
const {session}=require('./play');

const mode=process.env.PLAY_MODE||'mouse';
assert(['mouse','keyboard-lift','touch','masked-target'].includes(mode));
const touch=mode==='touch';
const harness=createHash('sha256');
for(const f of ['launch.js','play.js','play-route.js'])harness.update(fs.readFileSync(path.join(__dirname,f)));
const supports={
  harnessSha256:harness.digest('hex'),buildLabel:process.env.PLAY_BUILD_LABEL,
  mode,diagnostic:true,hasTouch:touch,viewport:touch?{width:390,height:844}:undefined,
  fixture:'fresh-context / authored Day 1 starter farm / stable loopback HTTP origin',
  transport:'http',
  bundle:process.env.PLAY_BUNDLE,bundleSha:process.env.PLAY_BUNDLE_SHA,
  uncovered:['physical phone and controller','native background-tab audio','multiplayer / third-party services','production deployment']
};

session(async({act,page,snapshot,stage,confirm,shot,dir})=>{
  const step=(name,intent,fn,options)=>stage(name,intent,fn,options);
  const click=s=>act(['click',s]);
  const go=async id=>{
    if(!await page.locator('#reserveNav[open]').count())await click('#reserveNav summary');
    await click('[data-reserve-way='+id+']');
  };
  const state=()=>snapshot();
  const isHome=s=>s.player[0]<30;
  const raw=s=>[s.gold,s.wood,s.ore];
  const energy=async(before,after,spent)=>{
    // Natural idle recovery is part of the game: only permit +1 for each
    // elapsed 12s since the recorded rest frontier, never an arbitrary gain.
    const [now,cap]=await page.evaluate(()=>[Date.now(),economy.maxEnergy(state.village)]), rest=before.village.restAt;
    const restored=rest>0?Math.max(0,Math.floor((now-rest)/12000)):0;
    const floor=before.village.energy-spent;
    const ceiling=Math.min(cap,before.village.energy+restored)-spent;
    confirm(after.village.energy>=floor && after.village.energy<=ceiling,true,
      'Energy changes only by the intended action cost and elapsed natural recovery');
  };
  const at=(p,x,z,r=.2)=>Math.hypot(p[0]-x,p[1]-z)<r;
  await step('frame-farm','Use the camera menu and verify the farm is playable',async()=>{
    const s=await act(['camera','farm']);
    confirm(s.camera,'5×5 Farm','The camera selected through the real menu must reach the farm');
  });
  if(mode==='masked-target'){
    const held=await state();
    const hit=Object.entries(held.targets).find(([id,n])=>id.startsWith('plot:')&&n.click)?.[0];
    if(!hit)throw Error('Negative fixture cannot start without one visible plot');
    await step('masked-world-target','Open the real Game Menu, then request a known world plot; dispatch nothing to a blocked point',async()=>{
      await act(['key','Escape']);
      confirm(await page.locator('#gameMenuModal').isVisible(),true,'The game menu obscures the target');
      await act(['hit',hit]);
    });
    throw Error('Masked target was incorrectly accepted');
  }
  const started=await state();
  // Respect authored starter progress, not a state fixture written into the game.
  const empty=started.field.findIndex((p,i)=>!p.cropType&&!p.hasSprinkler&&started.targets['plot:'+i]?.click);
  if(empty<0)throw Error('Route fixture has no visible empty plot');
  const id='plot:'+empty;
  const planted=await step('plant-carrot','Choose Honey Carrot from the hotbar, plant in the first visible unused bed and verify one charge',async()=>{
    const before=await state();
    await act(['tool','seed_carrot']);
    const s=await act(['hit',id]);
    confirm([s.field[empty].cropType,s.field[empty].status,s.gold],
      ['carrot','planted',before.gold-6],'One real planting click plants a single carrot and charges once');
    await energy(before,s,2);
    return s;
  });
  await step('water-carrot','Choose watering can and verify the planted bed starts its natural timer',async()=>{
    await act(['tool','water']);
    const s=await act(['hit',id]);
    confirm([s.field[empty].cropType,s.field[empty].watered,s.field[empty].growAt>0],
      ['carrot',true,true],'One real watering click starts a wet carrot growth timer');
    await energy(planted,s,1);
  });
  if(touch)await step('enable-dpad','Tap Settings and enable the visible movement pad',async()=>{
    await click('#btnOpenGameMenu');await click('[data-menu-tab=settings]');
    await click('#togglePad');await click('#btnCloseGameMenu');
    confirm(await page.locator('#touchControls').isVisible(),true,'Use the actual in-game D-pad setting');
  });
  const landed=await step('ride-to-cloudroot','Use the real Home lift and wait for the screen to clear at Cloudroot',async()=>{
    await act(['camera','trailhead']);
    const before=await state();
    const s=touch?await click('#boardCloudroot'):await act(['hit','reserveGate:0']);
    confirm([at(s.player,50.8,4.45),s.camera,raw(s)], [true,'Cloudroot Reserve',raw(before)],
      'The lift puts the real farmer at the landing without inventory changes');
    await energy(before,s,0);
    await shot('01-cloudroot');
    return s;
  });
  const timber=await step('gather-cloudroot-timber','Use the map to walk to Grove, choose the axe and chop the real tree three times',async()=>{
    await go('grove');await act(['tool','axe']);
    const s=await state();
    const source=Object.entries(s.targets).find(([k,n])=>k.startsWith('tree:')&&n.x===37&&n.z===-1.7)?.[0];
    if(!source)throw Error('The documented Grove tree is missing from the route catalog');
    confirm(s.targets[source].hp,3,'Starter Grove oak is intact');
    for(let i=2;i>=0;i--){
      const d=await act(['hit',source]);
      confirm(d.targets[source].hp,i,'One strike removes exactly one point of oak durability');
    }
    const result=await state();
    confirm(result.wood,landed.wood+3,'Only the completed tree yields three wood');
    await shot('02-grove');
    return result;
  });
  const back=await step('return-via-lift','Use the map and the return lift; keyboard variant also reboards and returns with E alone',async()=>{
    await go('dock');
    let s;
    if(mode==='keyboard-lift'){
      if((await state()).controls!=='farmer')await act(['key','c']);
      s=await act(['key','e']);
      confirm(at(s.player,-9.61,3.58),true,'Nearby E returns from the dock');
      const reboard=await act(['key','e']);
      confirm(at(reboard.player,50.8,4.45),true,'Nearby E boards from the Home point');
      s=await act(['key','e']);
    }else s=touch?await click('#btnActionNear'):await act(['hit','reserveGate:1']);
    confirm([at(s.player,-9.61,3.58),isHome(s),raw(s)],[true,true,raw(timber)],'Return lift preserves resources and lands on Home');
    await energy(timber,s,0);
    await shot('03-return-home');return s;
  });
  await step('reload-save','Reload the browser document and verify the carrot and wood survived',async()=>{
    // Read-only checkpoints distinguish a failed save from browser storage
    // loss or a startup overwrite. Inspect the first value before game code.
    const readSave=()=>{
      const key='skyhaven_save_v2';
      const checkpoint={key,url:location.href,origin:location.origin,documentId:performance.timeOrigin};
      try{
        const store=localStorage;
        return {...checkpoint,count:store.length,names:Array.from({length:store.length},(_,i)=>store.key(i)),raw:store.getItem(key)};
      }catch(error){return {...checkpoint,error:String(error)};}
    };
    const warning=[];
    const onConsole=message=>{if(message.type()==='warning'&&message.text().includes('Save unavailable'))warning.push(message.text());};
    page.on('console',onConsole);
    const before=await page.evaluate(readSave);
    await page.addInitScript('window.__skyRouteReloadSave=('+readSave.toString()+')()');
    const s=await act(['reload']);
    const atStartup=await page.evaluate(()=>window.__skyRouteReloadSave);
    const summary=checkpoint=>{
      const {raw,...meta}=checkpoint||{};
      if(typeof raw!=='string')return {...meta,missing:true};
      const identity={...meta,bytes:Buffer.byteLength(raw),sha256:createHash('sha256').update(raw).digest('hex')};
      try{
        const saved=JSON.parse(raw);
        return {...identity,fields:[saved?.day,saved?.gold,saved?.wood,saved?.ore,saved?.field?.[empty]?.cropType],position:saved?.reserve?.position};
      }catch(error){return {...identity,parseError:String(error)};}
    };
    const after=await page.evaluate(readSave);
    const receipt={before:summary(before),atStartup:summary(atStartup),after:summary(after),warning};
    fs.writeFileSync(path.join(dir,'save-checkpoints.json'),JSON.stringify(receipt,null,2)+'\n');
    // Reload is a browser lifecycle check, not a game control. Natural crop
    // growth may save newer bytes while navigating, so require exact intended
    // progress on both sides; retain complete byte hashes for diagnosis.
    try{
      assert.match(before.origin,/^http:\/\/127\.0\.0\.1:\d+$/);
      assert.equal(atStartup.origin,before.origin,'Reload must remain on the same storage origin');
      assert.equal(atStartup.url,before.url,'Reload must remain on the same game URL');
      assert.notEqual(atStartup.documentId,before.documentId,'Reload must start a new document');
      const expected=[back.day,back.gold,back.wood,back.ore,'carrot'];
      assert.deepEqual(receipt.before.fields,expected,'Save must contain the actual progress before reload');
      assert.deepEqual(receipt.atStartup.fields,expected,'The new document must see actual saved progress before game code executes');
      assert.deepEqual([isHome(s),s.day,s.gold,s.wood,s.ore,s.field[empty].cropType],
        [true,back.day,back.gold,back.wood,back.ore,'carrot'],'Home progress survives a genuine saved-page reload');
    }catch(error){
      console.error('Save storage checkpoints',JSON.stringify(receipt));
      throw error;
    }finally{page.off('console',onConsole);}
    await shot('04-reloaded');
  },{requiresInput:false});
  console.log('PASS real Skyhaven route: '+mode);
},supports).catch(e=>{console.error(e);process.exitCode=1});
