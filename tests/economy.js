const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const createEconomy = require('../src/economy');
// Use the actual catalog to catch discrepancies between seed cost and sale price.
const source = fs.readFileSync(require.resolve('../src/skyhaven_source.html'), 'utf8');
const crops = vm.runInNewContext(
  'const ASSETS={}; (' + source.match(/const CROPS = (\{[\s\S]*?\n    \});/)[1] + ')',
);
const e = createEconomy(crops);
const s = { village: e.fresh(), gold: 165, wood: 2, ore: 0, day: 1, itemsCrafted: 0 };
const v = s.village;
const doIt = (act, key, ref = 0, time = 100) => e.command(s, act, key, ref, time);
const unchanged = (...args) => {
  const before = structuredClone(s);
  assert.equal(doIt(...args), undefined);
  assert.deepEqual(s, before);
};
unchanged('order', 0, 1);
unchanged('story', 'mira', 0);
unchanged('start', 'nectar');
unchanged('start', 'chowder');
unchanged('sell', 'wooden');
assert(doIt('buy', 'carrot'));
unchanged('eat', 'carrot');
assert(doIt('order', 0, 1));
assert.equal(s.gold, 165 - e.buyPrice(s, 'carrot') + 61);
assert(doIt('buy', 'carrot'));
for (let i = 0; i < 80; i++) unchanged('order', 0, 1);
v.feats.harvest++;
assert(doIt('story', 'mira', 0));
unchanged('story', 'mira', 0);
assert(doIt('start', 'plank'));
assert.equal(s.wood, 0);
unchanged('take', 'plank', 1, 4099);
assert(doIt('take', 'plank', 1, 4100));
unchanged('take', 'plank', 1, 4200);
assert(doIt('store', 'plank'));
assert.equal(v.bag.plank, 0);
assert(doIt('withdraw', 'plank'));
unchanged('withdraw', 'plank');
v.energy = 0;
v.restAt = 100;
assert.equal(e.spend(v, 1, 200), false);
e.recover(v, 12100);
assert.equal(v.energy, 1);
assert(e.spend(v, 1, 12100));
assert.equal(v.energy, 0);
s.day++;
e.dawn(s);
assert.equal(v.energy, 100);
assert.deepEqual(v.delivered, []);
unchanged('order', 0, 1);
// The ledger only accepts positive whole-number work requests. A rejected
// request does not consume energy or move the legitimate recovery clock.
const rest = e.fresh();
rest.energy = 2;
rest.restAt = 100;
const restBefore = structuredClone(rest);
for (const invalid of [-1, 0, 0.5, Infinity, NaN]) {
  assert.equal(e.spend(rest,invalid,12100),false);
  assert.deepEqual(rest,restBefore);
}
assert.equal(e.spend(rest,4,12100),false);
assert.deepEqual(rest,restBefore);
assert(e.spend(rest,3,12100));
assert.equal(rest.energy,0);
assert(e.recover(rest,12100+12000*101));
assert.equal(rest.energy,e.maxEnergy(rest));
assert.equal(rest.restAt,0);

// Stock changes respect the existing persisted stack representation. These
// are isolated ledger values, not game saves or changes to normal capacity.
const limits = {village:e.fresh(),gold:160,wood:4,ore:2,day:1,itemsCrafted:0};
const stockBefore = structuredClone(limits);
for (const invalid of [0.5, Infinity, NaN]) {
  assert.equal(e.change(limits,'carrot',invalid),undefined);
  assert.deepEqual(limits,stockBefore);
}
assert.equal(e.change(limits,'carrot',-1),undefined);
assert(e.change(limits,'carrot',1));
assert.equal(e.stock(limits,'carrot'),1);
assert(e.command(limits,'store','carrot',1,100));
assert(e.command(limits,'withdraw','carrot',1,100));
assert.equal(e.stock(limits,'carrot'),1);
assert.equal(limits.village.chest.carrot,undefined);

// World grants settle before a caller marks the real-world feature used.
const world = {village:e.fresh(),gold:100,wood:0,ore:0,day:1,itemsCrafted:0};
let before = structuredClone(world);
for (const award of [{gold:0.5},{gold:-1},{item:'carrot',quantity:0},{item:'ore',quantity:Infinity},{item:'unknown',quantity:1,gold:15}]) {
  assert.equal(e.canCreditWorld(world,award),false);
  assert.equal(e.creditWorld(world,award,3,100),undefined);
  assert.deepEqual(world,before);
}
assert(e.canCreditWorld(world,{gold:15,item:'wood',quantity:3}));
assert.deepEqual(world,before);
assert.equal(e.creditWorld(world,{gold:15,item:'wood',quantity:3},3,100),'bag');
assert.equal(world.wood,3);
assert.equal(world.gold,115);
assert.equal(world.village.energy,97);
assert.equal(e.creditWorld(world,{gold:25,item:'ore',quantity:2},4,100),'bag');
assert.equal(world.ore,2);
assert.equal(world.gold,140);
for (const key of Object.keys(e.items).filter(k=>!['wood','ore','carrot'].includes(k)).slice(0,e.slots(world.village))) {
  assert.equal(e.creditWorld(world,{item:key,quantity:1}),'bag');
}
assert.equal(e.creditWorld(world,{item:'carrot',quantity:2,gold:6},1,100),'chest');
assert.equal(world.village.chest.carrot,2);
assert.equal(world.gold,146);
assert.equal(world.village.energy,92);
before=structuredClone(world);
assert.equal(e.creditWorld(world,{gold:15,item:'wood',quantity:3},100,100),undefined);
assert.equal(e.plant(world,'carrot',world.day,100,100),undefined);
assert.equal(e.plant(world,'carrot',world.day+1,2,100),undefined);
assert.deepEqual(world,before);
assert(e.plant(world,'carrot',world.day,2,100));
assert.equal(world.gold,146-crops.carrot.cost);
assert.equal(world.village.energy,90);
assert(e.command(world,'pouch',e.season(world.day).crop,world.day,100));
const packedGold=world.gold;
assert(e.plant(world,e.season(world.day).crop,world.day,2,100));
assert.equal(world.village.seeds[e.season(world.day).crop],1);
assert.equal(world.gold,packedGold);
assert.equal(world.village.energy,88);
console.log('World ledger: valid reward+work, full bag to chest, and atomic rejection; paid and packed sowing OK');

const marketState = {village:e.fresh(),gold:200,wood:4,ore:2,day:1,itemsCrafted:0};
const buyPrice = e.buyPrice(marketState,'carrot');
for (let i=0;i<3;i++) assert(e.command(marketState,'buy','carrot',1,100));
const soldOut = structuredClone(marketState);
assert.equal(e.command(marketState,'buy','carrot',1,100),undefined);
assert.deepEqual(marketState,soldOut);
assert.equal(marketState.gold,200-3*buyPrice);
assert.equal(e.stock(marketState,'carrot'),3);
marketState.day++;
e.dawn(marketState);
assert.equal(e.stockLeft(marketState,'carrot'),3);
assert.equal(e.stock(marketState,'carrot'),3);
assert.equal(marketState.gold,200-3*buyPrice);
console.log('Bounded ledger: whole stock, atomic rejected energy and ordinary stock rollover OK');

const field = { status: 'planted', cropType: 'eggplant', stage: 0 };
e.schedule(field, 100);
assert(!e.grow(field, 90099));
assert(e.grow(field, 90100));
assert.equal(field.stage, 1);
field.watered = true;
e.schedule(field, 90101);
assert(e.grow(field, 180101));
assert.equal(field.status, 'ripe');
assert(!e.grow(field, 270101));
// Nine crop varieties, wet legacy saves, resting bushes and repeated helpers share
// one clock. No clicks grant the last stage. Earlier deadlines are never postponed.
for (const [cropType,crop] of Object.entries(crops)) {
  const bed={status:'planted',cropType,stage:0,watered:false};
  e.schedule(bed,1000);
  assert(e.water(bed,2000));
  assert.equal(bed.stage,1);
  assert.equal(bed.growAt,47000);
  const due=e.ripensAt(bed), saved=structuredClone(bed);
  for(let n=0;n<100;n++) assert.equal(e.water(bed,2000+n),false);
  assert.deepEqual(bed,saved);
  assert.equal(e.ripensAt(bed),due);
  assert(e.grow(bed,due));
  assert.equal(bed.status,'ripe');
  assert.equal(e.water(bed,due),false);
  assert(!e.grow(bed,due+1));
  const late={status:'planted',cropType,stage:crop.stages-1,watered:false,growAt:8000};
  assert(e.water(late,7000));
  assert.equal(late.stage,crop.stages-1);
  assert.equal(late.growAt,8000);
  assert(!e.grow(late,7999));
  assert(e.grow(late,8000));
  const reloaded=structuredClone(saved);
  assert.equal(e.water(reloaded,10000),false);
  assert(e.grow(reloaded,due));
  assert.equal(reloaded.status,'ripe');
}
const prewet={status:'tilled',watered:false};
assert(e.water(prewet,1)); assert(!e.water(prewet,2));
assert(!e.water({status:'untilled',watered:false},1));
assert(!e.water({status:'tilled',watered:false,hasSprinkler:true},1));
console.log('9 varieties: one effective pour, 100 repeat attempts each, pinned clock, legacy wet saves and final-stage timer OK');
assert(e.valid(v));
for (const bad of [
  { bag: { wood: 1 } },
  { skills: {} },
  { energy: 101 },
  { story: { mira: 4 } },
  { jobs: [null] },
  { chest: { carrot: -1 } },
  { delivered: [1, 1] },
]) {
  assert.equal(e.valid({ ...v, ...bad }), false);
}
for (const k of Object.keys(e.items)) e.change(s, k, 1);
assert.equal(e.size(v), 12);
assert(Object.keys(v.chest).length > 0);
assert(e.valid(v));
for (let day = 1; day <= 365; day++) {
  s.day = day;
  e.dawn(s);
  for (const k of Object.keys(e.items)) {
    if (e.stockLeft(s, k)) assert(e.price(s, k) < e.buyPrice(s, k));
  }
  assert.equal(e.orders(s).length, day % 3 === 0 ? 4 : 3);
}
// 20k deterministic mixed commands, including stale job IDs, full bags and
// repeated deliveries. No failed transaction may debit the farmer.
let seed = 4752,
  now = 100000000;
function next(limit) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed % limit;
}
const pick = (xs) => xs[next(xs.length)];
let passed = 0;
for (let i = 0; i < 20000; i++) {
  if (i % 120 === 0) {
    s.day++;
    e.dawn(s);
    s.gold += 1000;
    v.feats.mine++;
    v.feats.chop++;
  }
  const action = pick([
    'buy',
    'sell',
    'eat',
    'order',
    'story',
    'start',
    'take',
    'store',
    'withdraw',
    'build',
    'buy',
  ]);
  const key =
    action === 'story'
      ? pick(Object.keys(e.people))
      : action === 'order'
        ? next(4)
        : action === 'build'
          ? pick(Object.keys(e.upgrades))
          : action === 'start'
            ? pick(Object.keys(e.recipes))
            : action === 'take'
              ? v.jobs[0]?.key
              : pick(Object.keys(e.items));
  const ref = action === 'story' ? v.story[key] : action === 'take' ? v.jobs[0]?.id : s.day;
  const before = JSON.stringify(s);
  now += 1000;
  if (doIt(action, key, ref, now)) passed++;
  else assert.equal(JSON.stringify(s), before);
  assert(e.valid(v) && s.gold >= 0 && s.wood >= 0 && s.ore >= 0);
}
assert(passed > 1000);
console.log(
  'Economy · 20,000 actions, ' +
    passed +
    ' accepted. No duplicate claims, failed debits or invalid inventory.',
);

// Old v7 saves have no visits or vintages yet.
const legacy = {village:e.fresh(), gold:0, day:1, itemsCrafted:0};
delete legacy.village.visits;
delete legacy.village.vintages;
assert(e.valid(legacy.village));
const visit = (action,key,ref=1,t=1)=>e.command(legacy,action,key,ref,t);
assert(!visit('visitFarm','bramble',2));
assert(visit('visitFarm','bramble'));
assert(!visit('visitFarm','bramble'));
assert(visit('visitFarm','copper'));
assert.equal(legacy.village.energy,96);
assert(visit('start','wine'));
assert(!visit('take','wine',1,8000));
assert(visit('take','wine',1,8001));
e.change(legacy,'starberry',1);
assert(!visit('start','reserve'));
assert(visit('vintage','wine'));
e.change(legacy,'wine',1);
assert(!visit('vintage','wine'));
assert.equal(legacy.gold,165);
assert(visit('start','reserve'));
assert(visit('take','reserve',2,14001));
assert(e.valid(legacy.village));
assert(!e.valid({...legacy.village,visits:{unknown:true}}));
assert(!e.valid({...legacy.village,vintages:-1}));

// A new farmer can bootstrap a season without buying produce. Claims and
// deliveries carry a day or batch reference to reject stale UI events.
const farm={village:e.fresh(),gold:0,day:1,itemsCrafted:0};
const act=(a,k,ref=farm.day)=>e.command(farm,a,k,ref);
farm.village.energy=0;
assert(!act('sow','carrot'));
const firstSeason=e.season(1);
for(let day=1;day<=7;day++){
  farm.day=day;
  e.dawn(farm);
  assert.equal(e.season(day),firstSeason);
  assert.equal(farm.village.energy,100);
  const crop=firstSeason.crop;
  assert(act('pouch',crop));
  assert(!act('pouch',crop));
  assert(!act('pouch',crop,day-1));
  assert(e.spend(farm.village,2,100));
  assert(act('sow',crop));
  const bed = { status:'planted', cropType:crop, stage:0, watered:false };
  e.schedule(bed, 100);
  assert(e.grow(bed,180100));
  assert.equal(bed.status,'ripe');
  assert.equal(farm.village.seeds[crop],1);
  assert.equal(farm.gold,0);
  assert(e.valid(farm.village));
}
assert.notEqual(e.season(8),firstSeason);
assert.equal(e.season(29),firstSeason);
e.change(farm,'wine',2);
assert(act('age','wine'));
assert(!act('age','wine'));
assert(!act('commission','wine',8));
assert.equal(e.stock(farm,'wine'),1);
farm.day=8;
e.dawn(farm);
assert(!act('commission','wine',9));
assert(act('commission','wine',8));
assert(!act('commission','wine',8));
assert.equal(farm.gold,235);
assert(act('age','wine'));
farm.day=9;
e.dawn(farm);
assert(act('commission','wine',9));
assert.equal(farm.gold,535);
assert.equal(farm.village.medals,1);
assert(!e.valid({...farm.village,cellarDue:-1}));
assert(!e.valid({...farm.village,seeds:{wine:1}}));
assert(e.valid(farm.village));
console.log('Seven days, season rollover, seed pouch, cook and festival cellar commissions OK');
