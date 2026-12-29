const assert = require('node:assert/strict');
const {session} = require('./play');
session(async ({page,act,snapshot,shot})=>{
  const home=await snapshot();
  assert.equal(home.targets['reserveGate:0']?.label,'Cloudroot Reserve · board trail lift','a signed, reachable world entrance');
  await act(['camera','trailhead']);
  await act(['hit','reserveGate:0']);
  let s=await snapshot();
  assert(s.player[0]>30);
  assert.equal(s.gold,home.gold); assert.equal(s.wood,home.wood); assert.equal(s.ore,home.ore);
  await shot('01-cloudroot-landing');
  const go=async(id)=>{if(!await page.locator('#reserveNav[open]').count())await page.locator('#reserveNav summary').click();await act(['click','[data-reserve-way="'+id+'"]']);};
  const id=(state,type,x,z)=>Object.entries(state.targets).find(([k,n])=>k.startsWith(type+':')&&n.x===x&&n.z===z)?.[0];
  await go('grove');s=await snapshot();const tree=id(s,'tree',37,-1.7);
  assert(s.targets[tree]?.click);await shot('02-timber-grove');const energy=s.village.energy;
  await act(['tool','pickaxe']);await act(['hit',tree]);
  s=await snapshot();assert.equal(s.targets[tree].hp,3);assert.equal(s.village.energy,energy);
  await act(['tool','axe']);for(let i=0;i<3;i++)await act(['hit',tree]);
  s=await snapshot();assert.equal(s.wood,home.wood+3);assert.equal(s.village.feats.chop,home.village.feats.chop+1);
  await go('ridge');s=await snapshot();const ore=id(s,'ore',65,-1.4);await act(['tool','pickaxe']);
  for(let i=0;i<2;i++)await act(['hit',ore]);s=await snapshot();assert.equal(s.ore,home.ore+2);
  await shot('03-prism-ridge');let t=await act(['reload']);assert(t.player[0]>30);assert.equal(t.targets[ore].hp,0);assert.equal(t.targets[tree].hp,0);
  await act(['tool','auto']);await go('glade');s=await snapshot();
  const qty=(s,k)=>(s.village.bag[k]||0)+(s.village.chest[k]||0);
  const mush=id(s,'mushroom',49.5,-1.7),hive=id(s,'beehive',53,-2.65);
  await act(['hit',mush]);await act(['hit',hive]);s=await snapshot();assert.equal(qty(s,'honey'),qty(home,'honey')+1);assert.equal(qty(s,'mushroom'),qty(home,'mushroom')+1);
  assert.equal(s.village.feats.harvest,home.village.feats.harvest);
  // Reel at both actual water surfaces, not an inventory reward attached to a sign.
  const counts=(v,key)=>(v.bag[key]||0)+(v.chest[key]||0);
  async function fishAt(stop,x){
    await go(stop);const s=await snapshot();const entry=Object.entries(s.targets).find(([k,n])=>k.startsWith('fishing:')&&n.x===x);
    assert(entry?.[1].click,'visible fishing pier in '+stop);
    await page.mouse.click(...entry[1].click);
    await page.waitForFunction(()=>activeCast?.phase==='bite');
    const cast=await page.evaluate(()=>({species:activeCast.species,target:activeCast.water.x,float:fishingRig.float.position.x}));
    assert(Math.abs(cast.target-x)<1&&Math.abs(cast.float-cast.target)<.15,'float appears in reserve pond');
    await page.keyboard.press('Space');const after=await act(['state']);
    assert.equal(counts(after.village,cast.species),counts(s.village,cast.species)+1);
    return cast.species;
  }
  assert.equal(await fishAt('grove',37.57),'trout');
  await fishAt('ridge',65.57);
  await go('dock');await act(['hit','reserveGate:1']);s=await snapshot();assert(s.player[0]<0);assert.equal(s.wood,home.wood+3);assert.deepEqual(s.quests,home.quests);
  await shot('04-return-home');
  console.log('PASS free physical round trip, walked three districts, four raw inputs, wrong tool, native depletion, reload, shared inventory.');
}).catch(e=>{console.error(e);process.exitCode=1});
