// Presentation and farm progress. All writes go through the same payload as export.
const byId = id => document.getElementById(id);
function hasDialog() { return !!document.querySelector('[id$="Modal"]:not(.hidden),#ferryBoard[open]'); }
function clearMovement() { for (const key in keysDown) keysDown[key] = false; }
function savePreference(key,value) {
  try { localStorage.setItem(localKey('haven.ui.'+key), JSON.stringify(value)); } catch {}
}
function preference(key,fallback) {
  try { return JSON.parse(localStorage.getItem(localKey('haven.ui.'+key))) ?? fallback; }
  catch { return fallback; }
}
function addSeedSlots(descriptions) {
  for (const key of ['carrot','popberry','blueberry','eggplant']) {
    const crop=CROPS[key];
    const button=document.querySelector('[data-tool="seed_wheat"]').cloneNode(true);
    button.dataset.tool='seed_'+key;
    button.querySelector('img').src=crop.icon;
    button.querySelector('img').alt='';
    button.firstElementChild.remove();
    button.firstElementChild.textContent=crop.cost+'G';
    button.lastElementChild.textContent=key==='popberry'?'Pop Berry':key[0].toUpperCase()+key.slice(1);
    descriptions[button.dataset.tool]=button.title=crop.name+' · '+crop.cost+'G seed · '+crop.reward+'G base price'+(crop.regrows?' · Regrows':'');
    byId('slots').appendChild(button);
  }
}

function initHaven() {
  initQuestTracking();
  window.addEventListener('blur',clearMovement);
  document.addEventListener('visibilitychange',clearMovement);
  byId('hideHud').onclick=()=>byId('btnEnterZen').click();
  byId('foldBelt').onclick=()=>{
    const folded=byId('farmingHotbar').classList.toggle('folded');
    byId('foldBelt').setAttribute('aria-expanded',!folded);
    savePreference('folded',folded);
  };
  if (preference('folded',false)) byId('foldBelt').click();
  if (preference('order',false)) byId('btnToggleQuestBody').click();
  for(const [key,id,name] of [['pad','togglePad','D-pad'],['no-hints','toggleHints','hints']]) {
    const update=enabled=>{
      document.body.classList.toggle(key,enabled);
      byId(id).textContent=((key==='pad'?enabled:!enabled)?'Hide ':'Show ')+name;
      savePreference(key,enabled);
    };
    update(preference(key,false));
    byId(id).onclick=()=>update(!document.body.classList.contains(key));
  }
  state.soundOn=preference('sound',true);
  byId('btnToggleAudio').setAttribute('aria-pressed',state.soundOn);
  byId('cancelPlacement').onclick=cancelCraft;
  const tools=document.querySelectorAll('[data-tool]');
  function updateSelection(){
    const active=document.querySelector('[data-tool="'+state.selectedTool+'"]');
    byId('foldBelt').dataset.label=active.lastElementChild.textContent;
    if(state.selectedTool==='auto') byId('activeToolHint').dataset.base=byId('activeToolHint').textContent=(cloudroot.inside()?'Cloudroot · Tap an oak, vein, hive, moon cap or fishing pier':state.village.rep===0?'Meet Mira · Click Village to start her story':'Auto · Click or drag over the field to farm');
  }
  tools.forEach(b=>b.addEventListener('click',updateSelection));
  window.addEventListener('keydown',updateSelection);
  document.querySelector('[data-hotbar-cat=tools]').click();
  document.querySelector('[data-tool=auto]').setAttribute('aria-pressed','true');
  byId('dailyOrder').onclick=()=>{
    if(state.orderDone) return;
    if(owned(orderCrop())) return openVillage('orders');
    if(byId('farmingHotbar').classList.contains('folded')) byId('foldBelt').click();
    document.querySelector('[data-tool="seed_'+orderCrop()+'"]').click();
  };
  updateSelection();
  document.body.dataset.ready='true';
}
function orderCrop(){return economy.focus(state);}
function renderOrder(){
  const crop=CROPS[orderCrop()],done=state.orderDone,ready=owned(crop.id)>0;
  byId('dailyOrder').disabled=!!done;
  byId('orderText').textContent=done?'Delivered':'1 '+crop.name+' · '+(crop.reward+45)+'G';
  byId('questText').textContent=done?'New order tomorrow.':ready?'Tap to deliver at the board.':'Tap to select seeds. Deliver in Village → Orders.';
  byId('questProgressBar').title=state.cozyXp+' / 100 XP';
}
// Track a specific letter or day's order, never its successor. Missing or
// completed quests disappear before the next autosave, including on reload.
function trackedObjective(key) {
  if (!key) return;
  const guild = QUEST_DEFINITIONS.find(q => q.id === key);
  if (guild && !state.claimedQuests[guild.id]) {
    const progress = guild.progressFn();
    const ready = progress >= guild.target;
    return {
      title: guild.title, ready,
      step: ready ? 'Claim +' + guild.rewardGold + 'G ›' : guild.step() + ' · ' + progress + '/' + guild.target,
      open: () => window.openQuestCraftModal('quests')
    };
  }
  const v = state.village;
  function delivery(title, cost, open, feat) {
    const missing = Object.entries(cost).find(([item, count]) => owned(item) < count);
    let step;
    if (feat && !v.feats[feat]) step = featLabel[feat];
    else if (missing) {
      const [item, count] = missing;
      step = economy.items[item].name + ' · ' + owned(item) + '/' + count;
    }
    return { title, step: step || 'Ready to deliver ›', ready: !step, open };
  }
  for (const [id, person] of Object.entries(economy.people)) {
    const stage = v.story[id], story = economy.stories[id][stage];
    if (story && key === 'story:' + id + ':' + stage)
      return delivery(person.name + ' · ' + story[0], story[2], () => openVillage('stories', id), story[5]);
  }
  const order = economy.orders(state).find((row, i) => key === 'order:' + state.day + ':' + i && !v.delivered.includes(i));
  if (order) return delivery(order[0], order[1], () => openVillage('orders'));
}
function trackButton(key) {
  const active = state.trackedQuest === key;
  return '<button type="button" data-track="' + key + '" aria-pressed="' + active + '">' +
    (active ? 'Untrack' : 'Track') + '</button>';
}
function renderTrackedQuest() {
  const goal = trackedObjective(state.trackedQuest);
  const tracker = byId('trackedQuest');
  tracker.hidden = !goal;
  if (!goal) {
    state.trackedQuest = null;
    byId('openTracked').onclick = null;
    return;
  }
  tracker.classList.toggle('ready', goal.ready);
  byId('trackedName').textContent = goal.title;
  if (byId('trackedStep').textContent !== goal.step) byId('trackedStep').textContent = goal.step;
  byId('openTracked').onclick = () => {
    goal.open();
    // A quest may also appear on a different, hidden page (e.g. Travel).
    document.querySelector('[id$="Modal"]:not(.hidden) [data-track][aria-pressed=true]')?.scrollIntoView({ block: 'center' });
  };
}
function initQuestTracking() {
  function choose(key) {
    state.trackedQuest = key === state.trackedQuest ? null : key;
    updateHud();
    for (const button of document.querySelectorAll('[data-track]')) {
      const active = button.dataset.track === state.trackedQuest;
      button.setAttribute('aria-pressed', active);
      button.textContent = active ? 'Untrack' : 'Track';
    }
  }
  for (const id of ['qcPane_quests', 'marketContent']) {
    byId(id).addEventListener('click', e => {
      const button = e.target.closest('[data-track]');
      if (button) choose(button.dataset.track);
    });
  }
  byId('clearTracked').onclick = () => choose(null);
}
function cancelCraft(){
  if(!state.pendingPlacement?.fromCraft) return;
  state.pendingPlacement=null;
  engineGhostRing.visible=false;
  byId('cancelPlacement').classList.add('hidden');
}
function farmSnapshot() {
  return {
    village:state.village,
    trackedQuest:state.trackedQuest,
    fedToday:animals.filter(a=>a.lastGift===state.day).map(a=>a.id),
    orderDone: !!state.orderDone,
    brambleBeds:brambleGarden.beds,
    field:plots.map(({status,cropType,stage,watered,hasSprinkler,growAt})=>({status,cropType,stage,watered,hasSprinkler,growAt})),
    trees:choppableTrees.filter(t=>!t.reserveId).map(t=>t.hp),
    rocks:oreNodes.filter(o=>!o.reserveId).map(o=>o.hp),
    reserve:cloudroot.save(),
    depleted:worldNodes.filter(n=>!n.ready).map(nodeKey),
    resourceCooldowns:resourceDeadlines()
  };
}
function nodeKey(n){return [n.type,n.x,n.z].join('/');}
function restoreFarm(saved) {
  brambleGarden.restore(saved.brambleBeds);
  state.trackedQuest = saved.trackedQuest ?? null;
  if(saved.village && saved.village.chest===undefined)saved.village.chest={};
  if(economy.valid(saved.village))state.village=saved.village;
  else if(saved.orderDone)state.village.delivered.push(0);
  state.orderDone=state.village.delivered.includes(0);
  for(const a of animals)if(saved.fedToday?.includes(a.id))a.lastGift=state.day;
  plots.forEach((plot,i)=>{
    const p=saved.field?.[i];
    if(!p || !['untilled','tilled','planted','ripe'].includes(p.status)) return;
    if(['planted','ripe'].includes(p.status) && !Object.hasOwn(CROPS,p.cropType)) return;
    Object.assign(plot,{status:p.status,cropType:p.cropType,stage:p.stage,growAt:p.growAt,watered:!!p.watered,hasSprinkler:!!p.hasSprinkler});
    refreshPlotVisual(plot,false);
  });
  const now = Date.now();
  function savedHp(value, max) {
    return Number.isInteger(value) && value >= 0 && value <= max ? value : max;
  }
  let treeIndex=0,oreIndex=0;
  for (const t of choppableTrees) {
    t.hp=savedHp(t.reserveId?saved.reserve?.hp?.[t.reserveId]:saved.trees?.[treeIndex++],t.maxHp);
    t.felled=t.hp===0;
    restoreResourceDeadline(t,saved.resourceCooldowns,now);
  }
  for (const o of oreNodes) {
    o.hp=savedHp(o.reserveId?saved.reserve?.hp?.[o.reserveId]:saved.rocks?.[oreIndex++],o.maxHp);
    o.mined=o.hp===0;
    restoreResourceDeadline(o,saved.resourceCooldowns,now);
  }
  cloudroot.restore(saved.reserve);
  worldNodes.forEach(n=>{
    if(!saved.depleted?.includes(nodeKey(n))) return;
    n.ready=false;
    if(isResource(n)) { restoreResourceDeadline(n,saved.resourceCooldowns,now); return; }
    if(n.badge) n.badge.visible=false;
    if(n.type==='relic') n.group.visible=false;
  });
}

function canTarget({node,ore,tree,plot,animal}) {
  const target=node||ore||tree||plot||animal;
  if(target&&cloudroot.inWorld(target.x)!==cloudroot.inside())return false;
  return (!ore || !!ore.group.parent) && (!tree || !!tree.root.parent) && (!node || node.group.visible);
}

// Reuse the tool hint for context so hovering never covers the field.
let hoveredPlot;
function targetHint(hit) {
  hoveredPlot=hit?.plot;
  setResourceHover(hit);
  if (state.pendingPlacement || document.body.classList.contains('no-hints')) return;
  const hint=byId('activeToolHint');
  let label='';
  if(hit?.node && !isResource(hit.node))
    label=hit.node.type==='fishing' ? fishingHint(hit.node.lagoon) : hit.node.label+(hit.node.ready?'':' · Back at dawn');
  if(hit?.animal) label='Pet '+hit.animal.label;
  if(hit?.plot){
    const p=hit.plot, c=CROPS[p.cropType];
    if(p.hasSprinkler) label=state.selectedTool==='hoe'?'Remove sprinkler · +30G':'Water nearby plots';
    else if(c) label=c.name+' · '+(p.status==='ripe'?'Harvest to bag · '+economy.price(state,p.cropType)+'G at market':(p.watered?'Watered':'Dry')+' · Harvest in '+Math.max(0,Math.ceil((economy.ripensAt(p)-Date.now())/1000))+'s'+(p.watered?' · Explore or pin the clock':' · Water once to help it grow'));
    else {
      const seed=state.selectedTool==='auto' ? autoSeed() : state.selectedTool.slice(5);
      if(state.selectedTool==='auto' && p.status==='untilled') label='Till soil';
      else if(CROPS[seed]) label='Plant '+CROPS[seed].name+' · '+(state.village.seeds?.[seed]?'1 packed seed':CROPS[seed].cost+'G');
    }
    const season=economy.season(state.day);
    if(!p.hasSprinkler && p.row===season.row && (!c || season.crop===p.cropType))
      label+=(label?' · ':'')+CROPS[season.crop].name+' ×2';
  }
  const text=label || (cloudroot.inside()&&state.selectedTool==='auto' ? 'Cloudroot · Tap an oak, vein, hive, moon cap or fishing pier' : hint.dataset.base);
  if(text && hint.textContent!==text) hint.textContent=text;
}
function autoSeed() {
  if(!state.orderDone && state.gold>=CROPS[orderCrop()].cost) return orderCrop();
  const packed=Object.keys(state.village.seeds || {}).find(k=>state.village.seeds[k]);
  if(packed) return packed;
  return state.gold>=25?'strawberry':state.gold>=15?'sunflower':state.gold>=10?'wheat':'carrot';
}

function openGround(x,z) {
  return !cloudroot.inWorld(x) && isWalkable(x,z) &&
    !plots.some(p=>Math.abs(p.x-x)<.83 && Math.abs(p.z-z)<.86) &&
    ![...worldNodes,...oreNodes,...choppableTrees].some(p=>Math.hypot(p.x-x,p.z-z)<.84);
}

// Accept older exports that have no field while rejecting incomplete new ones
// before they can replace the player's active save.
function validateExport(data) {
  const invalid=()=>{throw new Error('Invalid world export');};
  if(!Number.isSafeInteger(data.gold) || data.gold<0) invalid();
  for(const key of ['day','cozyLevel','cozyXp','wood','ore','harvested','treesChopped','oresMined',
    'itemsCrafted','animalsPetted','crestCustomized']){
    if(data[key]!==undefined && (!Number.isSafeInteger(data[key]) || data[key]<0)) invalid();
  }
  if(data.fedToday!==undefined && (!Array.isArray(data.fedToday)||data.fedToday.some(id=>!animals.some(a=>a.id===id))))invalid();
  if(data.day===0 || data.cozyLevel===0 || data.cozyXp>=100) invalid();
  if(!Array.isArray(data.customEntities) || !data.customEntities.every(e=>
    typeof e.id==='string' && Number.isFinite(e.x) && Number.isFinite(e.z) &&
    ENGINE_PREFABS.some(p=>p.id===e.prefabId && p.id!=='bulldoze'))) invalid();
  if(data.crest && Object.keys(crestConfig).some(k=>typeof data.crest[k]!==typeof crestConfig[k])) invalid();
  if(data.claimedQuests && (Array.isArray(data.claimedQuests) || typeof data.claimedQuests!=='object')) invalid();
  if(data.trackedQuest != null && typeof data.trackedQuest !== 'string') invalid();
  if((data.village!==undefined || data.version==='7.0.0') && !economy.valid(data.village)) invalid();
  if(data.brambleBeds!==undefined && !brambleGarden.valid(data.brambleBeds)) invalid();
  if(!data.field && !['6.0.0','7.0.0'].includes(data.version)) return;
  if(!Array.isArray(data.field) || data.field.length!==25) invalid();
  for(const p of data.field){
    if(!['untilled','tilled','planted','ripe'].includes(p.status) || !Number.isInteger(p.stage) || p.stage<0) invalid();
    const occupied=p.status==='planted'||p.status==='ripe';
    if(occupied?!Object.hasOwn(CROPS,p.cropType):p.cropType!==null) invalid();
    if(p.hasSprinkler && p.status!=='tilled') invalid();
    if(p.growAt!==undefined && (!Number.isSafeInteger(p.growAt)||p.growAt<0)) invalid();
  }
  for(const [list,max] of [[data.trees,3],[data.rocks,2]]) {
    if(!Array.isArray(list) || !list.every(n=>Number.isInteger(n)&&n>=0&&n<=max)) invalid();
  }
  if(!Array.isArray(data.depleted) || !data.depleted.every(key=>typeof key==='string')) invalid();
  if(data.reserve!==undefined && !cloudroot.valid(data.reserve))invalid();
  if(data.resourceCooldowns!==undefined){
    const clocks=data.resourceCooldowns;
    if(!clocks || typeof clocks !== 'object' || Array.isArray(clocks) ||
      Object.entries(clocks).some(([key,due])=>!key.includes('/') || !Number.isSafeInteger(due) || due<0)) invalid();
  }
}
