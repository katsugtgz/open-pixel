// The simulation uses local map coordinates. The same world transform is
// used for drawing, pointer targets, and keyboard/touch travel.
const journey = (() => {
  const stops = {
    bramble: { name:'Bramblebank', host:'Mira', crop:'popberry', verb:'Pick berries', other:'copper',
      resident:'Nell', house:'Nest studio', lookout:'Windmill Ridge',
      greeting:'Can you help me give the little wings a home?' },
    copper: { name:'Copperwick', host:'Pip', crop:'honey', verb:'Gather honey', other:'bramble',
      resident:'Sol', house:'Lantern forge', lookout:'Beacon Falls',
      greeting:'Our boatmen need a light. Should it flicker or shine?' }
  };
  const designs = {
    wood:['Birdhouses','Listen! The first swallows moved into your oak houses.'],
    popberry:['Butterfly garden','The berries worked. Monarchs visit every morning.'],
    ore:['Star beacons','The crystal you gave me lights the whole valley.'],
    honey:['Wax candles','The lights smell like honey. Even the bees follow them home.']
  };
  let key, scene, time, x, y, goal, lastStep, note, facing, speaking;
  let selectedBed=null, tending=null, bedMessage='';
  let favourite=preference('ferryStar',null), ticket=preference('ferryTicket',null);
  const validStop = id => typeof id==='string' && Object.hasOwn(stops,id);
  if(!validStop(favourite)) favourite=null;
  if(!validStop(ticket?.id) || !['yard','house','lookout'].includes(ticket?.scene))ticket=null;
  const held = new Set();
  const modal = document.createElement('div');
  modal.id = 'visitModal';
  modal.className = 'hidden';
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','visitName');
  modal.innerHTML = `
    <div class="roomView" id="visitScene" aria-label="Walk or drag to turn the camera"></div>
    <section class="roomHud">
      <header><div class="roomTitle"><h2 id="visitName"></h2><span id="visitStats"></span></div>
        <button id="visitStar" aria-label="Favourite stop"></button>
        <button class="foldRoom" aria-label="Hide controls" title="Toggle controls (H)">−</button>
        <button id="visitHome">Home</button></header>
      <nav id="visitNav" aria-label="Island map">
        <button data-zone="yard">Wharf</button><button data-zone="house"></button><button data-zone="lookout"></button>
      </nav>
      <div class="roomDock">
        <div id="visitLine" role="status"></div>
        <div id="gardenTools" hidden><span>Garden · tap a bed</span>
          <label>Tool <select id="gardenTool"><option value="auto">Auto</option><option value="seed">Plant</option><option value="water">Water</option><option value="harvest">Harvest</option></select></label>
          <label>Seed <select id="gardenSeed"></select></label>
          <details><summary>Choose a bed</summary><div id="bedButtons"></div></details>
          <small id="bedState"></small></div><div id="visitGifts" hidden></div>
        <button id="visitLater" hidden>Maybe later</button>
        <footer><div id="visitBag"></div><button id="visitGather"></button><button id="visitTalk"></button>
          <button id="visitOther"></button><button id="visitMake">Workshop</button></footer>
        <small id="visitControls">Tap to walk · Drag to turn · WASD · Space to interact · H to hide controls</small>
      </div>
    </section>`;
  document.body.append(modal);
  district.bind(byId('visitScene'));
  bindRoomFold(modal);
  for(const [seed,crop] of Object.entries(CROPS)){
    byId('gardenSeed').add(new Option(crop.name+' · '+crop.cost+'G',seed));
  }
  byId('gardenSeed').value='popberry';
  for(let i=0;i<brambleGarden.count;i++){
    const button=document.createElement('button');
    button.textContent='Bed '+(i+1);button.onclick=()=>approachBed(i);
    byId('bedButtons').append(button);
  }
  function approachBed(i){
    if(key!=='bramble'||scene!=='yard'||tending||!Number.isInteger(i)||i<0||i>=brambleGarden.count)return;
    const [bx,bz]=brambleGarden.pos(i);selectedBed=i;bedMessage='';
    const action=brambleGarden.intent(i,byId('gardenTool').value,byId('gardenSeed').value);
    // Capture intent at input. A double-tap can't turn a seed action into a water action in flight.
    walk((bx-.06)*25+160,(bz+.63)*16+130,action?'bed/'+i+'/'+action:'inspectBed');
    updateBedLine();
  }
  function updateBedLine(){
    if(selectedBed==null)return;
    const line=brambleGarden.label(selectedBed);
    byId('bedState').textContent=(bedMessage?bedMessage+' ':'')+line;
    for(const [i,b] of [...byId('bedButtons').children].entries())b.setAttribute('aria-label',brambleGarden.label(i));
  }
  const done = id => !!state.village.visits?.[id];
  const keepsake = () => state.village.keepsakes?.[key];
  const pier = document.createElement('dialog');
  pier.id='ferryBoard';pier.setAttribute('aria-labelledby','pierTitle');
  pier.innerHTML='<h2 id="pierTitle">The ferry pier</h2><p>Free crossings · Return home anytime</p><div class="pierRoutes"></div><small></small><button data-close>Stay here</button>';
  for(const [id,stop] of Object.entries(stops)){
    const b=document.createElement('button');b.dataset.sail=id;
    b.textContent=stop.name+' →';b.onclick=()=>{pier.close();start(id)};
    pier.querySelector('.pierRoutes').append(b);
  }
  pier.querySelector('[data-close]').onclick=()=>pier.close();
  pier.addEventListener('keydown',e=>e.stopPropagation());
  document.body.append(pier);
  function board(){
    if(pier.open || key)return;
    pier.querySelector('small').textContent=state.village.rep?'Both scenic trails are open.':'Wharfs are open. Deliver your first story letter to unlock the scenic trails.';
    pier.showModal();pier.querySelector('[data-sail]').focus({preventScroll:true});
  }
  function sign(parent){
    const c=document.createElement('canvas');c.width=256;c.height=100;
    const pen=c.getContext('2d');
    pen.fillStyle='#563421';pen.fillRect(0,0,256,100);
    pen.strokeStyle='#e2b968';pen.lineWidth=6;pen.strokeRect(5,5,246,90);
    pen.textAlign='center';pen.fillStyle='#fff2c5';pen.font='bold 36px sans-serif';pen.fillText('FERRY',128,43);
    pen.font='bold 18px sans-serif';pen.fillText('Bramblebank / Copperwick',128,75);
    const map=new THREE.CanvasTexture(c),m=new THREE.Sprite(new THREE.SpriteMaterial({map}));
    m.position.y=1.32;m.scale.set(1.83,.72,1);parent.add(m);
  }
  function page(v) {
    const order = favourite ? [favourite,stops[favourite].other] : Object.keys(stops);
    const route = ticket && (ticket.scene!=='lookout' || v.rep) ? stops[ticket.id] : null;
    return marketHeading('Neighbour farms', 'Ride free. Star a stop to list it first. ' +
      (v.rep?'Both scenic trails are open.':'Deliver one story letter to open the scenic trails.')) +
      (route ? '<div class="marketRow"><div class="rowCopy"><b>Return ticket</b><small>' +
        route.name + ' · ' + (route[ticket.scene] || 'Wharf') + '</small></div>' +
        actionButton('travel','ticket','Return')+'</div>' : '') +
      order.map(id => {
        const s=stops[id], gift=v.keepsakes?.[id];
        return '<div class="marketRow">' + itemIcon(s.crop) + '<div class="rowCopy"><b>' +
          (id===favourite?'★ ':'') + s.name + '</b><small>' + s.host + ' · ' +
          (done(id) ? 'Picked today' : s.verb + ' · 2 energy') +
          '</small><small>'+s.resident+' · '+ (gift ? designs[gift][0] : s.house) + ' · '+ s.lookout +
          '</small></div>' + actionButton('travel',id,'Visit') + '</div>';
      }).join('') +
      '<div class="marketRow">' + itemIcon('wine') + '<div class="rowCopy"><b>The first vintage</b>' +
      '<small>Ferment two Pop Berries and honey in Make. Take one bottle to Pip in Copperwick for 165G and a new recipe.</small>' +
      '<div class="needs">' + ingredients({wine:1}) + '</div></div>' +
      (state.claimedQuests.q_cellar ? '' : trackButton('q_cellar')) +
      actionButton('tab','make','Make') + '</div>' +
      '<p>' + (done('cellar') ? 'Cellar closed until dawn.' : 'One delivery per day.') +
      ' · ' + (v.vintages || 0) + ' bottles delivered</p>' + actionButton('tab','trade','View freight',true,0,'subtle');
  }
  const local=(u,v)=>[(u-160)/25,(v-130)/16];
  function build(){
    const copper=key==='copper';
    district.enter(scene==='house'?(copper?'forge':'studio'):scene,
      {copper,gift:keepsake(),picked:done(key)},interact);
  }
  function interact(hit){
    if(hit.id?.startsWith('bed:'))return approachBed(Number(hit.id.slice(4)));
    switch(hit.id){
      case 'exit':return scene==='yard'?walk(160,177,'home'):route('yard');
      case 'door':return route('house');
      case 'trail':return route('lookout');
      case 'gather':return byId('visitGather').click();
      case 'talk':return byId('visitTalk').click();
      case 'left':return walk(63,122,'left');
      case 'right':return walk(255,122,'right');
      case 'anvil':return walk(98,127,'anvil');
      default:walk(hit.x*25+160,hit.z*16+130);
    }
  }
  function refresh(){
    const stop=stops[key], gift=keepsake(), yard=scene==='yard', house=scene==='house';
    byId('visitStats').textContent=state.gold+'G · '+state.village.energy+' energy';
    byId('visitBag').innerHTML=['popberry','honey','wine'].map(k =>
      '<span title="'+economy.items[k].name+'">'+itemIcon(k)+owned(k)+'</span>').join('');
    byId('visitLine').textContent=note;
    byId('visitStar').textContent=favourite===key?'★':'☆';
    byId('visitStar').setAttribute('aria-pressed',favourite===key);
    for(const b of byId('visitNav').children){
      const zone=b.dataset.zone;
      b.textContent=(zone==='lookout' && !state.village.rep?'🔒 ':'')+(stop[zone] || 'Wharf');
      b.setAttribute('aria-current',scene===zone);
    }
    byId('gardenTools').hidden=!yard||key!=='bramble';
    byId('visitGather').hidden=!yard;
    byId('visitGather').disabled=done(key);
    byId('visitGather').textContent=done(key)?'Picked today':(key==='bramble'?'Mira’s daily basket':stop.verb)+' · 2⚡';
    byId('visitName').textContent=yard?stop.name:stop[scene];
    byId('visitTalk').textContent=house?'Talk to '+stop.resident:!yard?'Ring bell':
      key==='copper' && owned('wine') && !done('cellar')?'Give wine · 165G':'Talk to '+stop.host;
    const gifts=byId('visitGifts');
    gifts.hidden=!house || !!gift || !speaking;
    byId('visitLater').hidden=gifts.hidden;
    if(!gifts.hidden && gifts.dataset.stop!==key){
      gifts.dataset.stop=key;
      gifts.innerHTML=economy.keepsakeCosts[key].map(k=>
        '<button data-gift="'+k+'">'+itemIcon(k)+' Give 1 '+economy.items[k].name+' · '+designs[k][0]+'</button>').join('');
    }
    for(const b of gifts.children) b.disabled=!owned(b.dataset.gift);
  }
  function welcome(){
    const s=stops[key], gift=keepsake();
    if(scene==='house'){
      if(gift)return s.resident+' · '+designs[gift][1];
      if(speaking)return s.resident+' · '+s.greeting+' Choose one permanent gift.';
      return key==='copper'?'Tap the anvil to help Sol shape a lantern, or talk to him.':'Tap a birdhouse to call the swallows, or talk to Nell.';
    }
    if(scene==='lookout')return s.lookout+' · '+(gift?s.resident+' brought your '+designs[gift][0].toLowerCase()+' up here.':'Ring the bell over the valley. Visit '+s.resident+' to decorate the trail.');
    if(gift)return s.host+' · '+s.resident+' showed me your '+designs[gift][0].toLowerCase()+'. You should see the trail!';
    return key==='bramble'?'Mira · “These six beds are yours. Tap one to plant. My daily basket is beside them.”':
      'Pip · “I’ll pay 165G for one bottle of Pop Berry Wine each day.”';
  }
  function enter(zone){
    if(zone==='lookout' && !state.village.rep){
      note='Trail closed · Complete your first letter under Village → Stories to open both trails.';
      refresh();
      return;
    }
    scene=zone;selectedBed=tending=null;bedMessage='';byId('bedState').textContent='';
    x=zone==='lookout'?31:160; y=zone==='lookout'?143:169;
    time=lastStep=0; speaking=false;
    showRoomHud(modal);
    facing=1;goal=null;held.clear();
    note=welcome();
    build();refresh();
    playSfx('chest');
  }
  function start(id){
    const target=id==='ticket'?ticket:{id,scene:'yard'};
    if(!validStop(target?.id))return;
    if(farmerObj.walking || farmerObj.acting || queuedWalk || activeCast || mailFlight){
      byId('marketNote').textContent='Finish your current action before boarding.';
      return;
    }
    closeModal('villageModal');
    openModal('visitModal');
    if(!key)takeClock(modal.querySelector('header'),()=>home());
    key=target.id;
    byId('visitName').textContent=stops[key].name;
    byId('visitOther').textContent='To '+stops[stops[key].other].name;
    enter(target.scene==='lookout' && !state.village.rep?'yard':target.scene);
    byId('visitStar').focus({preventScroll:true});
  }
  function home(tab){
    ticket={id:key,scene};
    savePreference('ferryTicket',ticket);
    key=scene=goal=selectedBed=tending=null;held.clear();
    district.dispose();
    putClockBack();
    closeModal('visitModal');
    if(tab)openVillage(tab);
    else byId('villageButton').focus({preventScroll:true});
  }
  function back(){
    if(scene==='yard')home();
    else enter('yard');
  }
  function arrive(action){
    if(!action || action==='inspectBed')return;
    if(action.startsWith('bed/')){
      const [,id,verb]=action.split('/');
      tending={i:Number(id),verb,elapsed:0,applied:false};
      const [tool,cropKey]=verb.split(':');
      district.react(tool+':'+id,cropKey);
      return;
    }
    if(['yard','house','lookout'].includes(action))return enter(action);
    if(action==='home')return home();
    let result;
    speaking=action==='talk';
    if(action==='anvil' || action==='left' || action==='right'){
      const forge=key==='copper';
      note=forge?({
        anvil:'Sol · That curve holds the glass in place. A crystal inside makes it glow.',
        left:'Sol · The fire softens copper. Try shaping the hot strip on the anvil.',
        right:'Sol · I set crystals in the frames, or use wax to make a gentler light.'
      })[action]:'Nell · Hear that? The swallows know when the shutters open.';
      district.react(action);
      if(action!=='anvil')playSfx(forge?'ui':'pet');
      refresh();return;
    }
    if(action==='gather'){
      result=economy.command(state,'visitFarm',key,state.day);
      note=result || 'Eat from your bag or rest at home to recover energy.';
    }else if(action==='deliver'){
      result=economy.command(state,'vintage','wine',state.day);
      note=result || 'Pip · “I can only take one bottle per day.”';
    }else if(action==='bell'){
      district.react(action);
      note=stops[key].resident+' · '+(keepsake()?designs[keepsake()][1]:'I heard you from my workshop. Come say hello!');
      playSfx('quest_claim');refresh();return;
    }else if(action.startsWith('gift:')){
      const item=action.slice(5);
      result=economy.command(state,'keepsake',key,item);
      note=result?result+' · '+stops[key].resident+' made '+designs[item][0].toLowerCase()+'!':welcome();
    }else if(scene==='house')note=welcome();
    else note=key==='bramble'?'Mira · “Plant Pop Berry seeds at home and water once. Come visit while they grow; your bush regrows after harvest.”':
      done('cellar')?'Pip · “The cellar is full. See you tomorrow!”':
      'Pip · “Open Workshop and ferment two Pop Berries with one honey. Bring me the bottle.”';
    if(result){
      updateHud();
      if(action==='gather'||action.startsWith('gift:'))build();
    }
    district.react(action);
    playSfx(result?(action==='gather'?'harvest':'trade'):'ui');
    refresh();
  }
  // Outdoor paths share a horizontal axis. Approach the centre before
  // crossing fences, doors or bridge rails.
  function bound(px,py){
    const limit=scene==='house'?18:26;
    const tx=Math.min(320-limit,Math.max(limit,px));
    let low=116,high=175;
    if(scene==='yard'){
      // Stop on the outer tread at both projecting gables. The door action
      // still opens the workshop; WASD/touch walking cannot tuck into the wall.
      low=Math.abs(tx-160)<20?105:113;
      high=Math.abs(tx-160)<30?180:150;
      // Stop beside the actual addressed row; do not walk through the cottage.
      if(key==='bramble'&&tx>=30&&tx<=109)low=87;
    }else if(scene==='lookout'){
      low=125;high=149;
    }
    return [tx,Math.min(high,Math.max(low,py))];
  }
  function walk(px,py,action){
    if(tending)return;
    if(speaking && !action?.startsWith('gift:')){speaking=false;note=welcome();refresh();}
    const [tx,ty]=bound(px,py);
    const cross=scene==='yard' && (y<109 || y>150 || ty<109 || ty>150);
    goal={tx,ty,action,via:cross && Math.abs(x-tx)>1 ? [[x,129],[tx,129]]:[]};
  }
  function route(zone){
    if(zone===scene)return;
    if(zone==='lookout' && !state.village.rep)return enter(zone);
    if(scene==='house')walk(160,175,zone);
    else if(scene==='lookout')walk(26,139,zone);
    else if(zone==='house')walk(160,90,zone);
    else walk(285,127,zone);
  }
  function move(dx,dy,step){
    if(speaking && !goal){speaking=false;note=welcome();refresh();}
    if(Math.abs(dx)>.01)facing=Math.sign(dx);
    const length=Math.hypot(dx,dy);
    if(length<.001)return;
    [x,y]=bound(x+dx*step/length,y+dy*step/length);
    if(time-lastStep>.27){lastStep=time;playSfx('footstep',scene==='house'?'wood':scene==='lookout'?'stone':'grass');}
  }
  function tick(dt){
    const prev=time;
    time+=dt;
    const pad=byId('momentModal')?.open?[0,0]:padInput(false);
    if(!key)return;
    const down=(a,b)=>Number(held.has(a)||held.has(b));
    const dx=down('ArrowRight','KeyD')-down('ArrowLeft','KeyA')+pad[0];
    const dy=down('ArrowDown','KeyS')-down('ArrowUp','KeyW')+pad[1];
    const step=dt*115, manual=dx || dy;
    if(tending){
      tending.elapsed+=dt;
      if(!tending.applied&&tending.elapsed>=.32){
        tending.applied=true;
        bedMessage=brambleGarden.perform(tending.i,tending.verb,Date.now());
        if(bedMessage)updateHud();
        refresh();updateBedLine();
      }
      if(tending.elapsed>=.78)tending=null;
    }else if(manual){
      goal=null;
      move(dx,dy,step);
    }else if(goal){
      const [tx,ty]=goal.via[0] || [goal.tx,goal.ty];
      if(Math.hypot(tx-x,ty-y)<=step){
        x=tx;y=ty;
        if(goal.via.length)goal.via.shift();
        else {
          const action=goal.action;goal=null;arrive(action);
          if(!key)return;
        }
      }else move(tx-x,ty-y,step);
    }
    if(Math.floor(time)!==Math.floor(prev))updateBedLine();
    if(Math.floor(time)!==Math.floor(prev))byId('visitStats').textContent=state.gold+'G · '+state.village.energy+' energy';
    district.step(dt,...local(x,y),facing,!!(goal||manual),goal&&local(goal.tx,goal.ty));
  }
  byId('visitHome').onclick=()=>home();
  byId('visitMake').onclick=()=>home('make');
  byId('visitOther').onclick=()=>start(stops[key].other);
  byId('visitGather').onclick=()=>walk(key==='bramble'?30:70,128,'gather');
  byId('visitTalk').onclick=()=>{
    if(scene==='house'){showRoomHud(modal);walk(145,124,'talk');}
    else if(scene==='lookout')walk(257,138,'bell');
    else walk(247,128,key==='copper' && owned('wine') && !done('cellar')?'deliver':'talk');
  };
  byId('visitStar').onclick=()=>{
    favourite=favourite===key?null:key;
    savePreference('ferryStar',favourite);
    note=favourite?'Your favourite stop appears first in Travel.':welcome();
    refresh();
  };
  byId('visitNav').onclick=e=>{
    const id=e.target.closest('[data-zone]')?.dataset.zone;
    if(id)route(id);
  };
  byId('visitLater').onclick=()=>{
    speaking=false;
    note=welcome();
    refresh();
    byId('visitTalk').focus({preventScroll:true});
  };
  // The gift choices disappear on acceptance. A double tap must not
  // activate a ferry button or a floor target that replaces them.
  let lastGiftTap;
  function swallowRepeat(e){
    if(!lastGiftTap || performance.now()-lastGiftTap.time>480)return;
    if(e.type==='click' && e.detail===0)return;
    if(Math.hypot(e.clientX-lastGiftTap.x,e.clientY-lastGiftTap.y)>26)return;
    e.preventDefault();e.stopImmediatePropagation();
  }
  modal.addEventListener('pointerdown',swallowRepeat,true);
  modal.addEventListener('click',swallowRepeat,true);
  byId('visitGifts').onclick=e=>{
    const b=e.target.closest('[data-gift]');
    if(b && !b.disabled && !keepsake() && !goal?.action?.startsWith('gift:')){
      if(e.detail)lastGiftTap={time:performance.now(),x:e.clientX,y:e.clientY};
      walk(145,124,'gift:'+b.dataset.gift);
    }
  };
  function nearest(){
    if(scene==='house' && y>160 && Math.abs(x-160)<20)return route('yard');
    if(scene==='house' && x<90)return walk(63,122,'left');
    if(scene==='house' && x>221)return walk(255,122,'right');
    if(scene==='house' && key==='copper' && x<137)return walk(98,127,'anvil');
    if(scene==='lookout' && x<70)return route('yard');
    if(scene!=='yard')return byId('visitTalk').click();
    if(key==='bramble'&&x>=30&&x<110&&y<115){
      let nearest=0,dist=Infinity;
      for(let i=0;i<6;i++){
        const [bx,bz]=brambleGarden.pos(i),d=Math.hypot(bx*25+160-x,(bz+.63)*16+130-y);
        if(d<dist){nearest=i;dist=d;}
      }
      return approachBed(nearest);
    }
    if(x<113)return byId('visitGather').click();
    if(x>272)return route('lookout');
    if(x>204)return byId('visitTalk').click();
    route('house');
  }
  function focusNext(parent,delta){
    const buttons=[...parent.querySelectorAll('button:enabled')].filter(b=>b.offsetWidth);
    const current=buttons.indexOf(document.activeElement);
    const i=current<0?(delta>0?0:buttons.length-1):(current+delta+buttons.length)%buttons.length;
    buttons[i]?.focus();
    return buttons[i];
  }
  const keyboardHint=byId('visitControls').textContent;
  let previousButtons=[], padFocus=false, padBlocked=false;
  function padInput(boarding){
    // Embedded browsers can forbid polling via their permissions policy.
    let pad;
    if(!padBlocked && !document.hidden){
      try { pad=navigator.getGamepads?.().find(p=>p?.connected && p.mapping==='standard'); }
      catch { padBlocked=true; }
    }
    if(!pad){
      if(previousButtons.length){
        byId('visitControls').textContent=keyboardHint;
        previousButtons=[];padFocus=false;
      }
      return [0,0];
    }
    const pressed=pad.buttons.map(b=>b.pressed);
    const tapped=i=>pressed[i] && !previousButtons[i];
    const region=boarding?byId('marketContent'):modal;
    const dir=tapped(12)||tapped(14)?-1:tapped(13)||tapped(15)?1:0;
    if(!boarding && byId('visitControls').textContent===keyboardHint)byId('visitControls').textContent='Stick to walk · D-pad to select · A to act · B to return · Y to star';
    if(dir){focusNext(region,dir);padFocus=true;}
    else if(tapped(1))boarding?byId('closeMarket').click():back();
    else if(tapped(0)){
      if(padFocus && region.contains(document.activeElement) && document.activeElement.offsetWidth)document.activeElement.click();
      else if(boarding)region.querySelector('[data-action="travel"]')?.click();
      else nearest();
      padFocus=false;
    }else if(!boarding && tapped(3))byId('visitStar').click();
    previousButtons=pressed;
    const axes=pad.axes.slice(0,2).map(value=>Math.abs(value)>.3?value:0);
    if(axes[0] || axes[1])padFocus=false;
    return axes;
  }
  window.addEventListener('keydown',e=>{
    if(!key)return;
    if(e.target.matches('select') && e.key!=='Escape')return;
    e.stopImmediatePropagation();
    if(e.code==='KeyH'&&!e.repeat)modal.querySelector('.foldRoom').click();
    else if(e.key==='Escape'){
      e.preventDefault();
      if(!e.repeat)byId('visitGifts').hidden?back():byId('visitLater').click();
    }else if(e.key==='Tab'){
      focusNext(modal,e.shiftKey?-1:1);e.preventDefault();
    }else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyA','KeyS','KeyD'].includes(e.code)){
      e.preventDefault();held.add(e.code);
      if(!e.repeat){
        goal=null;
        const dx=({ArrowLeft:-1,KeyA:-1,ArrowRight:1,KeyD:1})[e.code] || 0;
        const dy=({ArrowUp:-1,KeyW:-1,ArrowDown:1,KeyS:1})[e.code] || 0;
        move(dx,dy,3);
      }
    }else if(e.code==='Space'){
      e.preventDefault();
      if(!e.repeat)nearest();
    }
  },true);
  window.addEventListener('keyup',e=>held.delete(e.code));
  window.addEventListener('blur',()=>held.clear());
  return {page,start,tick,sign,board,boardingPad:()=>padInput(true),get active(){return key;},
    get walking(){return !!goal||!!tending;}, get position(){return [x,y];}, get scene(){return scene;},
    get favourite(){return favourite;}};
})();
