// Compare routes using identical daily ingredients and the live game ledger.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const source = fs.readFileSync(require.resolve('../src/skyhaven_source.html'), 'utf8');
const crops = require('node:vm').runInNewContext(
  'const ASSETS={}; (' + source.match(/const CROPS = (\{[\s\S]*?\n    \});/)[1] + ')',
);
const e = require('../src/economy')(crops);
const fresh = () => ({village:e.fresh(),gold:0,day:1,itemsCrafted:0,wood:0,ore:0});
const farm = fresh();
delete farm.village.closings;
delete farm.village.shipped;
assert(e.valid(farm.village));
assert.deepEqual(e.quotes(farm,'honey').map(x=>x.day),[1]);
assert.equal(e.freight(farm).bramble.key,'honey');
assert.equal(e.freight(farm).copper.key,'popberry');
assert.equal(e.command(farm,'ship','bramble',1),undefined);
e.change(farm,'honey',2);
const offer = e.freight(farm).bramble;
assert(e.command(farm,'ship','bramble',1));
assert.equal(farm.gold,offer.payout);
assert.equal(e.stock(farm,'honey'),1);
assert(!e.command(farm,'ship','bramble',1));
assert(!e.command(farm,'ship','unknown',1));
assert(e.valid(farm.village));
assert(!e.valid({...farm.village,shipped:{bramble:2}}));
assert(!e.valid({...farm.village,closings:[{day:1,rank:4}]}));
const wine = e.planWine(farm,3);
assert.deepEqual(wine.cost,{popberry:6,honey:3});
assert.equal(wine.raw,228);
assert.equal(wine.sell,345);
assert.equal(wine.seconds,24);
assert.equal(wine.xp,45);
assert.equal(wine.energy,6);
assert.equal(wine.shortfall,6*40+2*47);
assert.equal(wine.inStock,false);
farm.village.upgrades.hearth = true;
farm.village.skills.cook = 45;
assert.equal(e.planWine(farm,3).seconds,12);
assert.equal(e.planWine(farm,3).energy,4);
farm.day++;
e.dawn(farm);
assert(!e.command(farm,'ship','bramble',1));
assert.deepEqual(farm.village.shipped,{});
farm.village.story.mira=2;
farm.village.rep=2;
assert.deepEqual(e.quotes(farm,'carrot').map(row=>row.stall),[19,18]);
for(let day=3;day<=365;day++){
  farm.day=day;
  e.dawn(farm);
  for (const {key,payout} of Object.values(e.freight(farm))) {
    assert(payout>e.price(farm,key));
    if(!e.recipes[key]) assert(payout<e.buyPrice(farm,key));
  }
  const rows=e.quotes(farm,'popberry');
  assert.equal(rows.length,Math.min(day,7));
  assert.equal(rows[0].day,Math.max(day-6,1));
  assert(e.valid(farm.village));
}
function simulate(strategy) {
  const s=fresh(), totals=[];
  let energy=0;
  for(let day=1;day<=28;day++){
    s.day=day;
    if(day>1) e.dawn(s);
    const run=(act,key,ref=day,t=1000)=>assert(e.command(s,act,key,ref,t),act+' '+key);
    const v=s.village;
    if (v.cellarDue && (strategy==='cook' || day%3===0)) run('commission','wine',v.cellarDue);
    run('visitFarm','bramble');run('visitFarm','copper');
    if(strategy==='raw'){
      run('sell','popberry');run('sell','popberry');run('sell','honey');
    }else{
      run('start','wine');
      run('take','wine',v.jobs[0].id,9000);
      if(strategy==='pip')run('vintage','wine');
      else if(strategy==='freight'){
        const id=Object.keys(e.freight(s)).find(k=>e.freight(s)[k].key==='wine');
        if(id)run('ship',id);
        else run('sell','wine');
      }else if(['festival','cook'].includes(strategy) && !v.cellarDue && day<28 &&
        (strategy==='cook'||day%3===2))run('age','wine');
      else run('sell','wine');
    }
    energy+=100-v.energy;
    assert(e.valid(v) && !e.stock(s,'wine'));
    if(day%7===0)totals.push(s.gold-totals.reduce((a,b)=>a+b,0));
  }
  assert(!s.village.cellarDue);
  return {strategy,blossom:totals[0],suncrest:totals[1],emberfall:totals[2],frostlight:totals[3],gold:s.gold,energy,medals:s.village.medals};
}
const results=['raw','quick','freight','pip','festival','cook'].map(simulate);
assert.equal(results[1].gold,115*28);
assert.equal(results[3].gold,165*28);
assert.equal(results[4].medals,9);
assert(results[2].gold>results[1].gold);
console.table(results);
