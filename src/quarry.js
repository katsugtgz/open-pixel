// The adit is local to Starfall. It shares neither a ferry destination nor a
// crafting/reward pipeline. The board reads the authoritative four outdoor ore nodes.
const quarryRoom=(()=>{
  const stations={seam:{x:-3.6,z:-.56},board:{x:3.5,z:-.48},exit:{x:0,z:2.96}};
  const held=new Set();
  let room,open=false,goal,x=0,z=2,facing=1,moving=false,progress=0;
  function markDoor(group,x,y,z){
    const hit=new THREE.Mesh(new THREE.BoxGeometry(2.75,2.6,.4),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(x,y+1.30,z);group.add(hit);
    const sign=document.createElement('canvas');sign.width=96;sign.height=28;
    const g=sign.getContext('2d');g.fillStyle='#3b302b';g.fillRect(0,0,96,28);
    g.fillStyle='#f0ca88';g.font='bold 23px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText('MINE',48,15);
    const map=new THREE.CanvasTexture(sign);map.magFilter=map.minFilter=THREE.NearestFilter;map.generateMipmaps=false;
    const plate=new THREE.Mesh(new THREE.PlaneGeometry(1.5,.43),new THREE.MeshBasicMaterial({map}));
    plate.position.set(x,y+2.98,z+.15);group.add(plate);
    const node={type:'mineDoor',label:'Enter Starfall mine · Assay drift',ready:true,group,x,z};
    hit.userData={kind:'node',node};worldNodes.push(node);interactables.push(hit);
  }
  function buildScene({box,group,target,animate}){
    const dark=0x403c37,stone=0x70665b,clay=0x94745d,wood=0x79533a,edge=0x4a3930,amber=0xe8b071;
    box(0,-.26,0,13,.45,7.6,dark);
    box(0,-.025,0,12.9,.08,7.5,0x98866c);
    for(let r=0;r<5;r++)for(let j=0;j<11;j++){
      const xx=(j-5)*1.16+(r%2?.17:-.11);
      box(xx,.32+r*.65,-3.53,1.19,.68,.60,[dark,stone,clay][(r+j*7)%3]);
    }
    for(const side of [-1,1])for(let j=0;j<7;j++){
      const ht=Math.max(.65,2.8-j*.3);
      box(side*6.19,ht/2,-2.75+j*.9,.45,ht,.95,[stone,dark][j%2]);
    }
    for(const xx of [-5.65,-2,2,5.65]){
      box(xx,1.68,-3.02,.25,3.35,.3,wood);box(xx,3.07,-2.98,.39,.22,.54,edge);
      box(xx-.02,2.54,-2.62,.12,.72,.12,dark);
      box(xx,2.17,-2.62,.35,.36,.33,0xffc561);box(xx,1.98,-2.62,.41,.085,.39,edge);
    }
    box(0,3.41,-3.0,12.3,.31,.43,wood);
    for(let j=0;j<12;j++)box(0,.045,-3.1+j*.55,1.25,.07,.16,wood);
    for(const side of [-1,1])box(side*.46,.105,0,.063,.07,6.6,0x4d5150);
    // Angular floor joints, shale flakes, a battered sample tray, and cables.
    for(let j=0;j<22;j++){
      const xx=(j%2?-1:1)*(1.12+(j%6)*.80),zz=-2.52+((j*7)%13)*.40;
      box(xx,.025,zz,.28+(j%3)*.13,.023,.036,[0x827468,0x796f62][j%2]).rotation.y=.35+(j%4)*.41;
    }
    for(const side of [-1,1])for(let j=0;j<5;j++){
      const xx=side*(2.6+.51*j),zz=-2.81+.10*(j%3);
      box(xx,.091,zz,.38,.17+(j%2)*.10,.29,[stone,clay,dark][j%3]).rotation.y=j*.4;
    }
    for(let j=0;j<13;j++)box(-5.5+j*.90,2.65+.20*Math.cos(j*1.06),-3.08,.94,.044,.054,edge).rotation.z=-.18*Math.sin(j*1.06);
    for(const s of [-1,1])box(3.5+s*.66,.30,-1.91,.1,.60,.13,wood);
    box(3.5,.65,-1.91,1.64,.14,.54,edge);
    for(let j=0;j<5;j++)box(2.97+j*.25,.78,-1.92,.21,.15+j%2*.07,.21,[0xb37755,0x73928a,stone][j%3]).rotation.y=j*.4;
    // Face sample exposed by a worked cut with supported seams.
    for(let j=0;j<4;j++){
      box(-3.8+.16*j,.31+j*.33,-2.42,2.6-j*.3,.36,.88-j*.11,[dark,stone,clay,stone][j]);
      box(-4.24+j*.25,.40+j*.28,-1.91-j*.07,.45,.10,.085,[0xb87651,0xafbcab][j%2]).rotation.z=.41;
    }
    // Geological log board and sample drawers have a different silhouette.
    for(const side of [-1,1])box(3.64+side*.83,.73,-2.28,.14,1.46,.17,wood);
    box(3.64,1.41,-2.24,2.05,1.02,.14,edge);box(3.64,1.42,-2.14,1.77,.82,.08,0xbfa276);
    for(let j=0;j<4;j++)box(3.39,1.65-j*.16,-2.084,.91-j*.12,.047,.03,wood);
    box(4.20,1.42,-2.081,.24,.23,.04,amber);
    const sample=group(-3.67,.95,-1.91);sample.userData.dynamic=true;
    box(0,0,0,.24,.24,.13,amber,sample);
    animate((t,dt,pulse,act)=>{sample.rotation.z=.16+(act==='seam'?Math.sin(t*31)*pulse*.21:0);});
    for(const s of [-1,1])box(s*.84,.09,3.13,.23,.19,.58,amber);
    target('seam',-3.66,.83,-2.06,2.32,1.52,1.05);target('board',3.64,1.27,-2.21,2.24,2,1.1);target('exit',0,.17,3.14,2.12,.95,1.01);
  }
  const say=txt=>byId('quarryNote').textContent=txt;
  function visit(id){
    if(id==='exit'){leave();return;}
    if(id==='seam'){
      playSfx('anvil');district.react('seam');
      say('Iron stains the fracture rusty brown. The pale blue vein is quartz. Use the pickaxe on loose crystal boulders outside.');
    }else if(id==='board'){
      const ore=oreNodes.filter(o=>!o.isCustom && outerIsleAt(o.x,o.z)?.key==='quarry');
      say('Shift board: '+ore.filter(o=>!o.mined).length+' / '+ore.length+' boulders remaining outside. Follow the rails back to daylight.');
    }
  }
  function go(id){if(stations[id])goal={...stations[id],id};}
  function interact({id,x:atX,z:atZ}){
    if(id&&stations[id])go(id);
    else goal={x:THREE.MathUtils.clamp(atX,-5.3,5.3),z:THREE.MathUtils.clamp(atZ,-.85,2.98)};
  }
  function build(){
    room=document.createElement('div');room.id='quarryModal';room.className='hidden';room.setAttribute('role','dialog');room.setAttribute('aria-label','Starfall assay drift');room.setAttribute('aria-modal','true');
    room.innerHTML='<div class="roomView" aria-label="Mine aisle, sample seam, shift board and daylight exit"></div><section class="roomHud"><header><div class="roomTitle"><h2>Starfall assay drift</h2><span>Level 1 · Inspection gallery</span></div><button class="foldRoom" aria-label="Hide controls">−</button><button id="quarryExit">Return to quarry</button></header><nav aria-label="Mine stations"><button data-mining="seam">Tap sample seam</button><button data-mining="board">Read shift board</button></nav><div class="roomDock" id="quarryNote" role="status"></div></section>';
    document.body.append(room);district.bind(room.querySelector('.roomView'));bindRoomFold(room);
    for(const b of room.querySelectorAll('[data-mining]'))b.onclick=()=>go(b.dataset.mining);
    byId('quarryExit').onclick=leave;
  }
  function enter(){
    if(hasDialog()||open||mailFlight||activeCast)return;
    if(!room)build();open=true;held.clear();x=0;z=2.55;facing=1;goal=null;moving=false;
    showRoomHud(room);openModal(room.id);takeClock(room.querySelector('header'),leave);
    district.enter('drift',{},interact);say('Follow the rails. Tap the rock sample or read the shift board; the lit threshold leads outside.');
    playSfx('chest');district.step(0,x,z,facing,false,null);byId('quarryExit').focus({preventScroll:true});
  }
  function leave(){
    if(!open)return;open=false;goal=null;held.clear();moving=false;
    district.dispose();putClockBack();closeModal(room.id);playSfx('footstep','stone');byId('webglCanvas').focus({preventScroll:true});
  }
  const direction={KeyA:[-1,0],KeyD:[1,0],KeyW:[0,-1],KeyS:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  window.addEventListener('keydown',e=>{
    if(!open||e.altKey||e.metaKey||e.ctrlKey)return;
    e.stopImmediatePropagation();
    if(e.code==='Escape'){e.preventDefault();leave();return;}
    if(e.code in direction){e.preventDefault();held.add(e.code);goal=null;}
    else if(e.code==='KeyH'&&!e.repeat)room.querySelector('.foldRoom').click();
    else if(e.code==='Tab'){
      const buttons=[...room.querySelectorAll('button')].filter(b=>b.offsetWidth);
      const i=buttons.indexOf(document.activeElement);
      e.preventDefault();buttons[(Math.max(0,i)+(e.shiftKey?-1:1)+buttons.length)%buttons.length].focus();
    }else if((e.code==='KeyE'||e.code==='Space')&&!e.repeat){
      e.preventDefault();
      const id=Object.keys(stations).sort((a,b)=>Math.hypot(x-stations[a].x,z-stations[a].z)-Math.hypot(x-stations[b].x,z-stations[b].z))[0];
      if(Math.hypot(x-stations[id].x,z-stations[id].z)<2)visit(id);else say('Walk closer to the board, sample or lit exit.');
    }
  },true);
  window.addEventListener('keyup',e=>held.delete(e.code));window.addEventListener('blur',()=>held.clear());
  function tick(dt){
    let dx=0,dz=0;for(const k of held){dx+=direction[k][0];dz+=direction[k][1];}
    if(goal){dx=goal.x-x;dz=goal.z-z;}
    const dist=Math.hypot(dx,dz),step=dt*4.9,f=dist?(goal?Math.min(1,step/dist):step/dist):0;
    const nx=THREE.MathUtils.clamp(x+dx*f,-5.3,5.3),nz=THREE.MathUtils.clamp(z+dz*f,-.85,2.98),walk=Math.hypot(nx-x,nz-z);
    moving=walk>.001;if(dx)facing=Math.sign(dx);
    if(Math.floor(progress/.68)!==Math.floor((progress+walk)/.68))playSfx('footstep','stone');
    progress+=walk;x=nx;z=nz;
    if(goal&&dist<=step){const id=goal.id;goal=null;if(id)visit(id);if(!open)return;}
    district.step(dt,x,z,facing,moving,goal&&[goal.x,goal.z]);
  }
  return {markDoor,buildScene,enter,tick,get active(){return open},get moving(){return moving||!!goal}};
})();
