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
  const images = {};
  let room, floor, ctx, x, y, target, station, facing, distance, time, walking, lastStatus;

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
      <style>
        #cottageModal{position:fixed;inset:0;z-index:81;overflow:auto;background:radial-gradient(#684455,#1d1f32 86%);padding:10px;color:#ffe4b8;font:700 14px/1.4 system-ui,sans-serif}
        #cottageModal section{width:min(100%,900px, max(380px,calc((100dvh - 252px)*1.9)));margin:auto}
        #cottageModal header,#cottageControls,#cottageBatch,#cottageBelt{display:flex;align-items:center;gap:8px}
        #cottageModal h2{font:bold clamp(17px,3vw,26px) Georgia,serif;margin-right:auto}
        #cottageModal button{border:2px solid #352139;background:#ffcf79;color:#47283c;min-height:38px;padding:5px 10px;border-radius:9px;box-shadow:0 3px #352139;cursor:pointer}
        #cottageModal button:enabled:hover,#cottageModal button[aria-pressed=true]{background:#ffedba}
        #cottageModal button:focus-visible{outline:3px solid #68ebce;outline-offset:1px}
        #cottageModal button:disabled{cursor:default;opacity:.65}
        #cottageModal img{width:25px;height:25px;image-rendering:pixelated}
        #cottageScene{position:relative;margin-top:10px}
        #cottageScene canvas{image-rendering:pixelated;width:100%;display:block;border-radius:12px 12px 0 0;cursor:crosshair}
        #cottageScene button{position:absolute;top:4%;transform:translateX(-50%);font-size:13px;white-space:nowrap}
        #cottageScene button[data-ready=true]{background:#a1efb5}
        #cottageNote{background:#fff2ce;color:#503141;padding:10px 13px;border-radius:0 0 12px 12px}
        #cottageControls{margin-top:12px;justify-content:space-between;flex-wrap:wrap}
        #cottageBelt{flex-wrap:wrap}
        #cottageBelt button{background:#b28163;padding:6px}
        #cottageBatch{flex-wrap:wrap;margin-top:10px}
        #cottageBatch button,#cottageStart{display:flex;align-items:center;gap:5px}
        #cottageBatch button:enabled{background:#a1efb5}
        #cottageStart[hidden]{display:none}
        #cottageMake{margin-left:auto}
        #cottageMeta{font-variant-numeric:tabular-nums}
        @media(max-width:580px),(max-height:480px){
          #cottageModal{font-size:12px}
          #cottageModal button,#cottageScene button{font-size:11px;min-height:34px;padding:4px 6px}
          #cottageModal img{width:21px;height:21px}
          #cottageControls,#cottageBelt,#cottageBatch{gap:4px}
          #cottageBelt button{padding:4px}
          #cottageMeta{max-width:78px}
        }
      </style>
      <section>
        <header><h2>Hillside cottage</h2><span id="cottageMeta"></span><button id="cottageLeave">Leave</button></header>
        <div id="cottageScene">
          <canvas width="320" height="168" aria-label="Tap the floor to walk, the stove to cook or the barrels to make wine"></canvas>
          ${Object.entries(stations).map(([id,s])=>'<button data-station="'+id+'" style="left:'+s.x/3.2+'%">'+s.label+'</button>').join('')}
        </div>
        <div id="cottageNote" role="status"></div>
        <div id="cottageControls">
          <div id="cottageBelt"></div>
          <button id="cottageStart" hidden></button>
          <button id="cottageMake">Village → Make</button>
        </div>
        <div id="cottageBatch"></div>
      </section>`;
    document.body.append(room);
    const canvas=room.querySelector('canvas');
    ctx=canvas.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    for(const k of ['farmerWalk','farmerIdle','barrel','catSit','flowerbox','lantern','wheat','pumpkin','wine','honey','jam','reserve']){
      images[k]=new Image();
      images[k].src=ASSETS[k];
    }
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
    canvas.onclick=e=>{
      const rect=canvas.getBoundingClientRect();
      const tx=(e.clientX-rect.left)*320/rect.width, ty=(e.clientY-rect.top)*168/rect.height;
      if(ty<91 && (tx<115 || tx>205))approach(tx<115?'kitchen':'cellar');
      else if(ty>150 && Math.abs(tx-160)<24)walk(160,149,'exit');
      else walk(tx,ty);
    };
  }
  function enter(){
    if(farmerObj.walking || farmerObj.acting || mailFlight || activeCast || queuedWalk){
      byId('marketNote').textContent='Finish your current action before entering.';
      return;
    }
    if(!room)build();
    closeModal('villageModal');
    openModal(room.id);
    x=160; y=142; time=distance=0; facing=1;
    station=target=null;
    walking=false;
    held.clear();
    if(!floor)floor=paintFloor();
    room.scrollTop=0;
    byId('cottageLeave').focus({preventScroll:true});
    playSfx('chest');
    refresh();
    draw();
  }
  function leave(page) {
    held.clear(); walking=false; station=target=null;
    closeModal(room.id);
    playSfx('chest');
    if(page)openVillage(page);
    else byId('villageButton').focus({preventScroll:true});
  }
  function active(){return !!room && !room.classList.contains('hidden');}
  const aisleX=value=>Math.max(25,Math.min(295,value));
  const aisleY=value=>Math.max(96,Math.min(149,value));
  function walk(tx,ty,to){
    station=null;
    target={x:aisleX(tx),y:aisleY(ty),to};
    refresh();
  }
  function approach(id){walk(stations[id].x,117,id);}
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
    let hint='Tap a station or walk with WASD and press Space. Use the gold arrow to go outside.';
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
  // Cache the hand-painted tilework, beams and interior fittings. Only
  // sprites, fire, the steam plume and small highlights move each frame.
  function paintFloor(){
    const tile=document.createElement('canvas');
    tile.width=320;tile.height=168;
    const g=tile.getContext('2d');
    const rect=(x,y,w,h,c)=>{g.fillStyle='#'+c;g.fillRect(x,y,w,h);};
    const box=(x,y,w,h,shadow,base,light)=>{
      rect(x,y,w,h,shadow);
      rect(x+1,y+1,w-2,h-3,base);
      rect(x+1,y+1,w-2,1,light);
    };
    const ink='352133',oak='99543a',gold='ffd080';
    rect(0,0,320,168,ink);
    // Planks with staggered joints and little clusters of wood grain.
    for(let row=0;row<12;row++){
      const j=58+9*row;
      for(let i=-20*(row%2);i<320;i+=40){
        const n=Math.abs(i/20+row*2);
        rect(i,j,39,8,['b96846','bf744b','b06348'][n%3]);
        rect(i,j,39,1,'d58b59');
        rect(i+(n*7)%19,j+4,12,1,'a55842');
        rect(i+2,j+3,1,1,'734038');
        rect(i+20+n%5,j+6,5,1,'d18050');
      }
    }
    // Main runner and a short threshold leading out to the farm.
    box(92,91,136,48,'773940','993647','fee190');
    for(const [w,h,color] of [[128,40,'e89753'],[124,36,'6f233a'],[118,32,'28716b'],[112,28,'255156']]){
      rect(160-w/2,115-h/2,w,h,color);
    }
    for(let i=104;i<=216;i+=8){
      rect(i,98,3,2,gold);rect(i,130,3,2,gold);
      if(i%16)continue;
      for(let j=-5;j<=5;j++){
        const r=5-Math.abs(j);
        rect(i-r,115+j,r*2+1,1,'398277');
        rect(i,115+j,1,1,'5fa989');
      }
    }
    rect(0,156,320,12,ink);
    box(0,152,140,9,ink,'774030','ba6442');
    box(180,152,140,9,ink,'774030','ba6442');
    rect(140,152,40,16,'663043');rect(143,152,34,16,'b54243');
    for(let j=0;j<4;j++)rect(154+j*2,157+j*2,13-j*4,2,gold);
    // Timber and stone walls, recessed cellar shelves.
    rect(0,0,320,70,'6b3a38');
    for(let i=0;i<320;i+=13)box(i,5,13,59,'864232','cb7044','dd9758');
    for(let j=1;j<=8;j++)for(let i=199-9*(j%2);i<320;i+=19)
      box(i,1+j*8,19,9,'443441',['716170','7b6975','88717a'][(i+j)%3],'a68882');
    for(const i of [0,122,188,308])box(i,0,12,72,ink,'773837','d98345');
    for(const j of [0,58])box(0,j,320,10,ink,'773837','c26e41');
    for(const i of [0,308])box(i,65,12,96,ink,oak,'d98345');
    box(205,13,97,52,ink,'49303d','b4774f');
    for(const j of [34,57])box(205,j,97,6,ink,oak,'eaad61');
    // Golden sunlight through a window over the counter.
    box(134,16,54,46,ink,oak,gold);
    rect(137,19,48,39,'65cceb');
    for(let i=0;i<48;i++){
      const ridge=41+Math.round(Math.cos(i*.19)*5);
      rect(137+i,ridge,1,58-ridge,'5d8baa');
      rect(137+i,ridge+7,1,51-ridge,'44726f');
    }
    rect(142,28,13,3,'e4f8f9'); rect(146,26,7,2,'e4f8f9');
    rect(169,23,7,7,'fff393');rect(137,36,48,3,'824637');
    rect(159,18,4,40,'824637');
    for(const x of [132,181]){
      rect(x,15,9,42,'ad3844');rect(x+3,15,3,42,'e36851');rect(x,36,9,3,gold);
    }
    box(111,54,92,24,ink,oak,'fcbd64');
    box(108,52,98,7,ink,'bd6743',gold);
    for(const x of [114,142,170]){
      box(x,60,27,15,'633232','a85b38','cf7440');rect(x+11,64,5,2,gold);
    }
    // Stone hearth, black iron cauldron and hanging copper pans.
    for(let j=0;j<6;j++)box(50,3+j*7,30,7,ink,'836567','b28068');
    box(31,35,68,45,ink,'74464b','bb7460');
    box(27,36,76,8,ink,'905858','d89d70');
    box(26,77,78,6,ink,'885259','c58464');
    for(const x of [32,86])for(let j=0;j<4;j++)box(x,44+8*j,12,8,ink,'9c6360','d79470');
    rect(45,45,40,31,ink);
    box(51,47,28,13,'1b1d2c','35434a','a9c3ae');rect(48,47,34,3,'56666b');
    for(const x of [17,102]){
      rect(x+6,13,2,17,ink);
      box(x,29,14,15,ink,'a24c32',gold);
      rect(x+3,31,8,8,'dc7b38');
    }
    return tile;
  }
  function draw(){
    const sprite=(id,u,v,size)=>{
      const image=images[id];
      if(image?.naturalWidth)ctx.drawImage(image,Math.round(u-size/2),Math.round(v-size),size,size);
    };
    ctx.drawImage(floor,0,0);
    for(let i=0;i<6;i++){
      sprite(['wine','reserve','honey'][i%3],214+i*15,34,16);
      sprite(['jam','wine','reserve'][i%3],215+i*15,57,16);
    }
    for(const [id,u,v,s] of [['wheat',117,56,21],['flowerbox',161,56,32],['pumpkin',191,56,20],
      ['barrel',225,81,30],['barrel',284,81,30],['barrel',255,88,39],['lantern',22,71,24],['catSit',33,142,28]]){
      sprite(id,u,v,s);
    }
    for(let j=0;j<8;j++){
      const h=Math.round(8+5*Math.sin(time*8+j*4));
      ctx.fillStyle='#ff5c24';ctx.fillRect(49+4*j,75-h,4,h);
      ctx.fillStyle='#ffda4c';ctx.fillRect(49+4*j,75-h*.6,4,h*.6);
    }
    for(const s of ['cellar','kitchen']){
      const job=state.village.jobs.reduce((first,j)=>stationFor(j.key)===s && (!first || j.end<first.end) ? j : first,null);
      if(!job)continue;
      const u=stations[s].x,v=s==='cellar'?66:43;
      if(job.end<=Date.now())sprite(economy.items[job.key].icon,u,v+Math.sin(time*3)*2,21);
      else for(let i=0;i<4;i++){
        const t=(time+i*.45)%1.8;
        ctx.fillStyle='rgba(255,243,204,'+(.8-.4*t)+')';
        ctx.fillRect(u+Math.round(Math.sin(4*t)*4),v-Math.round(t*11),3,3);
      }
    }
    if(target){
      ctx.strokeStyle='#fff4be';ctx.lineWidth=2;
      ctx.beginPath();ctx.ellipse(target.x,target.y,8,3,0,0,2*Math.PI);ctx.stroke();
    }
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));ctx.scale(facing,1);
    ctx.fillStyle='#36213273';ctx.fillRect(-9,-3,18,4);
    sprite(walking?'farmerWalk':'farmerIdle',0,walking?-Math.abs(Math.sin(distance*.21))*3:Math.sin(time*3),38);
    ctx.restore();
  }
  const directions={KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  window.addEventListener('keydown',e=>{
    if(!active())return;
    e.stopImmediatePropagation();
    if(e.metaKey || e.ctrlKey || e.altKey)return;
    if(e.code==='Escape')leave();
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
    draw();
  }
  return {enter,registerDoor,tick,get active(){return active();},get station(){return station;},
    get position(){return [x,y];},get walking(){return walking || !!target;}};
})();
