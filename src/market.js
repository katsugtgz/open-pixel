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
function marketHud() {
  const v = state.village;
  displayPin();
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
  if (v.upgrades.beds) for (const p of plots) if (p.row === 4) p.mat.color.setHex(0xffd67d);
}
function work(cost, skill, amount = 0) {
  const v = state.village;
  if (skill && economy.level(v, skill) >= 3) cost = Math.max(1, cost - 1);
  if (!economy.spend(v, cost, Date.now())) {
    showToast('Low energy · Eat from your bag, visit the fire or rest until tomorrow.', 'heart');
    return false;
  }
  if (amount) {
    const prev = economy.level(v, skill);
    v.skills[skill] += amount;
    if (economy.level(v, skill) > prev)
      showToast(economy.professions[skill] + ' level ' + economy.level(v, skill) + '!', 'crestEmblem');
  }
  return true;
}
function storeCrop(plot) {
  const v = state.village,
    key = plot.cropType;
  const n = v.upgrades.beds && plot.row === 4 ? 2 : 1;
  const location = economy.change(state, key, n);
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
      ? 'All nine stories complete · The sky lanes are open'
      : v.rep >= 6
        ? 'The Skywhale is home! · ' + v.rep + '/9 stories'
        : v.rep + '/6 letters · Bring the Skywhale home';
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
  const benefit = ['The baskets bloom.', 'The stalls light up.', 'The Skywhale returns.'];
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
  const location =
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
      intro +
      cast +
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
    intro +
    cast +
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
    line +
    '</small></div>' +
    hint +
    trackButton('story:' + id + ':' + stage) +
    actionButton('story', id, 'Deliver', readyStory(id), stage) +
    '</div></div>' +
    location
  );
}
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
                (['wine', 'reserve', 'juice', 'nectar'].includes(k) ? 'Drink +' : 'Eat +') + (item.food + (v.story.pip >= 2 ? 5 : 0)),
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
        '<div class="marketRow">' +
        itemIcon(k) +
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
    ) + rows.join('')
  );
}
function makePage(v) {
  const slots = economy.capacity(v),
    now = Date.now();
  const jobs = v.jobs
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
      'Village workshop · ' + v.jobs.length + '/' + slots,
      'Collect batches here, even after reloading. Pin a recipe to track supplies.',
    ) +
    jobs +
    Object.entries(economy.recipes)
      .map(([k, r]) => {
        const can = economy.unlocked(v, r);
        const detail = can
          ? economy.professions[r.skill] +
            ' · ' +
            economy.productionCost(v, r) +
            ' energy · ' +
            r.seconds * (v.upgrades.hearth ? 0.5 : 1) +
            's'
          : r.vintage
            ? 'Deliver wine in Copperwick'
          : r.friend
            ? 'Help ' + economy.people[r.friend].name + ' once'
            : economy.professions[r.skill] + ' level ' + r.level;
        return (
          '<div class="marketRow">' +
          itemIcon(k) +
          '<div class="rowCopy"><b>' +
          economy.items[k].name +
          '</b><small>' +
          detail +
          '</small><div class="needs">' +
          ingredients(r.cost) +
          (k === 'wine' ? actionButton('tab', 'travel', 'Find ingredients', true, 0, 'subtle') : '') +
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
function farmPage(v) {
  return (
    marketHeading('Homestead', 'Earn letters through Stories. Your improvements stay with this farm.') +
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
  if (marketTab === 'stories') drawMailRoute();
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
    note ||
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
function openVillage(tab = 'stories', person = marketPerson) {
  if (hasDialog()) return;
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
  let grown = false;
  for (const p of plots) {
    if (economy.grow(p, now)) {
      refreshPlotVisual(p, true);
      grown = true;
    }
  }
  if (grown) updateHud();
  const jobs = v.jobs
    .filter((j) => j.end <= now)
    .map((j) => j.id)
    .join('-');
  const justReady = jobs !== readyJobs;
  readyJobs = jobs;
  if (changed || justReady) marketHud();
  if (!byId('villageModal').classList.contains('hidden')) {
    if (changed) marketMeta();
    if ((changed && !byId('searchBag')?.matches(':focus')) || (justReady && marketTab === 'make'))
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
  byId('landNow').onclick = landMailFlight;
  byId('recipePin').onclick = () => openVillage('make');
  byId('marketTabs').innerHTML = Object.entries(villageTabs)
    .map(([id, label]) => '<button data-page="' + id + '">' + label + '</button>')
    .join('');
  byId('villageButton').onclick = () => openVillage(readyJobs ? 'make' : 'stories');
  byId('harvestHudBox').onclick = () => openVillage('bag');
  byId('closeMarket').onclick = () => closeModal('villageModal');
  byId('villageModal').onclick = (e) => {
    if (e.target === byId('villageModal')) closeModal('villageModal');
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    const { page, person, action, key, ref } = b.dataset;
    if (page || action === 'tab') {
      marketTab = page || key;
      renderMarket();
      return;
    }
    if (person) {
      marketPerson = person;
      renderMarket();
      return;
    }
    if (!action) return;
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
        showToast('Click an empty plot, then water twice and harvest.', key);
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
    const msg = economy.command(state, action, action === 'order' ? Number(key) : key, Number(ref));
    if (!msg) {
      renderMarket('That action is unavailable. Check supplies and energy.', true);
      return;
    }
    const launch = action === 'story' && state.village.rep === 6;
    if (action === 'story' || action === 'order') addCozyXp(15);
    else updateHud();
    const cue =
      action === 'start'
        ? economy.recipes[key].skill === 'cook'
          ? 'kitchen'
          : 'craft'
        : action === 'eat'
          ? 'pet'
          : ['sell', 'buy'].includes(action)
            ? 'trade'
            : action === 'story'
              ? 'quest_claim'
              : 'chest';
    playSfx(cue);
    renderMarket(msg, true);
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
    if (launch) {
      closeModal('villageModal');
      document.querySelector('[data-cam="iso"]').click();
      applyTimeOfDay(2, true);
      showToast('The Skywhale is home! Fly from Village → Stories.', 'lantern');
      showToast(msg, 'questScroll');
    }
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
