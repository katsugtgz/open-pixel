// One illustrated sprite strip per neighbour. The portrait and the walking-world
// billboard use the same drawing, so even at 1× the hat and clothes match.
const villagePeople = [
  {id:'mira', label:'Mira · Trader', x:-7.44, z:-4.94},
  {id:'pip', label:'Pip · Cook', x:23.85, z:-.2},
  {id:'flint', label:'Flint · Smith', x:-13.95, z:-15.6}
];
const villagePortraits = {};
const villageActors = [];
const marketUpgrades = [];
let skywhale;
function villagerPortrait(id) { return villagePortraits[id]; }

function drawNeighbour(id, frame) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const g = canvas.getContext('2d');
  const rect = (x,y,w,h,c) => {
    g.fillStyle = '#'+c;
    g.fillRect(x,y,w,h);
  };
  const oval = (x,y,w,h,c,cut=1) => {
    rect(x,y+cut,w,h-2*cut,c);
    for(let i=1; i<=cut; i++) {
      rect(x+i,y+cut-i,w-2*i,1,c);
      rect(x+i,y+h-cut+i-1,w-2*i,1,c);
    }
  };
  const ink='352335', white='fff9dc', butter='ffda66', gold='e79032';
  const mira=id==='mira', pip=id==='pip';
  const [skin,shadow,shine,hair,light,suit,lapel] = mira ?
    ['df895b','a54840','ffc17d','542846','904569','117374','51d9ba'] : pip ?
    ['ffcf93','d68160','ffe6b3','b43d2e','f97938','b73b42','ff7954'] :
    ['b2684b','753942','e09361','574254','bfa29b','314667','6785a0'];
  const wave = frame===2 || frame===3;
  // Boots, jacket and work apron.
  for (const x of [13,21]) {
    rect(x,32,6,6,ink);
    rect(x+1,33,4,4,'664052');
    rect(x,34,6,1,'a66244');
    rect(x+1,36,2,1,'c78253');
  }
  oval(11,23,18,11,ink,2);
  oval(12,23,16,10,suit,2);
  rect(13,26,14,4,lapel);
  if(pip) {
    rect(15,26,10,7,white);
    rect(16,30,8,3,'e8b793');
    rect(17,30,6,2,'fff1d1');
    rect(14,25,2,5,white);
    rect(24,25,2,5,white);
  } else {
    rect(15,26,10,6,mira?gold:'834543');
    rect(16,27,8,3,mira?butter:'c16b43');
    rect(12,30,16,2,'603342');
    rect(18,30,4,2,butter);
    rect(19,30,2,1,gold);
    if(!mira) for(const x of [15,24]) rect(x,26,1,2,butter);
  }
  oval(9,25,5,7,suit);
  rect(10,25,2,4,lapel);
  oval(9,30,5,4,shadow);
  rect(10,30,4,2,skin);
  const handX = wave ? 32 : 27, handY=frame===3 ? 18 : wave ? 21 : 29;
  if(wave) {
    rect(27,25,6,4,suit);
    rect(30,handY+3,5,25-handY,suit);
    rect(31,handY+3,2,24-handY,lapel);
    rect(31,handY+3,4,1,white);
  } else oval(26,24,5,7,suit);
  oval(handX,handY,5,5,shadow);
  oval(handX,handY,4,4,skin);
  rect(handX+1,handY,2,1,shine);
  if (mira) {
    // Plait and gold clasps.
    for(let i=0;i<3;i++) {
      oval(7+i,17+4*i,6,5,hair);
      rect(8+i,18+i*4,3,2,light);
    }
    rect(10,29,3,1,butter);
  }
  if(pip) {
    // A buttered loaf held in the left hand.
    oval(5,25,9,6,'8b4539',2);
    oval(6,24,8,5,gold);
    rect(7,25,1,2,white); rect(10,25,1,2,white);
    rect(9,29,4,2,skin);
  }
  if (!mira && !pip) {
    // Hammer, with a silver striking face.
    rect(8,22,2,13,'753e34'); rect(9,24,1,10,gold);
    oval(4,20,10,6,'414058'); rect(5,21,8,2,'849eac');
    rect(4,21,2,4,'cce6e4'); rect(4,21,2,1,white);
    rect(8,29,4,3,shadow); rect(8,29,3,2,skin);
  }

  // Kerchief, ears and face.
  oval(13,22,14,5,mira?'aa3548':pip?'255552':'b33631');
  rect(15,24,10,2,mira?'ff7760':pip?'50b883':'f26b35');
  oval(9,8,22,14,hair,3);
  oval(10,15,20,6,shadow,2);
  rect(10,16,20,2,skin);
  oval(12,10,16,15,shadow,3);
  oval(13,11,14,13,skin,3);
  rect(14,14,12,5,shine);
  rect(13,18,14,4,skin);
  for(const x of [15,23]) {
    rect(x-1,14,4,1,hair);
    if(frame===1) rect(x-1,18,4,1,ink);
    else {
      rect(x,16,2,4,ink); rect(x-1,16,3,1,ink); rect(x,16,1,1,white);
    }
    rect(x-1,20,3,1,pip?'f5896e':shadow);
  }
  rect(19,19,2,1,shadow);
  rect(18,21,4,1,ink);
  if(wave) rect(19,22,2,1,white);
  if (mira) {
    // Teal turban, gold coin hoop and a sun pin.
    oval(8,4,23,10,'174752',3);
    oval(9,3,21,9,suit,3);
    oval(11,2,15,5,lapel,2);
    rect(14,3,9,1,'b1f4cf'); rect(14,6,8,1,'25a79f');
    for(let i=0;i<5;i++) {
      rect(10+i*2,8+i,3,2,lapel);
      rect(19+i*2,12-i,3,2,lapel);
    }
    for(const x of [10,27]) {
      oval(x,18,3,4,butter); rect(x+1,19,1,2,hair);
    }
    oval(8,7,6,6,gold);
    rect(10,6,2,8,butter); rect(7,9,8,2,butter);
    rect(10,9,2,2,white);
    rect(19,13,2,2,gold);
  } else if(pip) {
    // Flour-dusted curls and a three-lobed toque.
    for (const x of [10,14,18,23,27]) {
      oval(x-1,10,5,x===10||x===27 ? 6 : 4,light);
      rect(x,11,3,1,'ffad4d');
    }
    oval(8,4,24,7,'d98d69',2);
    for(const x of [8,15,22]) {
      const h=x===15?2:4;
      oval(x,h,10,7,'ffdfae',2);
      oval(x+1,h,8,6,white,2);
    }
    rect(11,8,18,4,'e8bb95');
    rect(12,8,16,3,white);
    rect(14,9,1,2,'ffdda0'); rect(26,9,1,2,'ffdda0');
    rect(17,20,1,1,shadow); rect(22,20,1,1,shadow);
  } else {
    // Coal beard, brushed silver quiff and skyglass goggles.
    oval(12,19,16,7,hair,2); oval(14,22,12,5,hair,2);
    oval(16,19,8,4,skin); rect(18,21,4,1,ink);
    rect(15,22,1,2,light); rect(23,23,1,2,light);
    oval(9,5,22,8,hair,3); oval(10,4,18,6,light,2);
    rect(14,3,10,3,light); rect(16,2,6,1,light);
    rect(11,5,8,2,'f2ddc0'); rect(18,3,3,1,'f2ddc0');
    rect(9,10,22,3,ink);
    for(const x of [12,21]){
      oval(x,8,7,6,gold); rect(x+1,9,5,4,'264258');
      rect(x+2,9,4,3,'4bd4db'); rect(x+2,9,2,2,white);
    }
  }
  // Single pixel keyline stays readable on grass and in the portrait panel.
  const outlined=canvas.cloneNode();
  const o=outlined.getContext('2d');
  for(const [x,y] of [[1,0],[-1,0],[0,-1],[0,1]]) o.drawImage(canvas,x,y);
  o.globalCompositeOperation='source-in';
  o.fillStyle='#271d35'; o.fillRect(0,0,40,40);
  o.globalCompositeOperation='source-over'; o.drawImage(canvas,0,0);
  return outlined;
}

function villageTexture(canvas) {
  const tex=new THREE.CanvasTexture(canvas);
  tex.generateMipmaps=false;
  tex.minFilter=tex.magFilter=THREE.NearestFilter;
  return tex;
}
function neighbourStrip(id) {
  const atlas=document.createElement('canvas');
  atlas.width=160; atlas.height=40;
  const portrait=document.createElement('canvas');
  portrait.width=portrait.height=32;
  const idle=drawNeighbour(id,0);
  portrait.getContext('2d').drawImage(idle,-4,0);
  villagePortraits[id]=portrait.toDataURL('image/png');
  for(let i=0;i<4;i++) atlas.getContext('2d').drawImage(i?drawNeighbour(id,i):idle,40*i,0);
  const strip=villageTexture(atlas);
  strip.repeat.x=.25;
  return strip;
}

// Small world-space speech markers are part of the same clickable hitbox.
function chatMarker() {
  const canvas=document.createElement('canvas');
  canvas.width=20; canvas.height=16;
  const g=canvas.getContext('2d');
  g.fillStyle='#302235';
  g.fillRect(2,0,16,13); g.fillRect(0,2,20,9);
  g.fillRect(5,13,5,2); g.fillRect(5,15,3,1);
  g.fillStyle='#fffae1';
  g.fillRect(3,1,14,11); g.fillRect(1,3,18,7); g.fillRect(2,2,16,9);
  g.fillRect(6,11,3,3);
  g.fillStyle='#713147';
  for(const x of [4,9,14]) g.fillRect(x,5,2,3);
  return villageTexture(canvas);
}

function buildMarket() {
  const stall=[], blooms=[], festival=[];
  const cocoa=0x632e26, oak=0xb96435, straw=0xffebba, gold=0xffb531;
  // The orchard already has a red awning. Give the farm a matching kiosk,
  // with a shallower counter against the fence to leave the plots clear.
  const x=-7.44, z=-5.72;
  SOLID_OBSTACLES.push([x-1.04,x+1.04,z-.36,z+.36]);
  stall.push([x,.82,z,2,.64,.6,oak],[x,1.14,z,2.09,.12,.7,cocoa]);
  for(const side of [-1,1]){
    stall.push([x+side*.94,1.44,z,.12,1.89,.12,cocoa],
      [x+side*.94,2.52,z,.19,.21,.19,gold]);
    for(let i=0;i<2;i++) for(let j=0;j<2;j++){
      const a=x+side*(.43+i*.22), b=z-.12+.24*j;
      stall.push([a,1.29,b,.21,.2,.21,side<0?0xe9484c:0xffad23],
        [a+.04,1.42,b,.12,.07,.09,0x457a38]);
    }
  }
  for(let i=-3;i<=3;i++){
    const a=x+i*.31, c=i%2 ? 0x138c89:straw;
    stall.push([a,2.42,z-.11,.31,.14,.8,c],[a,2.31,z+.38,.31,.16,.33,c],
      [a,2.16,z+.49,.3,.16,.12,c],[a,.81,z+.31,.26,.39,.05,0xe79846]);
  }

  // A forge with a hot metal grate and a stepped stone chimney.
  const fx=-13.05, fz=-16.55, iron=0x323551, steel=0x616580;
  SOLID_OBSTACLES.push([fx-.6,fx+.6,fz-.5,fz+.5]);
  stall.push([fx,1,fz,1.36,.5,1.1,iron],[fx,1.49,fz,1.16,.62,.99,steel],
    [fx,1.91,fz,1.36,.24,1.15,iron],[fx,2.13,fz,1,.26,.85,steel],
    [fx,2.57,fz,.63,.7,.64,iron],[fx,2.98,fz,.8,.19,.78,steel],
    [fx,1.5,fz+.51,.84,.58,.06,0xa73030],[fx,1.42,fz+.55,.74,.4,.06,0xff7425],
    [fx,1.38,fz+.59,.65,.23,.05,0xffdf65]);
  for(let j=-2;j<=2;j++) stall.push([fx+j*.17,1.39,fz+.63,.05,.37,.05,iron]);
  for(const side of [-1,1]) {
    stall.push([fx+side*.53,1.92,fz+.58,.1,.09,.04,gold],
      [fx+side*.26,2.58,fz+.33,.06,.7,.04,0xa97951]);
  }
  for(const [cx,cz,y,r] of [[x,z,.5,1.12],[23.85,-2,.5,1.55],[fx,fz,.75,.82]]) {
    for(const side of [-1,1]){
      const px=cx+side*r;
      blooms.push([px,y+.2,cz+.39,.41,.4,.43,0xb0523c],
        [px,y+.4,cz+.39,.48,.1,.48,0xff9764]);
      for(let i=-1;i<=1;i++){
        const h=y+.65+.15*Math.cos(i*3);
        blooms.push([px+.13*i,h-.12,cz+.39,.16,.21,.17,0x29805a],
          [px+.14*i,h+.02,cz+.39,.18,.18,.18,[0xff6e8e,0xffeb89,0xf76042][i+1]]);
      }
      festival.push([px,y+1.95,cz,.07,3.9,.07,cocoa],
        [px,y+3.94,cz,.18,.17,.18,gold],[px,y+3.36,cz,.44,.52,.44,0xff6950],
        [px,y+3.36,cz,.46,.22,.46,0xffe781],[px,y+3.04,cz,.28,.12,.28,gold]);
    }
    for(let i=1;i<10;i++){
      const px=cx+r*(i/5-1), h=y+3.82-.32*Math.sin(i*Math.PI/10);
      festival.push([px,h,cz,r*.22,.065,.06,cocoa]);
      if(i%2) {
        const c=[0xf32758,0xffb623,0x49b8c7][i%3];
        festival.push([px,h-.15,cz,r*.29,.23,.06,c],[px,h-.31,cz,r*.14,.13,.06,c]);
      }
    }
  }
  blockBatch(islandGroup,stall);
  for(const [rep,blocks] of [[1,blooms],[3,festival]]) {
    const group=new THREE.Group();
    group.visible=false;
    blockBatch(group,blocks);
    islandGroup.add(group);
    marketUpgrades.push({rep,group});
  }
}

// The final village reward is a flying mail ship. Its tail and paired fins
// each turn on a hinge, independently from the floating hull and tiny gondola.
function launchSkywhale() {
  const group=new THREE.Group();
  const body=[], flukes=[];
  const indigo=0x264576, blue=0x2088bd, ice=0x59d8df, cream=0xfff4cc, gold=0xffa733;
  // Curved bands of the envelope, from the bow to the tail.
  for(const [x,w,h,d,y] of [[2.3,.52,1.08,1.68,0],[1.7,.7,1.7,2.12,.1],
    [.8,1.13,2.1,2.36,.14],[-.26,1,2,2.2,.18],[-1.15,.8,1.56,1.8,.24],
    [-1.85,.6,1.14,1.38,.2],[-2.42,.57,.85,1.1,.19]]) {
    body.push([x,y,0,w,h*.64,d,blue],[x,y+h*.38,0,w,h*.2,d*.83,ice],
      [x,y-h*.34,0,w,h*.14,d*.98,indigo],[x,y-h*.45,0,w,h*.2,d*.84,cream]);
  }
  body.push([.3,1.26,0,.54,.27,.41,blue],[-.1,1.47,0,.55,.28,.27,indigo],
    [1.38,-1.12,0,.1,1.39,.1,gold],[-1,-1.12,0,.1,1.39,.1,gold],
    [.19,-1.81,0,2.82,.25,1.01,gold],[.19,-2.09,0,2.5,.45,.92,0x923e34],
    [.19,-2.36,0,2,.17,.74,0x622c36]);
  // Brass cinches, skylights and a brass mail insignia on each side.
  for(const x of [-1.32,1.28]){
    const h=x<0?.97:1.14;
    body.push([x,.15,0,.09,h*1.55,2*h,gold], [x,h+.065,0,.095,.1,1.56*h,gold]);
  }
  const fins=[];
  for(const side of [-1,1]){
    body.push([1.74,.12,1.08*side,.36,.4,.08,indigo],
      [1.81,.2,1.14*side,.12,.14,.04,cream],[2.37,-.16,.84*side,.41,.1,.05,indigo]);
    body.push([.77,.35,1.2*side,.4,.05,.08,cream],[.77,.35,1.2*side,.08,.39,.08,cream],
      [-.15,.57,1.12*side,.2,.08,.08,cream],[-.15,.57,1.12*side,.08,.2,.08,cream]);
    for(let i=0;i<4;i++) {
      body.push([-.61+.53*i,-2.08,.47*side,.29,.24,.07,0xffdd67]);
      flukes.push([-.32-i*.25,.17*i,side*(.19+i*.34),.7,.36,.54,i===3?gold:blue]);
    }
    const fin=new THREE.Group();
    fin.position.set(.24,.02,1.08*side);
    blockBatch(fin,[[-.22,0,.32*side,.8,.27,.76,indigo],[-.67,0,.89*side,.71,.23,.65,blue],
      [-1.08,0,1.23*side,.48,.19,.39,ice]]);
    group.add(fin);
    fins.push(fin);
  }
  blockBatch(group,body);
  const tail=new THREE.Group();
  tail.position.set(-2.54,.18,0);
  blockBatch(tail,flukes);
  group.add(tail);
  islandGroup.add(group);
  // One recycled spray of pixel stars escapes the blowhole.
  const spray=new THREE.InstancedMesh(unitBox,new THREE.MeshBasicMaterial(),16);
  for(let i=0;i<spray.count;i++) spray.setColorAt(i,new THREE.Color([0xffffe1,0x98edfa,0xffd466][i%3]));
  group.add(spray);
  return {group,tail,fins,spray,dummy:new THREE.Object3D(),age:0};
}

function initVillagers() {
  if(villageActors.length) return;
  const bubble=chatMarker();
  const hitGeo=new THREE.BoxGeometry(1.02,2.04,.78);
  const hitMat=new THREE.MeshBasicMaterial({visible:false});
  for(const {id,label,x,z} of villagePeople) {
    SPRITE_TEX[id]=neighbourStrip(id);
    const {group,sprite,mat}=makeFootBillboard(id,1.57,1.57);
    // Mid-body sprite origin stops the countertop occluding Mira's face
    // when the player zooms into the overhead farm view.
    if(id==='mira') {
      sprite.position.y=.81;
      sprite.center.y=.5;
    }
    placeFootGroup(group,x,z);
    islandGroup.add(group);
    const node={type:'villager',villagerId:id,label,x,z,group,sprite,mat,ready:true};
    const hit=new THREE.Mesh(hitGeo,hitMat);
    hit.position.y=1.02;
    hit.userData={kind:'node',node};
    const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:bubble,alphaTest:.2}));
    marker.scale.set(.63,.5,1);
    marker.position.y=1.95;
    group.add(hit,marker);
    interactables.push(hit);
    worldNodes.push(node);
    villageActors.push({node,marker,frame:0});
  }
  buildMarket();
}

function tickVillagers(t,dt) {
  const rep=state.village?.rep || 0;
  for(const {group,rep:threshold} of marketUpgrades) group.visible=rep>=threshold;
  villageActors.forEach((actor,i)=>{
    const {node,marker}=actor;
    const s=t+2.5*i, pulse=Math.sin(s*2.7);
    const nearby=(farmerObj.x-node.x)**2 + (farmerObj.z-node.z)**2 < 6;
    const waving=(s%(nearby?3.5:9))<1.2;
    const frame=waving?2+Math.floor(s*5)%2:s%4.1<.15?1:0;
    if(frame!==actor.frame) {
      actor.frame=frame;
      node.mat.map.offset.x=frame*.25;
    }
    node.sprite.scale.y=1.57+.028*pulse;
    node.mat.rotation=waving?.048*Math.sin(s*5):0;
    marker.position.y=1.94+.063*Math.sin(s*3);
  });
  if(rep>=6 && !skywhale) skywhale=launchSkywhale();
  if(!skywhale) return;
  const {group,tail,fins,spray,dummy}=skywhale;
  group.visible=rep>=6;
  if(!group.visible) return;
  skywhale.age+=dt;
  const a=skywhale.age*.12;
  group.position.set(-.85+3.12*Math.sin(a),6.1+.33*Math.sin(t*.77),-6.6+.74*Math.cos(a));
  group.rotation.y=-.18+.24*Math.sin(a);
  group.rotation.z=.053*Math.sin(t*.94);
  tail.rotation.z=.29*Math.sin(t*1.8);
  fins[0].rotation.x=.44+.4*Math.sin(t*1.8-.55);
  fins[1].rotation.x=-fins[0].rotation.x;
  for(let i=0;i<spray.count;i++){
    const q=(skywhale.age*.57+i/spray.count)%1;
    dummy.position.set(-.13-q*(i%2?2.64:-1.53),1.54+q*(4.8-q*5.62),.66*q*Math.sin(i*1.7));
    dummy.scale.setScalar(.154*Math.sin(q*Math.PI));
    dummy.rotation.z=1.37*i+q*6;
    dummy.updateMatrix();
    spray.setMatrixAt(i,dummy.matrix);
  }
  spray.instanceMatrix.needsUpdate=true;
}

// Skywhale mail routes open after the sixth letter. The pilot can carry you
// to any landing, including home. The farm itself stays live during a trip.
const mailStops={
  iso:['Home farm',-3,1.8],quarry:['Starfall Quarry',-16,-12],
  orchard:['Amber Orchard',22,1],bay:['Tidewatch Bay',22,16]
};
let mailFlight=null;
function startMailFlight(key){
  if(!skywhale || mailFlight || state.village.rep<6 || !Object.hasOwn(mailStops,key))return;
  if(farmerObj.walking || farmerObj.acting || state.remotionOpen || state.engineOpen || state.pendingPlacement){
    byId('marketNote').textContent='Finish your current action or close the studio before boarding.';
    return;
  }
  const [name,x,z]=mailStops[key];
  if(!isWalkable(x,z))return;
  closeModal('villageModal');
  byId('flightName').textContent='Skywhale  ·  '+name;
  openModal('flightModal');
  byId('landNow').focus();
  gsap.killTweensOf(camState);
  const f=farmerObj;
  mailFlight={key,x,z,fromX:f.x,fromZ:f.z,elapsed:0,cam:{...camState}};
  f.group.visible=false;
  if(!skywhale.passenger){
    const passenger=new THREE.Sprite(new THREE.SpriteMaterial({map:SPRITE_TEX.farmerHappy,transparent:true,alphaTest:.1}));
    passenger.center.set(.5,.02);
    passenger.position.set(.79,1.14,.22);
    passenger.scale.set(1.21,1.21,1);
    skywhale.group.add(passenger);
    skywhale.passenger=passenger;
  }
  skywhale.passenger.visible=true;
  playSfx('flight');
}
function tickMailFlight(dt){
  const f=mailFlight;
  if(!f)return;
  f.elapsed+=dt;
  const u=Math.min(1,f.elapsed/5);
  const a=u*u*(3-2*u), blend=Math.min(1,u*5);
  const x=f.fromX+(f.x-f.fromX)*a, z=f.fromZ+(f.z-f.fromZ)*a;
  const y=5.6+Math.sin(Math.PI*u)*7;
  const ship=skywhale.group;
  ship.position.set(x,y,z);
  ship.rotation.y=-Math.atan2(f.z-f.fromZ,f.x-f.fromX);
  ship.rotation.z=.12*Math.cos(Math.PI*u);
  const cameraPose={targetX:x,targetY:y-1.35,targetZ:z,azimuth:.15,polar:1.02,distance:15.25};
  for(const k in cameraPose)camState[k]=f.cam[k]+(cameraPose[k]-f.cam[k])*blend;
  updateCameraFromState();
  if(u>=1)landMailFlight();
}
function landMailFlight(){
  if(!mailFlight)return;
  const {key,x,z}=mailFlight;
  mailFlight=null;
  farmerObj.group.visible=true;
  skywhale.passenger.visible=false;
  closeModal('flightModal');
  walkFarmerSmart(x,z,'farmerHappy',null,true);
  document.querySelector('[data-cam="'+key+'"]').click();
  spawnPooledBurst(x,getTerrainHeight(x,z)+.9,z,0xffcc74,14);
  playSfx('quest_claim');
}
