// The workshop and the cottage share one queue. This room owns only the
// indoor camera, controls and animation, never a second copy of a batch.
const cottageRoom = (() => {
  const stations = {
    kitchen: { x: 65, label: 'Kitchen' },
    cellar: { x: 255, label: 'Cellar' },
  };
  const stationFor = key => ['wine','reserve'].includes(key) ? 'cellar'
    : economy.recipes[key].skill === 'cook' ? 'kitchen' : null;
  const selected = { kitchen: 'juice', cellar: 'wine' };
  const held = new Set();
  let room, x, y, target, station, facing, distance, time, walking, lastStatus;

  function registerDoor(group, door) {
    const knob = new THREE.Mesh(new THREE.BoxGeometry(.1,.1,.1), new THREE.MeshBasicMaterial({color:0xffcf61}));
    knob.position.set(.18,0,.08);
    door.add(knob);
    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.12,1.48,.42), new THREE.MeshBasicMaterial({visible:false}));
    hit.position.copy(door.position);
    hit.position.z += .1;
    const node = {type:'cottage', label:'Enter cottage · Kitchen & cellar', ready:true, group,
      x:group.position.x, z:group.position.z+hit.position.z};
    hit.userData = {kind:'node',node};
    group.add(hit);
    interactables.push(hit);
    worldNodes.push(node);
  }

  function build() {
    room = document.createElement('div');
    room.id = 'cottageModal';
    room.className = 'hidden';
    room.setAttribute('role','dialog');
    room.setAttribute('aria-label','Hillside cottage');
    room.setAttribute('aria-modal','true');
    room.innerHTML = `
      <div class="roomView" id="cottageScene" aria-label="Walk to the stove, barrels or doorway"></div>
      <section class="roomHud">
        <header><div class="roomTitle"><h2>Hillside cottage</h2><span id="cottageMeta"></span></div>
          <button class="foldRoom" aria-label="Hide controls" title="Toggle controls (H)">−</button>
          <button id="cottageLeave">Leave</button></header>
        <nav>${Object.entries(stations).map(([id,s])=>'<button data-station="'+id+'">'+s.label+'</button>').join('')}</nav>
        <div class="roomDock">
          <div id="cottageNote" role="status"></div>
          <div id="cottageControls">
            <div id="cottageBelt"></div>
            <button id="cottageStart" hidden></button>
            <button id="cottageMake">Village → Make</button>
          </div>
          <div id="cottageBatch"></div>
        </div>
      </section>`;
    document.body.append(room);
    district.bind(byId('cottageScene'));
    bindRoomFold(room);
    byId('cottageLeave').onclick=()=>leave();
    byId('cottageMake').onclick=()=>leave('make');
    byId('cottageStart').onclick=()=>transact('start',selected[station]);
    byId('cottageBatch').onclick=e=>{
      const b=e.target.closest('button');
      if(b && !b.disabled)transact('take',b.dataset.key,Number(b.dataset.job));
    };
    byId('cottageBelt').onclick=e=>{
      const b=e.target.closest('button');
      if(b){selected[station]=b.dataset.recipe;refresh();}
    };
    for(const b of room.querySelectorAll('[data-station]'))b.onclick=()=>approach(b.dataset.station);
  }
  function interact({id,x,z}){
    if(id==='kitchen'||id==='cellar')approach(id);
    else if(id==='exit')walk(160,149,'exit');
    else walk(x*25+160,z*10+119);
  }
  function enter(){
    if(farmerObj.walking || farmerObj.acting || mailFlight || activeCast || queuedWalk){
      byId('marketNote').textContent='Finish your current action before entering.';
      return;
    }
    if(!room)build();
    closeModal('villageModal');
    openModal(room.id);
    takeClock(room.querySelector('header'),()=>leave());
    x=160; y=142; time=distance=0; facing=1;
    station=target=null;
    walking=false;
    held.clear();
    showRoomHud(room);
    district.enter('cottage',{},interact);
    room.scrollTop=0;
    byId('cottageLeave').focus({preventScroll:true});
    playSfx('chest');
    refresh();
    draw(0);
  }
  function leave(page) {
    held.clear(); walking=false; station=target=null;
    district.dispose();
    putClockBack();
    closeModal(room.id);
    playSfx('chest');
    if(page)openVillage(page);
    else byId('villageButton').focus({preventScroll:true});
  }
  function active(){return !!room && !room.classList.contains('hidden');}
  const aisleX=value=>Math.max(25,Math.min(295,value));
  const aisleY=value=>Math.max(112,Math.min(149,value));
  function walk(tx,ty,to){
    station=null;
    target={x:aisleX(tx),y:aisleY(ty),to};
    refresh();
  }
  function approach(id){showRoomHud(room);walk(stations[id].x,117,id);}
  function transact(action,key,id){
    const msg=economy.command(state,action,key,id);
    if(msg){
      playSfx(action==='take'?'chest':'kitchen');
      updateHud();
    }
    refresh(msg || 'Check your ingredients, energy and available workshop space.');
  }
  function status(){
    const v=state.village;
    const clock=Date.now();
    const wait=j=>Math.ceil(Math.max(0,j.end-clock)/1000);
    byId('cottageMeta').textContent=state.gold+'G · '+v.energy+' energy';
    for(const b of room.querySelectorAll('[data-station]')){
      const id=b.dataset.station;
      const jobs=v.jobs.filter(j=>stationFor(j.key)===id);
      const seconds=Math.min(...jobs.map(wait));
      b.textContent=stations[id].label+(jobs.length?' · '+(seconds?seconds+'s':'Ready'):'');
      b.dataset.ready=seconds===0;
    }
    const label=economy.cellarLabel(state);
    byId('cottageMake').textContent=station==='cellar' && label ? label+' › Make' : 'Village → Make';
    for(const b of byId('cottageBatch').children){
      const job=v.jobs.find(j=>j.id===Number(b.dataset.job));
      if(!job){b.disabled=true;continue;}
      const seconds=wait(job);
      b.disabled=seconds>0;
      b.lastElementChild.textContent=economy.items[job.key].name+' · '+(seconds?seconds+'s':'Collect');
    }
    if(station){
      const r=economy.recipes[selected[station]];
      byId('cottageStart').disabled=!economy.unlocked(v,r)||v.jobs.length>=economy.capacity(v)||
        v.energy<economy.productionCost(v,r)||!economy.has(state,r.cost);
    }
    lastStatus=clock;
  }
  function refresh(message){
    const belt=byId('cottageBelt'), batches=byId('cottageBatch');
    const start=byId('cottageStart');
    const v=state.village;
    let hint='Tap the stove to cook or the casks to ferment. Drag to turn the camera.';
    start.hidden=!station;
    if(!station){
      belt.textContent=v.jobs.length+'/'+economy.capacity(v)+' workshop slots in use';
      batches.replaceChildren();
    }else{
      const key=selected[station],r=economy.recipes[key];
      const cost=Object.entries(r.cost).map(([k,n])=>economy.items[k].name+' '+owned(k)+'/'+n).join(' · ');
      const duration=r.seconds*(v.upgrades.hearth ? 0.5 : 1);
      const details=economy.unlocked(v,r) ? duration+'s · '+economy.productionCost(v,r)+' energy · +15 XP'
        : r.vintage?'Deliver wine in Copperwick first':r.friend?'Help '+economy.people[r.friend].name+' once':'Cooking level '+r.level;
      hint=economy.items[key].name+' · '+cost+' · '+details;
      const options=Object.keys(economy.recipes).filter(k=>stationFor(k)===station);
      if(belt.dataset.place!==station){
        belt.innerHTML=options.map(k=>'<button data-recipe="'+k+'" title="'+economy.items[k].name+'" aria-label="'+economy.items[k].name+'">'+itemIcon(k)+'</button>').join('');
      }
      for(const b of belt.children)b.setAttribute('aria-pressed',String(b.dataset.recipe===key));
      start.textContent=station==='cellar'?'Ferment':'Cook';
      batches.innerHTML=v.jobs.filter(j=>stationFor(j.key)===station).map(j=>
        '<button data-job="'+j.id+'" data-key="'+j.key+'">'+itemIcon(j.key)+'<span></span></button>').join('');
    }
    belt.dataset.place=station || '';
    byId('cottageNote').textContent=message || hint;
    status();
  }
  function draw(dt){
    district.step(dt,(x-160)/25,(y-119)/10,facing,walking,
      target && [(target.x-160)/25,(target.y-119)/10]);
  }
  const directions={KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  window.addEventListener('keydown',e=>{
    if(!active())return;
    e.stopImmediatePropagation();
    if(e.metaKey || e.ctrlKey || e.altKey)return;
    if(e.code==='KeyH'&&!e.repeat)room.querySelector('.foldRoom').click();
    else if(e.code==='Escape')leave();
    else if(e.code==='Tab'){
      e.preventDefault();
      const buttons=[...room.querySelectorAll('button:not(:disabled):not([hidden])')];
      const index=buttons.indexOf(document.activeElement);
      buttons[(index+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
    }else if(e.code in directions){
      e.preventDefault();held.add(e.code);target=null;
      if(station){station=null;refresh();}
    }else if(e.code==='Space' && !e.repeat){
      e.preventDefault();
      if(y>=148 && Math.abs(x-160)<22)leave();
      else approach(x<160?'kitchen':'cellar');
    }
  },true);
  window.addEventListener('keyup',e=>held.delete(e.code));
  window.addEventListener('blur',()=>held.clear());
  function tick(dt){
    time+=dt;
    const step=dt*108;
    let dx=0,dy=0;
    for(const code of held){dx+=directions[code][0];dy+=directions[code][1];}
    if(target){dx=target.x-x;dy=target.y-y;}
    const length=Math.hypot(dx,dy);
    const scale=length ? (target ? Math.min(1,step/length) : step/length) : 0;
    const nx=aisleX(x+dx*scale), ny=aisleY(y+dy*scale);
    const delta=Math.hypot(nx-x,ny-y);
    walking=delta>.001;
    if(walking){
      if(nx!==x)facing=Math.sign(nx-x);
      const stride=Math.floor(distance/15);
      distance+=delta;
      if(stride!==Math.floor(distance/15))playSfx('footstep','wood');
      x=nx;y=ny;
    }
    if(target && length<=step){
      station=target.to;
      target=null;walking=false;
      if(station==='exit'){leave();return;}
      refresh();
    }
    if(Date.now()-lastStatus>200)status();
    draw(dt);
  }
  return {enter,registerDoor,tick,get active(){return active();},get station(){return station;},
    get position(){return [x,y];},get walking(){return walking || !!target;}};
})();
