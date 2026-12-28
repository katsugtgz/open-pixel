const economy = createEconomy(CROPS);
state.village = economy.fresh();
const villageTabs = {
  stories: 'Stories',
  bag: 'Bag',
  trade: 'Trade',
  make: 'Make',
  orders: 'Orders',
  farm: 'Farm',
  travel: 'Travel',
};
let marketTab = 'stories',
  marketPerson = 'mira',
  marketSecond = -1,
  readyJobs = '';
let localSpeaker = null;
let lastStoryDelivery = null;
const itemIcon = (k) => '<img class="goods" alt="" src="' + ASSETS[economy.items[k].icon] + '">';
const owned = (k) => economy.stock(state, k);
const actionButton = (action, key, label, enabled = true, ref = 0, cls = '') =>
  '<button class="marketAction ' +
  cls +
  '" data-action="' +
  action +
  '" data-key="' +
  key +
  '" data-ref="' +
  ref +
  '" ' +
  (enabled ? '' : 'disabled') +
  '>' +
  label +
  '</button>';
function ingredients(cost) {
  return Object.entries(cost)
    .map(
      ([k, n]) =>
        '<span class="ingredient ' +
        (owned(k) >= n ? 'enough' : '') +
        '">' +
        itemIcon(k) +
        economy.items[k].name +
        ' <b>' +
        owned(k) +
        '/' +
        n +
        '</b></span>',
    )
    .join('');
}
function orderReady() {
  return economy
    .orders(state)
    .some((row, i) => !state.village.delivered.includes(i) && economy.has(state, row[1]));
}
function readyStory(id) {
  return economy.storyReady(state, economy.stories[id][state.village.story[id]]);
}
function updateTimers(now = Date.now()) {
  const { jobs, cellarDue } = state.village;
  const hud = byId('batchHud');
  hud.hidden = !jobs.length && !cellarDue;
  if (watchField || marketTab === 'farm' && !byId('villageModal').classList.contains('hidden')) fieldClock(now);
  if (hud.hidden) return;
  const first = jobs.reduce((a,b) => !a || a.end > b.end ? b : a, null);
  const count = jobs.length + Number(!!cellarDue);
  const aged = cellarDue && cellarDue <= state.day;
  const text = first && !aged
    ? economy.items[first.key].name + ' · ' + (first.end <= now ? 'Ready' : Math.ceil((first.end-now)/1000)+'s')
    : economy.cellarLabel(state);
  hud.textContent = text + (count > 1 ? '  +' + (count-1) : '');
  hud.classList.toggle('ready', !!aged || !!first && first.end <= now);
}
function marketHud() {
  const v = state.village;
  displayPin();
  updateTimers();
  byId('energyValue').textContent = v.energy;
  byId('energyValue').classList.toggle('low', v.energy < 15);
  byId('marketDot').hidden = !(readyJobs || Object.keys(economy.people).some(readyStory) || orderReady());
  byId('villageButton').title =
    'Village (V) · ' +
    v.energy +
    '/' +
    economy.maxEnergy(v) +
    ' energy' +
    (readyJobs ? ' · Workshop ready' : '');
  const count = Object.values(v.bag).reduce((sum, n) => sum + n, 0);
  byId('harvestValue').textContent = count;
  byId('harvestHudBox').title = 'Backpack (I) · ' + count + ' goods';
  const season = economy.season(state.day);
  for (const p of plots)
    p.mat.color.setHex(v.upgrades.beds && p.row === 4 ? 0xffd67d : p.row === season.row ? 0xb2ffbd : 0xffffff);
  for (const button of document.querySelectorAll('[data-cat="seeds"]')) {
    const key = button.dataset.tool.slice(5), count = v.seeds?.[key];
    const badge = button.querySelector('.right-1');
    badge.textContent = count ? '×' + count : CROPS[key].cost + 'G';
    badge.classList.toggle('packedSeed', !!count);
  }
}
function work(cost, skill, amount = 0, settle) {
  const v = state.village;
  if (skill && economy.level(v, skill) >= 3) cost = Math.max(1, cost - 1);
  const now = Date.now();
  if (!economy.canSpend(v,cost,now)) {
    showToast('Low energy · Eat from your bag, visit the fire or rest until tomorrow.', 'heart');
    return false;
  }
  const result = settle ? settle(cost,now) : economy.spend(v,cost,now);
  if (!result) {
    showToast('Could not complete this action. Check your bag or supplies.','chest',true);
    return false;
  }
  if (amount) {
    const prev = economy.level(v, skill);
    v.skills[skill] += amount;
    if (economy.level(v, skill) > prev)
      showToast(economy.professions[skill] + ' level ' + economy.level(v, skill) + '!', 'crestEmblem');
  }
  return result;
}
function workForReward(cost,skill,amount,reward) {
  return work(cost,skill,amount,(energy,now)=>economy.creditWorld(state,reward,energy,now));
}
function plantWithWork(key) {
  return work(2,'farm',2,(energy,now)=>economy.plant(state,key,state.day,energy,now));
}
function storeCrop(plot, comboBonus) {
  const v = state.village,
    key = plot.cropType;
  const season = economy.season(state.day);
  const bonus = plot.row === season.row && key === season.crop;
  const n = bonus || (v.upgrades.beds && plot.row === 4) ? 2 : 1;
  const location = workForReward(1,'farm',6,{item:key,quantity:n,gold:comboBonus});
  if (!location) return;
  if (location === 'chest') showToast('Bag full · Crop sent to your home chest.', key);
  v.feats.harvest++;
  if (location === 'bag' && v.feats.harvest === 1)
    showToast('In your bag! Open Village to trade, make or deliver.', key);
  return n;
}
function restByFire() {
  const v = state.village;
  if (v.camped || v.energy >= economy.maxEnergy(v)) {
    showToast(v.camped ? 'Rest here again tomorrow.' : 'Already full of energy.', 'campfire');
    return;
  }
  const gain = Math.min(economy.maxEnergy(v) - v.energy, 30);
  v.energy += gain;
  v.camped = true;
  if (v.energy === economy.maxEnergy(v)) v.restAt = 0;
  showToast('Warm by the fire · +' + gain + ' energy', 'campfire');
  updateHud();
}
function marketHeading(title, detail) {
  return '<div class="bookHeading"><h3>' + title + '</h3><p>' + detail + '</p></div>';
}
const featLabel = { mine: 'Mine a vein', harvest: 'Harvest a crop', chop: 'Fell a tree' };
function storyPage(v) {
  const id = marketPerson,
    person = economy.people[id],
    stage = v.story[id],
    quest = economy.stories[id][stage];
  const message =
    v.rep >= 9
      ? 'All nine stories complete · Thank you for delivering every letter!'
      : v.rep >= 6
        ? 'The Skywhale is home! · ' + v.rep + '/9 stories · ' + (9-v.rep) + (v.rep===8?' letter left':' letters left')
        : v.rep + '/6 letters · Bring the Skywhale home · ' + v.rep + '/9 stories';
  const intro =
    '<div id="skyIllustration"><canvas width="216" height="36"></canvas><div><small>THE LOST AIRSHIP</small><h3>' +
    message +
    '</h3></div></div>';
  const cast =
    '<div id="cast">' +
    Object.entries(economy.people)
      .map(
        ([key, p]) =>
          '<button data-person="' +
          key +
          '" aria-pressed="' +
          (key === id) +
          '"><img alt="" src="' +
          villagerPortrait(key) +
          '"><span>' +
          p.name +
          '<small>' +
          p.role +
          '</small></span>' +
          (readyStory(key) ? '<b>!</b>' : '') +
          '</button>',
      )
      .join('') +
    '</div>';
  const where = actionButton('visit', id, 'View ' + person.place, true, 0, 'subtle');
  const benefit = ['Flower baskets and ferry trails.', 'The stalls light up.', 'The Skywhale returns.'];
  const milestones = [1, 3, 6];
  const next = milestones.findIndex((n) => n > v.rep);
  const line =
    next >= 0
      ? 'At ' + milestones[next] + (next ? ' letters' : ' letter') + ' · ' + benefit[next]
      : 'Free Skywhale flights are available below.';
  const flights =
    v.rep < 6
      ? ''
      : '<div class="flightChoices">' +
        Object.entries(mailStops)
          .map(([key, [name]]) => actionButton('fly', key, 'Fly to ' + name))
          .join('') +
        '</div>';
  const service = id==='mira'?'Visit my stall':id==='pip'?'Cook with Pip':'Craft with Flint';
  const localAction = actionButton('tab',id==='mira'?'trade':'make',service,true,0,'subtle');
  const letterPrefix=localSpeaker?'':intro+cast;
  const location = localSpeaker ? localAction :
    '<div class="marketRow endLine">' +
    where +
    actionButton(
      'tab',
      id === 'mira' ? 'trade' : 'make',
      id === 'mira' ? 'Trade with Mira' : 'View recipes',
      true,
      0,
      'subtle',
    ) +
    '</div>' +
    flights;
  if (!quest)
    return (
      letterPrefix +
      marketHeading(
        person.name + ' · All letters sent',
        '“I knew we could count on you. Leave the mail with me and go see who else needs a hand.”',
      ) +
      location
    );
  const [title, words, cost, gold, unlock, feat] = quest;
  const task = feat
    ? '<span class="ingredient ' +
      (v.feats[feat] ? 'enough' : '') +
      '">' +
      (v.feats[feat] ? '✓ ' : '') +
      featLabel[feat] +
      '</span>'
    : '';
  const hint =
    id === 'mira' && stage === 0 && !readyStory('mira')
      ? actionButton('plant', 'carrot', 'Plant carrots', true, 0, 'subtle')
      : '';
  return (
    letterPrefix +
    '<div class="letter"><small>' +
    person.name +
    ' · Letter ' +
    (stage + 1) +
    ' of 3</small><h3>' +
    title +
    '</h3><p>“' +
    words +
    '”</p><div class="needs">' +
    task +
    ingredients(cost) +
    '</div>' +
    '<div class="marketRow"><div class="rowCopy"><b>+' +
    gold +
    'G &nbsp;·&nbsp; ' +
    unlock +
    '</b><small>' +
    (localSpeaker?v.rep+(v.rep===1?' letter sent':' letters sent'):line) +
    '</small></div>' +
    hint +
    trackButton('story:' + id + ':' + stage) +
    actionButton('story', id, 'Deliver', readyStory(id), stage) +
    '</div></div>' +
    location
  );
}
const drinkItems = new Set(['wine', 'reserve', 'juice', 'nectar']);
let viewingChest = false,
  bagFilter = '';
function filterInventory() {
  for (const el of byId('marketContent').querySelectorAll('[data-goods]')) {
    el.hidden = !el.dataset.goods.includes(bagFilter.trim().toLowerCase());
  }
}
function inventoryPage(v) {
  const goods = Object.entries(economy.items).filter(([k]) => (viewingChest ? v.chest[k] : owned(k) > 0));
  goods.sort((a, b) => a[1].name.localeCompare(b[1].name));
  const rows = goods
    .map(([k, item]) => {
      const use = Object.entries(economy.recipes)
        .filter(([, r]) => r.cost[k])
        .map(([id]) => economy.items[id].name);
      const count = viewingChest ? v.chest[k] : owned(k);
      const actions = viewingChest
        ? actionButton('withdraw', k, 'Take stack', economy.canCarry(v, k))
        : (item.food
            ? actionButton(
                'eat',
                k,
                (drinkItems.has(k) ? 'Drink +' : 'Eat +') + (item.food + (v.story.pip >= 2 ? 5 : 0)),
                v.energy < economy.maxEnergy(v),
              )
            : '') + actionButton('store', k, 'Store', true, 0, 'subtle');
      return (
        '<div class="marketRow" data-goods="' +
        [item.name, ...use].join(' ').toLowerCase() +
        '">' +
        itemIcon(k) +
        '<div class="rowCopy"><b>' +
        item.name +
        ' × ' +
        count +
        '</b><small>' +
        economy.price(state, k) +
        'G each' +
        (use.length ? ' · For ' + use.join(', ') : '') +
        '</small></div>' +
        actions +
        '</div>'
      );
    })
    .join('');
  return (
    marketHeading(
      viewingChest ? 'Home chest' : 'Backpack · ' + economy.size(v) + '/' + economy.slots(v) + ' stacks',
      viewingChest
        ? 'Stored goods are reserved. Move a stack back to use it.'
        : 'Recover energy with food, +1 every 12s, +30 by the fire or rest a day.',
    ) +
    '<div class="energyTrack"><i style="width:' +
    (v.energy / economy.maxEnergy(v)) * 100 +
    '%"></i></div>' +
    '<div class="marketRow"><input id="searchBag" aria-label="Find an item or recipe" placeholder="Find an item or recipe">' +
    actionButton(
      'storage',
      'toggle',
      viewingChest ? 'Backpack' : 'Chest (' + Object.keys(v.chest).length + ')',
      true,
      0,
      'subtle',
    ) +
    '</div>' +
    (rows || '<p>Empty for now. New stacks go to the chest when your bag fills up.</p>')
  );
}
function seedRow() {
  const { name, crop, row } = economy.season(state.day);
  const v = state.village, qty = v.seeds?.[crop] || 0;
  const available = v.seedDay !== state.day && qty < 2;
  return '<div class="marketRow">' + itemIcon(crop) +
    '<div class="rowCopy"><b>' + name + ' · Day ' + ((state.day - 1) % 7 + 1) + '/7</b>' +
    '<small>Double ' + CROPS[crop].name + ' on green row ' + (row + 1) + ' from the back. ' +
    'Pouch ' + qty + '/2 · Free refill each dawn.</small></div>' +
    (available ? actionButton('pouch', crop, 'Fill pouch', true, state.day)
      : actionButton('plant', crop, qty ? 'Plant' : 'Plant ' + CROPS[crop].cost + 'G')) + '</div>';
}
function cellarRow(v) {
  const due = v.cellarDue, ready = due && due <= state.day;
  const festivalDay = state.day + (ready ? (3 - state.day % 3) % 3 : 3 - state.day % 3);
  const choices = ready && state.day % 3 === 0 ? 'Festival today · 300G and a medal.'
    : !ready && festivalDay === state.day+1 ? 'Festival tomorrow · 300G and a medal. Hold longer for the cook at 235G.'
    : 'Visiting cook · 235G ' + (ready ? 'today' : 'from day '+(due || state.day+1)) +
      '. Festival · 300G + medal on day ' + festivalDay + '.';
  return '<div class="marketRow">' + itemIcon('wine') + '<div class="rowCopy"><b>' +
    (economy.cellarLabel(state) || 'Oak cask · Age one bottle') + '</b><small>' +
    (due ? '' : 'Sell now for ' + economy.price(state,'wine') + 'G or save for Pip (165G). ') +
    choices + '</small></div>' +
    (due ? actionButton('commission','wine',ready ? 'Serve '+economy.commission(state.day)+'G' : 'Aging',ready,due)
      : actionButton('age','wine','Age 1',owned('wine')>0,state.day)) + '</div>';
}

const savedStars = preference('stars', []);
const stars = new Set(Array.isArray(savedStars) ? savedStars.filter(k=>Object.hasOwn(economy.items,k)) : []);
let query = '', catalogGroup = 'All';
function catalogControls(groups) {
  return '<div class="marketRow catalog"><input type="search" id="findGoods" aria-label="Search catalog" placeholder="Find ' +
    (marketTab === 'make' ? 'recipe or ingredient' : 'goods') + '">' +
    ['All','★',...groups].map(group => '<button data-filter="'+group+'" aria-label="'+(group==='★'?'Favorites':group)+
      '" aria-pressed="'+(group===catalogGroup)+'">'+group+'</button>').join('') +
    '</div><p hidden id="emptyCatalog">No matches. Try All or clear your search.</p>';
}
function catalogItem(k, group, cost = {}) {
  const names = [k,...Object.keys(cost)].map(id => economy.items[id].name).join(' ').toLowerCase();
  return '<div class="marketRow" data-item="'+k+'" data-group="'+group+'" data-names="'+names+'">' +
    '<button class="star" data-star="'+k+'" aria-label="Favorite '+economy.items[k].name+'" aria-pressed="'+stars.has(k)+'">' +
    (stars.has(k)?'★':'☆')+'</button>'+itemIcon(k);
}
function filterCatalog() {
  let matches = 0;
  for (const row of byId('marketContent').querySelectorAll('[data-item]')) {
    const {item, group, names} = row.dataset;
    const included = catalogGroup === 'All' || (catalogGroup === '★' ? stars.has(item) : catalogGroup === group);
    row.hidden = !included || !names.includes(query.trim().toLowerCase());
    if (!row.hidden) matches++;
  }
  byId('emptyCatalog').hidden = !!matches;
}
function tradePage() {
  const feature = economy.focus(state);
  const rows = Object.keys(economy.items)
    .filter((k) => !economy.recipes[k] || owned(k))
    .sort((a, b) => Number(b === feature) - Number(a === feature))
    .map((k) => {
      const item = economy.items[k],
        buy = economy.buyPrice(state, k),
        sell = economy.price(state, k),
        left = economy.stockLeft(state, k);
      return (
        catalogItem(k, CROPS[k] ? 'Crops' : 'Goods') +
        '<div class="rowCopy"><b>' +
        item.name +
        ' × ' +
        owned(k) +
        '</b><small>' +
        (economy.recipes[k] ? 'Crafted' : left + ' in stock') +
        (k === feature ? ' · +20%' : '') +
        '</small></div>' +
        (economy.recipes[k]
          ? ''
          : actionButton(
              'buy',
              k,
              'Buy ' + buy + 'G',
              left > 0 && state.gold >= buy && economy.canCarry(state.village, k),
              0,
              'subtle',
            )) +
        actionButton('sell', k, 'Sell ' + sell + 'G', owned(k) > 0) +
        '</div>'
      );
    });
  return (
    marketHeading(
      'Mira’s stall',
      'Today I pay extra for ' + economy.items[feature].name + '. One item per trade. Stock returns at dawn.',
    ) + (localSpeaker?'':seedRow() + freightBook()) + catalogControls(['Crops','Goods']) + rows.join('')
  );
}
function makePage(v) {
  const skill=localSpeaker==='pip'?'cook':localSpeaker==='flint'?'smith':null;
  const slots = economy.capacity(v),
    now = Date.now();
  const jobs = v.jobs.filter(j=>!skill||economy.recipes[j.key].skill===skill)
    .map(
      (j) =>
        '<div class="marketRow activeJob">' +
        itemIcon(j.key) +
        '<div class="rowCopy"><b>' +
        economy.items[j.key].name +
        '</b></div>' +
        actionButton(
          'take',
          j.key,
          j.end <= now ? 'Collect' : Math.ceil((j.end - now) / 1000) + 's',
          j.end <= now,
          j.id,
        ) +
        '</div>',
    )
    .join('');
  return (
    marketHeading(
      (localSpeaker?economy.people[localSpeaker].name+'’s workshop':'Village workshop')+' · ' + v.jobs.length + '/' + slots,
      'Collect batches here, even after reloading. Pin a recipe to track supplies.',
    ) +
    jobs + (localSpeaker?'':cellarRow(v) + winePlanner()) + catalogControls(skill?[]:['Cook','Craft']) +
    Object.entries(economy.recipes).filter(([,r])=>!skill||r.skill===skill)
      .map(([k, r]) => {
        const can = economy.unlocked(v, r);
        const detail = can
          ? economy.professions[r.skill] +
            ' · ' +
            economy.productionCost(v, r) +
            ' energy · ' +
            r.seconds * (v.upgrades.hearth ? 0.5 : 1) +
            's · +15 XP'
          : r.vintage
            ? 'Deliver wine in Copperwick'
          : r.friend
            ? 'Help ' + economy.people[r.friend].name + ' once'
            : economy.professions[r.skill] + ' level ' + r.level;
        return (
          catalogItem(k, r.skill === 'cook' ? 'Cook' : 'Craft', r.cost) +
          '<div class="rowCopy"><b>' +
          economy.items[k].name +
          '</b><small>' +
          detail +
          '</small><div class="needs">' +
          ingredients(r.cost) +
          (!localSpeaker && k === 'wine' ? actionButton('tab', 'travel', 'Find ingredients', true, 0, 'subtle') : '') +
          '</div></div>' +
          actionButton('pin', k, pinnedRecipe === k ? 'Unpin' : 'Pin', true, 0, 'subtle') +
          actionButton(
            'start',
            k,
            can ? (['wine', 'reserve'].includes(k) ? 'Ferment' : 'Make') : 'Locked',
            can &&
              v.energy >= economy.productionCost(v, r) &&
              v.jobs.length < slots &&
              economy.has(state, r.cost),
          ) +
          '</div>'
        );
      })
      .join('')
  );
}
function ordersPage(v) {
  const festival = state.day % 3 === 0;
  return (
    marketHeading(
      festival ? 'Lantern festival' : 'Today’s orders',
      'New requests at dawn · ' +
        v.orders +
        ' delivered · ' +
        v.medals +
        ' festival medals. ' +
        (festival ? 'Earn a medal today!' : 'Festival on day ' + (state.day + 3 - (state.day % 3)) + '.'),
    ) +
    economy
      .orders(state)
      .map(([title, cost, gold, skill], i) => {
        const done = v.delivered.includes(i);
        return (
          '<div class="marketRow"><div class="rowCopy"><b>' +
          title +
          '</b><small>+' +
          gold +
          'G · +10 ' +
          economy.professions[skill] +
          ' XP</small>' +
          (done ? '' : '<div class="needs">' + ingredients(cost) + '</div>') +
          '</div>' +
          (done ? '' : trackButton('order:' + state.day + ':' + i)) +
          actionButton(
            'order',
            i,
            done ? 'Delivered' : 'Deliver',
            !done && economy.has(state, cost),
            state.day,
          ) +
          '</div>'
        );
      })
      .join('')
  );
}
// Carry the pinned clock into a visit. Starter crops already ripe when the
// farmer leaves must not mask the harvest they are waiting for.
let outingClock = null;
function takeClock(container, leave) {
  if (!watchField || outingClock) return;
  const button = document.createElement('button');
  button.className = 'outingClock';
  button.onclick = () => {
    leave();
    document.querySelector('[data-cam="farm"]').click();
  };
  outingClock = { button, growing: new Set(plots.filter(p=>p.status==='planted')), fresh: [] };
  container.after(button);
  fieldClock(Date.now());
}
function putClockBack() {
  outingClock?.button.remove();
  outingClock = null;
}
// Earliest harvest assumes the player leaves the field alone. Watering
// or sleeping changes the projection, so use the actual next stage deadline.
function fieldClock(now) {
  let ready = 0, earliest = Infinity;
  const crops = new Map();
  for (const p of plots) {
    if (!p.cropType) continue;
    const crop = crops.get(p.cropType) || { count: 0, ripe: 0, next: Infinity };
    crop.count++;
    if (p.status === 'ripe') { ready++; crop.ripe++; }
    else {
      const due = economy.ripensAt(p);
      crop.next = Math.min(crop.next, due);
      earliest = Math.min(earliest, due);
    }
    crops.set(p.cropType,crop);
  }
  const seconds = time => Math.max(0,Math.ceil((time-now)/1000))+'s';
  const title = ready+' ripe' + (isFinite(earliest) ? ' · Next harvest in '+seconds(earliest) : '');
  const pin = byId('fieldHud');
  pin.hidden = !watchField;
  if (watchField) pin.textContent = title;
  if (outingClock) {
    const {button,growing,fresh} = outingClock;
    for (const plot of growing) {
      if (plot.status!=='ripe') continue;
      growing.delete(plot);
      fresh.push(plot.cropType);
    }
    const next = [...crops].find(([,c])=>c.next===earliest);
    const caption = fresh.length
      ? CROPS[fresh.at(-1)].name+' ripe'+(fresh.length>1?' +'+(fresh.length-1):'')
      : isFinite(earliest) ? CROPS[next[0]].name+' in '+seconds(earliest) : ready+' ripe';
    button.classList.toggle('ready', fresh.length>0);
    button.textContent = caption+' · Back to field';
    button.title = title;
  }
  const list = byId('fieldTimers');
  if (!list) return;
  const v = state.village;
  const energy = v.restAt && v.energy < economy.maxEnergy(v) ? ' · +1 energy in '+seconds(v.restAt+12000) : '';
  list.innerHTML = '<small>'+title+energy+'</small><div class="needs">' +
    [...crops].map(([k,c])=>'<span class="ingredient '+(c.ripe?'enough':'')+'">'+itemIcon(k)+
    CROPS[k].name+' '+c.ripe+'/'+c.count+(isFinite(c.next)?' · '+seconds(c.next):'')+'</span>').join('')+'</div>';
}
let watchField = preference('watchField', false) === true;
function farmPage(v) {
  return (
    marketHeading('Homestead', 'Earn letters through Stories. Your improvements stay with this farm.') +
    '<div class="marketRow"><div class="rowCopy"><b>Hillside cottage</b><small>Cook in the kitchen or ferment wine in the cellar.</small></div>' +
    actionButton('cottage', 'home', 'Enter cottage') + '</div>' +
    '<div class="marketRow"><div class="rowCopy"><b>Harvest clock</b><div id="fieldTimers"></div></div>' +
    actionButton('clock','field',watchField ? 'Unpin' : 'Pin',true,0,'subtle') + '</div>' +
    seedRow() +
    Object.entries(economy.upgrades)
      .map(
        ([key, [name, desc, cost, gold, rep]]) =>
          '<div class="marketRow"><div class="rowCopy"><b>' +
          name +
          '</b><small>' +
          desc +
          '</small>' +
          (v.upgrades[key]
            ? ''
            : '<div class="needs">' +
              ingredients(cost) +
              '<span class="ingredient ' +
              (v.rep >= rep ? 'enough' : '') +
              '">' +
              rep +
              ' letter' +
              (rep === 1 ? '' : 's') +
              '</span></div>') +
          '</div>' +
          actionButton(
            'build',
            key,
            v.upgrades[key] ? 'Built' : 'Build ' + gold + 'G',
            !v.upgrades[key] && economy.has(state, cost) && v.rep >= rep && state.gold >= gold,
          ) +
          '</div>',
      )
      .join('') +
    marketHeading(
      'Professions',
      'Gain levels every 30 XP. Level 3 field skills reduce energy costs. Cooking unlocks jam and cordial.',
    ) +
    Object.entries(economy.professions)
      .map(
        ([k, name]) =>
          '<div class="skillLine"><b>' +
          name +
          ' · Lv ' +
          economy.level(v, k) +
          '</b><div class="energyTrack"><i style="width:' +
          (economy.level(v, k) === 10 ? 100 : ((v.skills[k] % 30) * 100) / 30) +
          '%"></i></div>' +
          v.skills[k] +
          ' XP</div>',
      )
      .join('')
  );
}
function marketMeta() {
  const v = state.village;
  byId('marketMeta').textContent =
    state.gold + 'G  ·  ' + v.energy + '/' + economy.maxEnergy(v) + ' energy  ·  ' + v.rep + (v.rep === 1 ? ' letter' : ' letters');
}
function renderMarket(note = '', keepScroll = false) {
  const content = byId('marketContent'),
    scroll = content.scrollTop;
  // Native details updates .open immediately, but toggle is an asynchronous task.
  // Preserve the live intent before replacing the book (e.g. an energy tick).
  const book = byId('freightBook'), plan = byId('winePlan');
  if (book) freightOpen = book.open;
  if (plan) wineOpen = plan.open;
  const searching = byId('findGoods')?.matches(':focus');
  const cursor = searching ? byId('findGoods').selectionStart : 0;
  if (!keepScroll) { query = ''; catalogGroup = 'All'; }
  marketMeta();
  for (const b of byId('marketTabs').children) b.setAttribute('aria-selected', b.dataset.page === marketTab);
  content.innerHTML = {
    stories: storyPage,
    bag: inventoryPage,
    trade: tradePage,
    make: makePage,
    orders: ordersPage,
    farm: farmPage,
    travel: journey.page,
  }[marketTab](state.village);
  if(localSpeaker && marketTab!=='stories')content.insertAdjacentHTML('afterbegin',actionButton('tab','stories','← Talk to '+economy.people[localSpeaker].name,true,0,'subtle'));
  bindLedger();
  const find = byId('findGoods');
  if (find) {
    find.value = query;
    find.oninput = () => { query = find.value; filterCatalog(); };
    filterCatalog();
    if (searching) { find.focus({preventScroll:true}); find.setSelectionRange(cursor,cursor); }
  }
  if (marketTab === 'stories' && !localSpeaker) drawMailRoute();
  if (marketTab === 'farm') fieldClock(Date.now());
  if (marketTab === 'bag') {
    const input = byId('searchBag');
    input.value = bagFilter;
    input.oninput = () => {
      bagFilter = input.value;
      filterInventory();
    };
    filterInventory();
  }
  content.scrollTop = keepScroll ? scroll : 0;
  byId('marketNote').textContent =
    note || (localSpeaker && marketTab==='stories' ? 'Esc to say goodbye.' : '') ||
    {
      stories: 'Deliver supplies to earn letters. Unlock village improvements at 1, 3 and 6 letters.',
      bag: 'Trade to sell. Extra stacks go to your chest automatically.',
      trade: 'Buy ingredients here. To plant, choose seeds on the farm.',
      make: 'Timers keep running while you explore.',
      orders: 'Items leave your bag only when you choose Deliver.',
      travel: 'Pick a stop. Your bag travels with you. New harvests at dawn.',
      farm: 'Use J for the building catalog and guild quests.',
    }[marketTab];
}
function endNpcDialogue(fromPointer){
  if(!localSpeaker)return;
  npcDialogue.restore(fromPointer);
  localSpeaker=null;
  const modal=byId('villageModal');
  delete modal.dataset.speaker;
  modal.setAttribute('aria-label','Lantern Market');
  byId('marketHeader').querySelector('h2').textContent='Lantern Market';
  byId('marketHeader').querySelector('img').src=ASSETS.lantern;
  byId('closeMarket').setAttribute('aria-label','Close market');
}
function talkToNpc(id){
  if(hasDialog() || !Object.hasOwn(economy.people,id))return;
  npcDialogue.begin(id,()=>openLocalNpcOptions(id));
}
function openLocalNpcOptions(id){
  const person=economy.people[id],modal=byId('villageModal');
  lastStoryDelivery=null;
  localSpeaker=marketPerson=id;marketTab='stories';
  modal.dataset.speaker=id;
  modal.setAttribute('aria-label','Talk with '+person.name);
  byId('marketHeader').querySelector('h2').textContent=person.name+' · '+person.role;
  byId('marketHeader').querySelector('img').src=villagerPortrait(id);
  byId('closeMarket').setAttribute('aria-label','Say goodbye to '+person.name);
  openModal('villageModal'); renderMarket(); byId('closeMarket').focus({preventScroll:true});
}
function openVillage(tab = 'stories', person = marketPerson) {
  if (hasDialog()) return;
  lastStoryDelivery=null;
  viewingChest = false;
  bagFilter = '';
  marketPerson = person;
  marketTab = tab;
  openModal('villageModal');
  renderMarket();
  byId('closeMarket').focus({ preventScroll: true });
}
function tickMarket(t) {
  if (marketSecond === Math.floor(t)) return;
  marketSecond = Math.floor(t);
  const v = state.village,
    now = Date.now();
  const changed = economy.recover(v, now);
  let grown = brambleGarden.advance(now);
  for (const p of plots) {
    if (economy.grow(p, now)) {
      refreshPlotVisual(p, true);
      grown = true;
    }
  }
  if (grown) updateHud();
  if (hoveredPlot && !hasDialog()) targetHint({plot:hoveredPlot});
  updateTimers(now);
  const jobs = v.jobs
    .filter((j) => j.end <= now)
    .map((j) => j.id)
    .join('-');
  const justReady = jobs !== readyJobs;
  readyJobs = jobs;
  if (changed || justReady) marketHud();
  if (!byId('villageModal').classList.contains('hidden')) {
    if (changed) marketMeta();
    if ((changed && !localSpeaker && !byId('searchBag')?.matches(':focus')) || (justReady && marketTab === 'make'))
      renderMarket(byId('marketNote').textContent, true);
    for (const job of v.jobs) {
      const btn = byId('marketBook').querySelector('[data-action="take"][data-ref="' + job.id + '"]');
      if (btn && job.end > now) btn.textContent = Math.ceil((job.end - now) / 1000) + 's';
    }
  } else if (justReady && jobs) showToast('Workshop ready · Village → Make', 'workbench');
}
let pinnedRecipe = preference('recipe', '');
function displayPin() {
  const pin = byId('recipePin');
  pin.hidden = !Object.hasOwn(economy.recipes, pinnedRecipe);
  if (!pin.hidden) {
    const cost = economy.recipes[pinnedRecipe].cost;
    pin.innerHTML = '<b>' + economy.items[pinnedRecipe].name + '</b>' + ingredients(cost);
  }
}
function initMarket() {
  npcDialogue.init();
  byId('fieldHud').onclick = () => openVillage('farm');
  byId('landNow').onclick = landMailFlight;
  byId('batchHud').onclick = byId('recipePin').onclick = () => openVillage('make');
  byId('marketTabs').innerHTML = Object.entries(villageTabs)
    .map(([id, label]) => '<button data-page="' + id + '">' + label + '</button>')
    .join('');
  byId('villageButton').onclick = () => openVillage(readyJobs ? 'make' : 'stories');
  byId('harvestHudBox').onclick = () => openVillage('bag');
  byId('closeMarket').onclick = e => closeModal('villageModal',e.detail>0);
  byId('villageModal').addEventListener('keydown',e=>{
    if(e.repeat && (e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();return;}
    if(!localSpeaker||e.key!=='Tab')return;
    const buttons=[...byId('marketBook').querySelectorAll('button:enabled,input:enabled')].filter(canFocusMenuItem);
    if(buttons.length && (e.shiftKey?document.activeElement===buttons[0]:document.activeElement===buttons.at(-1))){
      e.preventDefault();(e.shiftKey?buttons.at(-1):buttons[0]).focus();
    }
  });
  byId('villageModal').onclick = (e) => {
    if (!npcDialogue.allowsAction()) return;
    if (e.target === byId('villageModal')) closeModal('villageModal',e.detail>0);
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const { page, person, action, key, ref } = b.dataset;
    if (localSpeaker && (page || person)) return;
    if (page || action === 'tab') {
      if(localSpeaker){
        if(!['stories',localSpeaker==='mira'?'trade':'make'].includes(key))return;
        npcSpeech.stop();
      }
      if (marketTab === 'travel' && key === 'trade') freightOpen = true;
      marketTab = page || key;
      renderMarket();
      if(localSpeaker)byId('closeMarket').focus({preventScroll:true});
      return;
    }
    if (person) {
      marketPerson = person;
      renderMarket();
      return;
    }
    if (b.dataset.filter || b.dataset.star) {
      const item = b.dataset.star;
      if (item) {
        if (stars.has(item)) stars.delete(item);
        else stars.add(item);
        savePreference('stars', [...stars]);
      } else catalogGroup = b.dataset.filter;
      renderMarket('', true);
      return;
    }
    if (!action) return;
    if (action === 'clock') {
      watchField = !watchField;
      savePreference('watchField', watchField);
      renderMarket(watchField ? 'Harvest clock pinned.' : 'Clock removed.',true);
      return;
    }
    if (action === 'cottage') {
      cottageRoom.enter();
      return;
    }
    if (action === 'travel') {
      journey.start(key);
      return;
    }
    if (action === 'fly') {
      startMailFlight(key);
      return;
    }
    if (action === 'visit' || action === 'plant') {
      closeModal('villageModal');
      document
        .querySelector('[data-cam="' + (action === 'visit' ? economy.people[key].camera : 'farm') + '"]')
        .click();
      if (action === 'plant') {
        document.querySelector('[data-tool="seed_' + key + '"]').click();
        showToast('Plant in an empty plot, water once and explore. Pin the harvest clock under Farm.', key);
      }
      return;
    }
    if (action === 'storage') {
      viewingChest = !viewingChest;
      bagFilter = '';
      renderMarket();
      return;
    }
    if (action === 'pin') {
      pinnedRecipe = pinnedRecipe === key ? '' : key;
      savePreference('recipe', pinnedRecipe);
      displayPin();
      renderMarket(pinnedRecipe ? 'Recipe pinned on your HUD.' : 'Pin removed.', true);
      return;
    }
    // Deliver replaces this button with the next letter's. A second click in
    // the same native multi-click must not spend the next letter's supplies.
    // Single clicks and keyboard/assistive activation (detail 0) are unaffected.
    if (action === 'story' && e.detail > 1 &&
        lastStoryDelivery?.key === key && lastStoryDelivery.nextRef === Number(ref)) return;
    const msg = economy.command(state, action, action === 'order' ? Number(key) : key, Number(ref));
    if (!msg) {
      renderMarket('That action is unavailable. Check supplies and energy.', true);
      return;
    }
    if (action === 'story') lastStoryDelivery = {key,nextRef:state.village.story[key]};
    const launch = action === 'story' && state.village.rep === 6;
    if (action === 'story' || action === 'order') addCozyXp(15);
    else updateHud();
    const cue =
      action === 'start'
        ? economy.recipes[key].skill === 'cook'
          ? 'kitchen'
          : 'craft'
        : action === 'eat'
          ? (drinkItems.has(key) ? 'drink' : 'eat')
          : ['sell', 'buy','ship'].includes(action)
            ? 'trade'
            : action === 'story'
              ? 'quest_claim'
              : 'chest';
    playSfx(cue);
    const firstLetter = action === 'story' && state.village.rep === 1;
    renderMarket(msg + (firstLetter ? ' · New ferry trails in Travel!' : ''), true);
    if (action === 'start') byId('marketContent').scrollTop = 0;
    if (action === 'order' && key === '3') {
      closeModal('villageModal');
      document.querySelector('[data-cam="iso"]').click();
      applyTimeOfDay(3, true);
      showToast('Festival medal awarded · The night sky is yours!', 'crestEmblem');
      for (let i = 0; i < 10; i++) {
        setTimeout(
          () => {
            spawnPooledBurst(
              Math.sin(i * 17) * 7,
              4.6 + 1.8 * Math.cos(i * 5),
              -3,
              [0x67e8f9, 0xff879b, 0xffde64][i % 3],
              24,
            );
            if (i % 3 === 0) playSfx('quest_claim');
          },
          1100 + 290 * i,
        );
      }
    }
    const announceFlight = () => {
      if (!launch) return;
      closeModal('villageModal');
      document.querySelector('[data-cam="iso"]').click();
      applyTimeOfDay(2, true);
      showToast('Skywhale flights unlocked! Fly from Village → Stories. 3 letters left.', 'lantern');
      showToast(msg, 'questScroll');
    };
    if (action !== 'story' || !npcDialogue.thank(key,Number(ref),announceFlight)) announceFlight();
  };
  marketHud();
}

// A tiny hand-pixelled sunset panorama printed on the letters page.
function drawMailRoute() {
  const g = byId('skyIllustration').querySelector('canvas').getContext('2d');
  const rect = (x, y, w, h, c) => {
    g.fillStyle = '#' + c;
    g.fillRect(x, y, w, h);
  };
  ['42558b', '6760a0', '9f7199', 'd17c8b', 'ee9286', 'ffaf80', 'ffcb8f', 'fed391', 'ffd594'].forEach((c, i) =>
    rect(0, i * 4, 216, 4, c),
  );
  for (let i = 0; i < 28; i++) rect((i * 59 + 3) % 216, (i * 13) % 11, 1, 1, 'ffddaa');
  for (let i = -8; i <= 8; i++) {
    const half = Math.round(Math.sqrt(68 - i * i));
    rect(179 - half, 17 + i, 2 * half, 1, 'ffe5a2');
  }
  for (const [x, y, w] of [
    [114, 7, 16],
    [162, 19, 22],
    [189, 12, 15],
    [138, 15, 11],
    [195, 8, 6],
  ]) {
    rect(x, y, w, 1, 'ffcca8');
    rect(x + 4, y - 1, Math.floor(w / 2), 1, 'ffc699');
  }
  for (const [base, c] of [
    [24, 'a56980'],
    [29, '6f597b'],
    [33, '304861'],
  ]) {
    for (let x = 0; x < 216; x++) {
      const y = base + Math.floor(2 * Math.sin(x / 7 + base) + 3 * Math.sin(x / 17) + Math.sin(x * 0.58));
      rect(x, y, 1, 36 - y, c);
    }
  }
  for (const [x, y] of [
    [194, 23],
    [205, 25],
    [137, 26],
  ]) {
    rect(x, y, 8, 8, '263852');
    rect(x + 1, y + 3, 2, 2, 'ffd78a');
    rect(x + 5, y + 3, 1, 2, 'ffbc79');
    for (let i = 0; i < 5; i++) rect(x + i - 1, y - i, 10 - 2 * i, 1, '512f52');
    rect(x + 6, y - 4, 1, 3, '263852');
  }
  rect(187, 16, 1, 18, '32334a');
  rect(185, 15, 5, 1, '542849');
  rect(186, 12, 3, 3, 'ffec88');
  rect(185, 11, 5, 1, '592e4c');
  for (const x of [152, 156, 164]) {
    rect(x, 8 + (x % 3), 1, 1, '4b3c69');
    rect(x + 1, 9 + (x % 3), 2, 1, '4b3c69');
    rect(x + 3, 8 + (x % 3), 1, 1, '4b3c69');
  }
}
