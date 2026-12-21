// The trading post has one ledger. Craft, sale, food and delivery all draw
// from the same stacks. Game time is injected so timers work across reloads.
function createEconomy(crops) {
  const items = Object.fromEntries(
    Object.entries(crops).map(([id, c]) => [id, { name: c.name, value: c.reward, food: 6, icon: id }]),
  );
  const supplies = {
    wood: ['Oak log', 10, 0, 'woodLog'],
    ore: ['Crystal', 19, 0, 'oreRock'],
    honey: ['Wild honey', 28, 14],
    mushroom: ['Moon cap', 20, 7],
    trout: ['Sky trout', 32],
    koi: ['River koi', 44],
    squid: ['Lantern squid', 52],
    platter: ['Pier platter', 135, 70],
    plank: ['Oak plank', 32],
    lens: ['Prism lens', 58],
    wine: ['Pop Berry Wine', 115, 48],
    reserve: ['Starlight Reserve', 295, 92],
    juice: ['Sunrise juice', 42, 32],
    bread: ['Cloud loaf', 72, 42],
    chowder: ['Fisher’s stew', 96, 60],
    jam: ['Orchard jam', 122, 55],
    light: ['Star lantern', 145, 0, 'lantern'],
    nectar: ['Comet cordial', 218, 80],
  };
  for (const [key, [name, value, food = 0, icon = key]] of Object.entries(supplies))
    items[key] = { name, value, food, icon };
  const professions = { farm: 'Farming', wood: 'Forestry', ore: 'Mining', cook: 'Cooking', smith: 'Artisan' };
  const people = {
    mira: { name: 'Mira', role: 'Merchant', place: 'Home farm', camera: 'farm' },
    pip: { name: 'Pip', role: 'Cook', place: 'Amber Orchard', camera: 'orchard' },
    flint: { name: 'Flint', role: 'Smith', place: 'Starfall Quarry', camera: 'quarry' },
  };
  const recipes = {
    juice: { cost: { carrot: 2 }, skill: 'cook', seconds: 4 },
    wine: { cost: { popberry: 2, honey: 1 }, skill: 'cook', seconds: 8 },
    reserve: { cost: { wine: 1, starberry: 1 }, skill: 'cook', seconds: 14, vintage: true },
    plank: { cost: { wood: 2 }, skill: 'smith', seconds: 4 },
    lens: { cost: { ore: 2 }, skill: 'smith', seconds: 5 },
    bread: { cost: { wheat: 2 }, skill: 'cook', seconds: 6 },
    platter: { cost: { koi: 1, squid: 1 }, skill: 'cook', seconds: 7 },
    chowder: { cost: { trout: 1, mushroom: 1 }, skill: 'cook', seconds: 7, friend: 'pip' },
    light: { cost: { plank: 1, lens: 1 }, skill: 'smith', seconds: 9, friend: 'flint' },
    jam: { cost: { blueberry: 1, honey: 1 }, skill: 'cook', seconds: 8, level: 2 },
    nectar: { cost: { starberry: 1, juice: 1 }, skill: 'cook', seconds: 12, level: 3 },
  };
  // Each chain carries its own stage. Include the expected stage with the
  // command to reject stale double clicks even when the next quest is ready.
  const stories = {
    mira: [
      [
        'A little orange',
        'The Skywhale carried our mail until the fog came. Help me start a market to bring her home. Grow a carrot for the first stall?',
        { carrot: 1 },
        42,
        'Flower baskets',
        'harvest',
      ],
      [
        'Windproof crates',
        'A gust sent my stock straight into the falls! Could you build a crate from two planks?',
        { plank: 2 },
        105,
        'Better selling prices',
      ],
      [
        'Letters for the sky',
        'A little jar of jam keeps a long journey sweet. I’ll tuck it in with the mail.',
        { jam: 1 },
        190,
        'Merchant’s discount',
      ],
    ],
    pip: [
      [
        'Breakfast shift',
        'The other cooks left for the mainland. Press two carrots into a sunrise juice and I’ll teach you my best soup.',
        { juice: 1 },
        78,
        'Fisher’s stew recipe',
      ],
      [
        'A warm welcome',
        'It gets cold in the clouds. Catch a trout at the pier and find a moon cap for the lookout’s supper.',
        { chowder: 1 },
        146,
        'Extra energy from food',
      ],
      [
        'A taste of home',
        'We used to watch for her shadow as the loaves cooled. Let’s set out a picnic again.',
        { bread: 1, nectar: 1 },
        365,
        '+20 maximum energy',
      ],
    ],
    flint: [
      [
        'A spark in the fog',
        'Our lighthouse needs a new mirror. Mine a crystal vein, then polish two crystals into a prism lens.',
        { lens: 1 },
        98,
        'Star lantern recipe',
        'mine',
      ],
      [
        'Light the way',
        'The lantern needs a frame and a lens. A steady light will guide our pilot through the fog.',
        { light: 1 },
        210,
        'Stronger mining tools',
      ],
      [
        'The last rivet',
        'You can hear a loose board from a mile away up here. Bring me supplies for a landing rail.',
        { plank: 2, ore: 3 },
        202,
        'Extra workshop slot',
        'chop',
      ],
    ],
  };
  const upgrades = {
    satchel: ['Waxed satchel', 'Carry 18 stacks instead of 12.', { wood: 3, ore: 1 }, 90, 1],
    beds: ['Terraced beds', 'Double harvests on the front row.', { wood: 5, ore: 2 }, 125, 1],
    hearth: ['Copper stove', 'Halve all future production times.', { plank: 2, ore: 3 }, 165, 2],
    windmill: ['Wind mill', 'Collect one free loaf per new day.', { plank: 3, lens: 1 }, 235, 3],
  };
  // Each resident keeps one design. Gifts are permanent, unlike a daily visit.
  const keepsakeCosts = { bramble: ['wood','popberry'], copper: ['ore','honey'] };
  const skills = Object.keys(professions);
  const zeros = (keys) => Object.fromEntries(keys.map((k) => [k, 0]));
  const fresh = () => ({
    bag: {},
    chest: {},
    energy: 100,
    restAt: 0,
    rep: 0,
    skills: zeros(skills),
    story: zeros(Object.keys(stories)),
    feats: zeros(['mine', 'chop', 'harvest']),
    jobs: [],
    nextJob: 1,
    upgrades: {},
    delivered: [],
    bought: {},
    camped: false,
    medals: 0,
    orders: 0,
    festival: 0,
    vintages: 0,
    visits: {},
    keepsakes: {},
    seeds: {},
    seedDay: 0,
    shipped: {},
    closings: [],
    cellarDue: 0,
  });
  const maxEnergy = (v) => 100 + (v.story.pip === 3 ? 20 : 0);
  const capacity = (v) => (v.story.flint === 3 ? 3 : 2);
  const level = (v, skill) => Math.min(10, 1 + Math.floor(v.skills[skill] / 30));
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  // Match the existing village save format for item stacks. Gold and raw
  // materials retain their normal progression, bounded by integer precision.
  const stackCount = (n) => count(n) && n < 1e9;
  const positive = (n) => count(n) && n > 0;
  const stock = (s, k) => (k === 'wood' || k === 'ore' ? s[k] : Object.hasOwn(s.village.bag,k) ? s.village.bag[k] : 0);
  const size = (v) => Object.values(v.bag).filter(Boolean).length;
  const slots = (v) => (v.upgrades.satchel ? 18 : 12);
  const canCarry = (v, k) => ['wood', 'ore'].includes(k) || v.bag[k] > 0 || size(v) < slots(v);
  const has = (s, cost) => Object.entries(cost).every(([k, n]) =>
    Object.hasOwn(items,k) && positive(n) && count(stock(s,k)) && stock(s,k) >= n);
  function stockChange(s,k,delta) {
    if (!Object.hasOwn(items,k) || !Number.isSafeInteger(delta)) return;
    const raw = k === 'wood' || k === 'ore';
    const where = !raw && delta > 0 && !canCarry(s.village,k) ? 'chest' : 'bag';
    const bucket = raw ? s : s.village[where];
    const before = raw || Object.hasOwn(bucket,k) ? bucket[k] : 0;
    const inRange = raw ? count : stackCount;
    if (!inRange(before)) return;
    const after = before + delta;
    if (!inRange(after)) return;
    return {bucket,after,where};
  }
  const change = (s,k,delta) => {
    const plan = stockChange(s,k,delta);
    if (!plan) return;
    plan.bucket[k] = plan.after;
    return plan.where;
  };
  const canPay = (s,delta) =>
    count(s.gold) && Number.isSafeInteger(delta) && count(s.gold + delta);
  const canSettle = (s,cost,reward) => canPay(s,reward) && has(s,cost) &&
    Object.entries(cost).every(([k,n]) => stockChange(s,k,-n));
  function trade(s, cost, reward) {
    if (!canSettle(s,cost,reward)) return false;
    for (const [k, n] of Object.entries(cost)) change(s, k, -n);
    s.gold += reward;
    return true;
  }
  // A world pickup is a single gold/item award, optionally paid for in energy.
  // Plan both destinations before spending or writing either balance.
  function worldCreditPlan(s,{gold=0,item,quantity=0}) {
    if (!count(gold) || (gold && !canPay(s,gold))) return;
    const stock = item === undefined ? null : positive(quantity) && stockChange(s,item,quantity);
    if (item === undefined ? quantity !== 0 : !stock) return;
    if (!gold && !stock) return;
    return {gold,stock,item};
  }
  const canCreditWorld = (s, reward) => !!worldCreditPlan(s,reward);
  function creditWorld(s,reward,cost=0,now=Date.now()) {
    const plan = worldCreditPlan(s,reward);
    if (!plan || !count(cost) || (cost && !spend(s.village,cost,now))) return;
    if (plan.gold) s.gold += plan.gold;
    if (plan.stock) plan.stock.bucket[plan.item] = plan.stock.after;
    return plan.stock?.where ?? true;
  }
  function plant(s,key,day,cost=0,now=Date.now()) {
    const v = s.village;
    if (day !== s.day || !Object.hasOwn(crops,key) || !count(cost)) return;
    const packed = v.seeds && Object.hasOwn(v.seeds,key) ? v.seeds[key] : 0;
    const price = crops[key].cost;
    if (!count(packed) || packed > 2 || (!packed && (!positive(price) || !canPay(s,-price)))) return;
    if (cost && !spend(v,cost,now)) return;
    if (packed) v.seeds[key]--;
    else s.gold -= price;
    return true;
  }
  const seasons = [
    { name: 'Blossom', crop: 'popberry', row: 1 },
    { name: 'Suncrest', crop: 'sunflower', row: 2 },
    { name: 'Emberfall', crop: 'pumpkin', row: 3 },
    { name: 'Frostlight', crop: 'starberry', row: 0 },
  ];
  const season = day => seasons[Math.floor((day - 1) / 7) % seasons.length];
  const cellarLabel = s => !s.village.cellarDue ? '' : s.village.cellarDue > s.day
    ? 'Aging until day ' + s.village.cellarDue : 'Aged bottle ready';
  const commission = day => day % 3 === 0 ? 300 : 235;
  const cropKeys = Object.keys(crops);
  const focus = s => cropKeys[(s.day - 1) % cropKeys.length];
  const stallPrice = (day, rank, k) =>
    Math.round(items[k].value * (1 + (focus({day}) === k ? 0.2 : 0) + (rank >= 2 ? 0.1 : 0)));
  const shelfPrice = (rank,k) => Math.ceil(items[k].value * (rank >= 3 ? 1.45 : 1.65));
  const price = (s,k) => stallPrice(s.day,s.village.story.mira,k);
  const buyPrice = (s,k) => shelfPrice(s.village.story.mira,k);

  // Each ferry has one cargo space. Raw goods always pay less than buying
  // the same item back, including after Mira's discount.
  const routes = {
    bramble: { name:'Bramblebank', wants:['honey','plank','wine','ore','trout','bread','mushroom'] },
    copper: { name:'Copperwick', wants:['popberry','wood','wheat','juice','sunflower','koi','wine'] },
  };
  function freightFor(day, rank) {
    const result = {};
    for (const [id,{name,wants}] of Object.entries(routes)) {
      const key = wants[(day-1) % wants.length];
      const rate = 140 + (day % 3) * 10;
      const premium = Math.round(items[key].value * rate / 100);
      const payout = recipes[key] ? premium : Math.min(premium,shelfPrice(rank,key)-1);
      result[id] = { name, key, payout };
    }
    return result;
  }
  const freight = s => freightFor(s.day,s.village.story.mira);
  function quotes(s,key) {
    // Store only the day and friendship tier that actually closed. An old
    // save starts with today instead of inventing previous quotes.
    return [...(s.village.closings || []),{day:s.day,rank:s.village.story.mira}].map(({day,rank})=>{
      const offer = Object.values(freightFor(day,rank)).find(o=>o.key===key);
      return { day, stall:stallPrice(day,rank,key), offer:offer?.payout || 0 };
    });
  }
  function planWine(s, count) {
    const v=s.village, recipe=recipes.wine;
    const cost={}, xp=15*count;
    let energy=0,raw=0,shortfall=0,inStock=true;
    for (const [key,amount] of Object.entries(recipe.cost)) {
      cost[key]=amount*count;
      raw+=price(s,key)*cost[key];
      const missing=Math.max(0,cost[key]-stock(s,key));
      shortfall+=buyPrice(s,key)*missing;
      if (stockLeft(s,key)<missing) inStock=false;
    }
    // Sequential batches. Each collection may raise the next batch's skill.
    const skills={...v.skills};
    for(let i=0;i<count;i++){
      energy+=productionCost({skills},recipe);
      skills.cook+=15;
    }
    const seconds=count*recipe.seconds*(v.upgrades.hearth?0.5:1);
    return {cost,energy,xp,seconds,raw,shortfall,inStock,sell:price(s,'wine')*count};
  }
  const boughtToday = (v,k) => Object.hasOwn(v.bought,k) ? v.bought[k] : 0;
  const stockLeft = (s,k) => {
    const bought = boughtToday(s.village,k);
    return Object.hasOwn(items,k) && !Object.hasOwn(recipes,k) && count(bought)
      ? Math.max(0,3-bought) : 0;
  };
  const storyReady = (s, row) => !!row && has(s, row[2]) && (!row[5] || s.village.feats[row[5]] > 0);
  const productionCost = (v, r) => (level(v, r.skill) >= 3 ? 1 : 2);
  const unlocked = (v, r) => (!r.vintage || v.vintages > 0) && (!r.friend || v.story[r.friend] > 0) && level(v, r.skill) >= (r.level || 1);
  function orders(s) {
    const k = focus(s),
      d = s.day;
    const list = [
      ['Fresh off the field', { [k]: 1 }, items[k].value + 45, 'farm'],
      [
        ['Pier repairs', { wood: 3, ore: 1 }, 86, 'smith'],
        ['Lunch run', { carrot: 1, wheat: 1 }, 80, 'farm'],
        ['Tea for two', { honey: 1, mushroom: 1 }, 88, 'cook'],
      ][(d - 1) % 3],
      [
        ['Morning ferry', { juice: 1, plank: 1 }, 125, 'cook'],
        ['Survey team', { lens: 1, wood: 2 }, 125, 'ore'],
        ['Bakery order', { bread: 1, honey: 1 }, 152, 'cook'],
      ][(d - 1) % 3],
    ];
    if (d % 3 === 0) list.push(['Lantern festival', { light: 1, bread: 1 }, 365, 'smith']);
    return list;
  }
  // Watering a dry bed can start a sprout, but cannot finish the last stage.
  // Moisture is already persisted: reload, tools and guests share one allowance.
  const canWater = p => !p.hasSprinkler && !p.watered && (p.status === 'planted' || p.status === 'tilled');
  const stageMs = p => p.watered ? 45000 : 90000;
  function water(p, now) {
    if (!canWater(p)) return false;
    p.watered = true;
    if (p.status === 'planted') {
      p.stage = Math.min(p.stage + 1, crops[p.cropType].stages - 1);
      schedule(p, now);
    }
    return true;
  }
  const ripensAt = p => p.growAt + Math.max(0,crops[p.cropType].stages - p.stage - 1) * stageMs(p);
  // Persist the next deadline, so restoring a save cannot restart a timer.
  function schedule(p, now) {
    if (p.status !== 'planted') {
      p.growAt = 0;
      return;
    }
    const deadline = now + stageMs(p);
    p.growAt = Math.min(p.growAt || deadline, deadline);
  }
  function grow(p, now) {
    if (p.status !== 'planted' || !p.growAt || p.growAt > now) return false;
    const ms = stageMs(p);
    const count = 1 + Math.floor((now - p.growAt) / ms);
    p.stage = Math.min(crops[p.cropType].stages, p.stage + count);
    if (p.stage >= crops[p.cropType].stages) {
      p.status = 'ripe';
      p.growAt = 0;
    } else p.growAt += ms * count;
    return true;
  }
  const validEnergy = (v) => count(v.energy) && v.energy <= maxEnergy(v) && count(v.restAt);
  const restGain = (v,now) => v.restAt && now > v.restAt
    ? Math.floor((now-v.restAt)/12000) : 0;
  function recover(v, now) {
    if (!validEnergy(v) || !count(now) || v.energy === maxEnergy(v)) return false;
    const gain = restGain(v,now);
    if (gain <= 0) return false;
    v.energy = Math.min(maxEnergy(v), v.energy + gain);
    v.restAt = v.energy === maxEnergy(v) ? 0 : v.restAt + gain * 12000;
    return true;
  }
  const canSpend = (v,n,now) => positive(n) && count(now) && validEnergy(v) &&
    Math.min(maxEnergy(v),v.energy+restGain(v,now)) >= n;
  function spend(v, n, now) {
    if (!canSpend(v,n,now)) return false;
    recover(v,now);
    v.energy -= n;
    if (!v.restAt) v.restAt = now;
    return true;
  }
  function dawn(s) {
    const v = s.village;
    v.energy = maxEnergy(v);
    v.restAt = 0;
    v.bought = {};
    v.shipped = {};
    const yesterday = s.day - 1;
    const previous = (v.closings || []).filter(c => c.day < yesterday && c.day >= s.day-6);
    if (yesterday > 0) previous.push({day:yesterday,rank:v.story.mira});
    v.closings = previous;
    v.delivered = [];
    v.camped = false;
    v.visits = {};
    if (v.upgrades.windmill) change(s, 'bread', 1);
  }
  function command(s, action, key, ref, now = Date.now()) {
    const v = s.village;
    const item = Object.hasOwn(items, key) ? items[key] : null;
    if (action === 'ship' && ref === s.day && Object.hasOwn(routes,key) && !v.shipped?.[key]) {
      const { name, key:good, payout } = freight(s)[key];
      if (!trade(s,{[good]:1},payout)) return;
      (v.shipped ??= {})[key]=true;
      return items[good].name+' sent to '+name+' · +'+payout+'G';
    }
    if (action === 'pouch' && ref === s.day && key === season(s.day).crop && v.seedDay !== s.day) {
      if (v.seeds?.[key] >= 2) return;
      (v.seeds ??= {})[key] = 2;
      v.seedDay = s.day;
      return item.name + ' · Pouch filled to 2 seeds';
    }
    if (action === 'sow') return plant(s,key,ref);
    if (action === 'age' && ref === s.day && !v.cellarDue && key === 'wine' && trade(s, { wine: 1 }, 0)) {
      v.cellarDue = s.day + 1;
      return cellarLabel(s);
    }
    if (action === 'commission' && key === 'wine' && v.cellarDue && ref === v.cellarDue && ref <= s.day) {
      const reward = commission(s.day);
      if (!trade(s,{},reward)) return;
      v.cellarDue = 0;
      const festival = s.day % 3 === 0;
      if (festival) v.medals++;
      return '+' + reward + 'G · ' + (festival ? 'Festival medal!' : 'Visiting cook served');
    }
    if (action === 'keepsake' && typeof key === 'string' && Object.hasOwn(keepsakeCosts, key)) {
      if (v.keepsakes?.[key] || !keepsakeCosts[key].includes(ref) || !trade(s, { [ref]: 1 }, 0)) return;
      (v.keepsakes ??= {})[key] = ref;
      return 'Gifted ' + items[ref].name;
    }
    // Visits are part of the same ledger as production. Day guards reject stale clicks.
    if (action === 'visitFarm' && ref === s.day && !v.visits?.[key]) {
      const gift = { bramble: 'popberry', copper: 'honey' }[key];
      const qty = key === 'bramble' ? 2 : 1;
      if (typeof gift !== 'string' || !stockChange(s,gift,qty) || !spend(v,2,now)) return;
      const dest = change(s, gift, qty);
      (v.visits ??= {})[key] = true;
      v.skills.farm += 5;
      return '+' + qty + ' ' + items[gift].name + ' → ' + dest + ' · +5 Farming XP';
    }
    if (action === 'vintage' && ref === s.day && key === 'wine' && !v.visits?.cellar && trade(s, { wine: 1 }, 165)) {
      (v.visits ??= {}).cellar = true;
      v.vintages = (v.vintages || 0) + 1;
      v.skills.cook += 10;
      return '+165G · +10 Cooking XP' + (v.vintages === 1 ? ' · Starlight Reserve unlocked!' : '');
    }
    if (action === 'store' && item) {
      const amount = stock(s,key);
      const before = Object.hasOwn(v.chest,key) ? v.chest[key] : 0;
      if (!positive(amount) || !stackCount(before) || !stackCount(before+amount) ||
          !change(s,key,-amount)) return;
      v.chest[key] = before + amount;
      return amount + ' × ' + item.name + ' safely stored';
    }
    if (action === 'withdraw' && item && positive(v.chest[key]) && canCarry(v,key)) {
      if (!stackCount(v.chest[key]) || !change(s,key,v.chest[key])) return;
      delete v.chest[key];
      return item.name + ' moved to your bag';
    }
    if (action === 'buy' && item && canCarry(v,key) && stockLeft(s,key) > 0) {
      const price = buyPrice(s,key);
      if (!positive(price) || !canPay(s,-price) || !change(s,key,1)) return;
      s.gold -= price;
      v.bought[key] = boughtToday(v,key) + 1;
      return 'Bought ' + item.name + ' · −' + price + 'G';
    }
    if (action === 'sell' && item && trade(s, { [key]: 1 }, price(s, key)))
      return 'Sold ' + item.name + ' · +' + price(s, key) + 'G';
    if (action === 'eat' && item?.food && validEnergy(v) && v.energy < maxEnergy(v) && trade(s, { [key]: 1 }, 0)) {
      const gain = Math.min(item.food + (v.story.pip >= 2 ? 5 : 0), maxEnergy(v) - v.energy);
      v.energy += gain;
      if (v.energy === maxEnergy(v)) v.restAt = 0;
      return item.name + ' · +' + gain + ' energy';
    }
    if (action === 'start' && Object.hasOwn(recipes, key)) {
      const r = recipes[key];
      if (
        !unlocked(v, r) ||
        v.jobs.length >= capacity(v) ||
        !canSettle(s, r.cost, 0) ||
        !spend(v, productionCost(v, r), now)
      )
        return;
      trade(s, r.cost, 0);
      v.jobs.push({ key, id: v.nextJob++, end: now + r.seconds * (v.upgrades.hearth ? 500 : 1000) });
      return 'Making ' + item.name + ' · Keep playing while it finishes.';
    }
    if (action === 'take') {
      const i = v.jobs.findIndex((j) => j.id === ref && j.key === key && j.end <= now);
      if (i < 0) return;
      const where = change(s,key,1);
      if (!where) return;
      v.jobs.splice(i,1);
      v.skills[recipes[key].skill] += 15;
      s.itemsCrafted++;
      return item.name + ' added to your ' + where + ' · +15 skill XP';
    }
    if (action === 'story' && Object.hasOwn(stories, key) && ref === v.story[key]) {
      const row = stories[key][ref];
      if (!storyReady(s,row) || !validEnergy(v) || !trade(s,row[2],row[3])) return;
      v.story[key]++;
      v.rep++;
      if (key === 'pip' && ref === 2) v.energy += 20;
      return people[key].name + ' · +' + row[3] + 'G · ' + row[4];
    }
    if (action === 'order' && ref === s.day && Number.isInteger(key) && !v.delivered.includes(key)) {
      const row = orders(s)[key];
      if (!row || !trade(s, row[1], row[2])) return;
      v.delivered.push(key);
      v.orders++;
      v.skills[row[3]] += 10;
      if (key === 0) s.orderDone = true;
      if (key === 3) {
        v.medals++;
        v.festival++;
      }
      return 'Delivered · +' + row[2] + 'G · +10 skill XP' + (key === 3 ? ' · Festival medal!' : '');
    }
    if (action === 'build' && Object.hasOwn(upgrades, key)) {
      const [name, , cost, gold, rep] = upgrades[key];
      if (v.upgrades[key] || s.gold < gold || v.rep < rep || !trade(s, cost, -gold)) return;
      v.upgrades[key] = true;
      return name + ' installed on your farm!';
    }
  }
  function valid(v) {
    const obj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
    const n = (x) => Number.isSafeInteger(x) && x >= 0 && x < 1e9;
    const subset = (o, keys, fn) => obj(o) && Object.entries(o).every(([k, x]) => keys.includes(k) && fn(x));
    const stats = (o, keys) => subset(o, keys, n) && keys.every((k) => Object.hasOwn(o, k));
    return (
      obj(v) &&
      (v.shipped === undefined || subset(v.shipped,Object.keys(routes),x=>x===true)) &&
      (v.closings === undefined || (Array.isArray(v.closings) && v.closings.length<=6 &&
        v.closings.every((c,i,a)=>obj(c) && n(c.day) && c.day>(i?a[i-1].day:0) && n(c.rank) && c.rank<=3))) &&
      (v.seedDay === undefined || n(v.seedDay)) &&
      (v.cellarDue === undefined || n(v.cellarDue)) &&
      (v.seeds === undefined || subset(v.seeds, seasons.map(x => x.crop), x => n(x) && x <= 2)) &&
      (v.keepsakes === undefined || (obj(v.keepsakes) && Object.entries(v.keepsakes).every(([stop, item]) =>
        Object.hasOwn(keepsakeCosts, stop) && keepsakeCosts[stop].includes(item)))) &&
      (v.vintages === undefined || n(v.vintages)) &&
      (v.visits === undefined || subset(v.visits, ['bramble','copper','cellar'], x => x === true)) &&
      stats(v.skills, skills) &&
      stats(v.story, Object.keys(stories)) &&
      stats(v.feats, ['mine', 'chop', 'harvest']) &&
      Object.values(v.story).every((x) => x <= 3) &&
      v.rep === Object.values(v.story).reduce((a, b) => a + b, 0) &&
      subset(
        v.bag,
        Object.keys(items).filter((k) => !['wood', 'ore'].includes(k)),
        n,
      ) &&
      subset(v.chest, Object.keys(items), n) &&
      subset(v.bought, Object.keys(items), (x) => n(x) && x <= 3) &&
      subset(v.upgrades, Object.keys(upgrades), (x) => x === true) &&
      size(v) <= slots(v) &&
      n(v.energy) &&
      v.energy <= maxEnergy(v) &&
      Number.isSafeInteger(v.restAt) &&
      v.restAt >= 0 &&
      typeof v.camped === 'boolean' &&
      Array.isArray(v.delivered) &&
      v.delivered.every((x) => n(x) && x < 4) &&
      new Set(v.delivered).size === v.delivered.length &&
      [v.orders, v.festival, v.medals, v.nextJob].every(n) &&
      v.nextJob > 0 &&
      Array.isArray(v.jobs) &&
      v.jobs.length <= capacity(v) &&
      new Set(v.jobs.map((j) => j?.id)).size === v.jobs.length &&
      v.jobs.every(
        (j) =>
          obj(j) &&
          typeof j.key === 'string' &&
          Object.hasOwn(recipes, j.key) &&
          n(j.id) &&
          j.id > 0 &&
          j.id < v.nextJob &&
          Number.isSafeInteger(j.end) &&
          j.end > 0,
      )
    );
  }
  return {
    grow,
    schedule,
    canWater, water, ripensAt,
    productionCost,
    size,
    slots,
    canCarry,
    items,
    professions,
    keepsakeCosts,
    people,
    recipes,
    stories,
    upgrades,
    fresh,
    maxEnergy,
    capacity,
    level,
    stock,
    has,
    change,
    canCreditWorld, creditWorld, plant, canSpend, trade,
    season,
    cellarLabel,
    commission,
    freight,
    quotes,
    planWine,
    focus,
    price,
    buyPrice,
    stockLeft,
    storyReady,
    unlocked,
    orders,
    recover,
    spend,
    dawn,
    command,
    valid,
  };
}
if (typeof module !== 'undefined') module.exports = createEconomy;
