// Characters use the same generated artwork in the field, on the ferry and in Stories.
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

function villageTexture(canvas) {
  const tex=new THREE.CanvasTexture(canvas);
  tex.generateMipmaps=false;
  tex.minFilter=tex.magFilter=THREE.NearestFilter;
  return tex;
}
// Original voiced syllable grains and breath, synthesized while letters appear.
// No recorded audio, speech APIs, borrowed melodies or lookahead phrase.
const npcSpeech=(()=>{
  const voices={
    // Warm, lilting trader · bright, fast cook · low, clipped smith.
    mira:{pitch:292,cadence:[3,4,3,5,3,4],span:.075,gain:.138,breath:.20,color:1.0,
      harmonics:[1,.51,.29,.28,.11,.11,.04],curve:[.98,1.11,.95,1.04,.89,1.07]},
    pip:{pitch:441,cadence:[2,3,2,4,2,3],span:.052,gain:.122,breath:.14,color:1.27,
      harmonics:[1,.31,.60,.20,.33,.075,.11],curve:[1.08,.89,1.15,.96,1.03,.85]},
    flint:{pitch:151,cadence:[4,5,3,6,4,5],span:.086,gain:.151,breath:.30,color:.82,
      harmonics:[1,.74,.54,.48,.21,.31,.16,.05],curve:[.93,1.01,.88,1.04,.81,.96]}
  };
  const mouth=[[540,1480],[730,1170],[390,1900],[610,1630],[460,1100],[680,1360]];
  const waves=new WeakMap();
  let current=null;
  const letter=/[\p{L}\p{N}]/u;
  function dispose(phrase){
    phrase.bus?.disconnect();
    if(current===phrase)current=null;
  }
  function finish(){
    if(!current)return;
    current.done=true;
    if(!current.nodes.size)dispose(current);
  }
  function stop(){
    const s=current;current=null;
    if(!s)return;
    s.done=true;
    if(!s.nodes.size){dispose(s);return;}
    const now=s.ctx.currentTime, cut=document.hidden||!state.soundOn||s.ctx.state!=='running';
    if(cut)s.bus.disconnect();
    else {
      s.bus.gain.setValueAtTime(s.bus.gain.value,now);
      s.bus.gain.linearRampToValueAtTime(0,now+.008);
    }
    for(const src of s.nodes)try{src.stop(now+(cut?0:.008));}catch{}
  }
  function play(id){
    stop();
    if(!Object.hasOwn(voices,id)||!state.soundOn||document.hidden)return;
    const ctx=initFoleyEngine();
    if(!ctx||!ctx.createPeriodicWave)return;
    // First user click resumes Web Audio. The next visible syllable can sound,
    // but a still-suspended context must never queue the skipped ones.
    current={ctx,voice:voices[id],nodes:new Set(),bus:null,beat:0,left:0,pause:0,clause:0,done:false};
  }
  function syllable(s, char, still){
    const {voice:v,ctx}=s, i=s.beat++, j=(i+s.clause+(char.codePointAt(0)%3))%mouth.length;
    const [f1,f2]=mouth[j], skew=v.curve[(i+s.clause)%v.curve.length];
    const duration=still ? .145 : v.span*(.85+(i%4)*.09);
    const hz=v.pitch*skew;
    const t=ctx.currentTime+.003, end=t+duration;
    s.bus??=ctx.createGain();
    if(!s.nodes.size && !s.connected){s.bus.gain.value=v.gain;s.bus.connect(foleyMaster);s.connected=true;}
    let wave=waves.get(v);
    if(!wave){
      const imag=Float32Array.from([0,...v.harmonics]);
      wave=ctx.createPeriodicWave(new Float32Array(imag.length),imag);
      waves.set(v,wave);
    }
    const carrier=ctx.createOscillator(), air=ctx.createBufferSource();
    carrier.setPeriodicWave(wave);
    carrier.frequency.setValueAtTime(hz*(i%3===1?.94:1.04),t);
    carrier.frequency.exponentialRampToValueAtTime(hz*(j%2===0?1.10:.91),t+duration*.39);
    carrier.frequency.exponentialRampToValueAtTime(hz*(j%2===0?.94:.83),end);
    air.buffer=foleyNoiseBuf;
    const tone=ctx.createGain(), airGain=ctx.createGain();
    tone.gain.setValueAtTime(0,t);
    tone.gain.linearRampToValueAtTime(.87,t+.008);
    if(still){
      // A brief two-lobed utterance for instant/reduced-motion text. It has
      // one start and no pending syllable timer.
      tone.gain.linearRampToValueAtTime(.16,t+.061);
      tone.gain.linearRampToValueAtTime(.74,t+.088);
    } else tone.gain.linearRampToValueAtTime(.64,t+duration*.46);
    tone.gain.exponentialRampToValueAtTime(.001,end);
    const breathEnd=t+Math.min(.055,duration*.69);
    airGain.gain.setValueAtTime(0,t);
    airGain.gain.linearRampToValueAtTime(v.breath*(j%2?.65:1),t+.004);
    airGain.gain.exponentialRampToValueAtTime(.001,breathEnd);
    const channels=[];
    function color(source,into,type,hz0,q,level,hz1=hz0){
      const filter=ctx.createBiquadFilter(), mix=ctx.createGain();
      filter.type=type;filter.Q.value=q;mix.gain.value=level;
      filter.frequency.setValueAtTime(hz0,t);
      if(hz1!==hz0)filter.frequency.exponentialRampToValueAtTime(hz1,end);
      source.connect(filter).connect(mix).connect(into);
      channels.push(filter,mix);
    }
    color(carrier,tone,'lowpass',690*v.color,.52,.59);
    color(carrier,tone,'bandpass',f1*v.color,1.8,.49,f1*v.color*(j%2?.88:1.14));
    color(carrier,tone,'bandpass',f2*v.color,2.4,.35,f2*v.color*(j%2?1.10:.89));
    color(air,airGain,'bandpass',(860+210*j)*v.color,1.6,1);
    tone.connect(s.bus);airGain.connect(s.bus);
    for(const src of [carrier,air]){
      s.nodes.add(src);
      src.onended=()=>{
        src.disconnect();s.nodes.delete(src);
        if(!s.nodes.has(carrier)&&!s.nodes.has(air)){
          for(const node of [...channels,tone,airGain])node.disconnect();
        }
        if(s.done&&!s.nodes.size)dispose(s);
      };
    }
    carrier.start(t);carrier.stop(end+.003);
    air.start(t,(i*.127+j*.37)%1.7,breathEnd-t+.003);
  }
  function glyph(char,still=false){
    const s=current;
    if(!s||s.done||!state.soundOn||document.hidden)return;
    if(/[,.!?:;]/.test(char)){s.left=0;s.pause=char===','?2:3;s.clause++;return;}
    if(!letter.test(char))return;
    if(s.pause>0){s.pause--;return;}
    if(s.left>0){s.left--;return;}
    if(s.ctx.state!=='running')return;
    s.left=s.voice.cadence[s.beat%s.voice.cadence.length]-1;
    syllable(s,char,still);
  }
  return {play,glyph,finish,stop};
})();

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
      // Leave Flint's speaking position clear after the first letter. The
      // flowers stay at the forge, just behind its left corner instead of
      // intersecting the smith's billboard as the camera pitches overhead.
      const bloomX = cx===fx && side<0 ? px-.72 : px;
      const bloomZ = cx===fx && side<0 ? cz-.12 : cz+.39;
      blooms.push([bloomX,y+.2,bloomZ,.41,.4,.43,0xb0523c],
        [bloomX,y+.4,bloomZ,.48,.1,.48,0xff9764]);
      for(let i=-1;i<=1;i++){
        const h=y+.65+.15*Math.cos(i*3);
        blooms.push([bloomX+.13*i,h-.12,bloomZ,.16,.21,.17,0x29805a],
          [bloomX+.14*i,h+.02,bloomZ,.18,.18,.18,[0xff6e8e,0xffeb89,0xf76042][i+1]]);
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
    SPRITE_TEX[id]=SPRITE_TEX[id+'Idle'];
    villagePortraits[id]=ASSETS[id+'Idle'];
    const {group,sprite,mat}=makeFootBillboard(id,1.57,1.57);
    // A mid-body depth anchor keeps an overhead view from drawing terrain
    // or the workstation through the actor. Never disable depth testing.
    if(id==='mira' || id==='flint') {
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
    villageActors.push({node,marker});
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
    node.mat.map=SPRITE_TEX[node.villagerId+(waving?'Work':'Idle')];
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
