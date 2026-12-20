const assert=require('node:assert/strict');
const {session}=require('./play');
session(async({page,act,snapshot})=>{
  const save=await page.evaluate(()=>getSerializableWorldPayload());
  delete save.reserve;
  save.customEntities=[{id:'prior-oak',prefabId:'oakTree',x:-8.1,z:2.1},{id:'prior-ore',prefabId:'oreRock',x:3.45,z:1.9}];
  save.trees.push(1);save.rocks.push(0);
  const deadline=Date.now()+85000;
  save.resourceCooldowns={'ore/custom/prior-ore':deadline};
  await page.evaluate(data=>localStorage.setItem('skyhaven_save_v2',JSON.stringify(data)),save);
  const restored=await act(['reload']);
  const values=async()=>page.evaluate(()=>({
    oldTree:choppableTrees.find(t=>t.customId==='prior-oak').hp,
    oldOre:oreNodes.find(o=>o.customId==='prior-ore').hp,
    oldClock:oreNodes.find(o=>o.customId==='prior-ore').respawnAt,
    trees:choppableTrees.filter(t=>t.reserveId).map(t=>t.hp),
    ore:oreNodes.filter(o=>o.reserveId).map(o=>o.hp),
    homes:choppableTrees.filter(t=>!t.reserveId).length,
    save:getSerializableWorldPayload()
  }));
  const v=await values();
  assert.equal(v.oldTree,1);assert.equal(v.oldOre,0);assert.equal(v.oldClock,deadline);assert.deepEqual(v.trees,[3,3,3]);assert.deepEqual(v.ore,[2,2,2]);
  assert.equal(v.homes,v.save.trees.length);assert.equal(v.save.trees.length,save.trees.length);assert.equal(v.save.rocks.length,save.rocks.length);assert.equal(v.save.reserve.position,null);
  await act(['camera','trailhead']);
  // The custom oak overlaps the lift in this older layout. The accessible action
  // still walks to the same physical platform without moving/deleting that oak.
  await act(['click','#boardCloudroot']);
  await page.locator('#reserveNav summary').click();await act(['click','[data-reserve-way=grove]']);
  const got=await snapshot();
  const id=Object.keys(got.targets).find(k=>k.startsWith('tree:')&&got.targets[k].x===37);
  await act(['hit',id]);await act(['reload']);const round=await values();
  assert.equal(round.oldTree,1);assert.equal(round.oldOre,0);assert.equal(round.oldClock,deadline);assert.deepEqual(round.trees,[2,3,3]);assert.deepEqual(round.ore,[2,2,2]);assert.equal(round.save.reserve.hp['oak-1'],2);
  assert.equal(restored.wood,save.wood);assert.equal(round.save.wood,save.wood);
  console.log('PASS legacy native/custom indices, custom depletion clock, independent expedition damage plus preserving position on reload.');
}).catch(e=>{console.error(e);process.exitCode=1});
