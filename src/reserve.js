// Cloudroot is a separate, reachable expedition region in the same world renderer.
// Positions are permanent: collection, VFX, currency, timers and quests use the
// base-game handlers. The reserve never creates a second copy of the inventory.
const cloudroot = (() => {
  const isles=[
    {key:'grove',x:38,z:0,y:.5,grass:0x6e954f,stone:0x6c5e4a,path:0xbba779},
    {key:'glade',x:52,z:0,y:.5,grass:0x8b985a,stone:0x775c55,path:0xcdb282},
    {key:'ridge',x:66,z:0,y:.5,grass:0x867b69,stone:0x615c59,path:0xc59d74}
  ];
  const bridges=[{x:45,z:0,length:2.8,east:true,y:.5},{x:59,z:0,length:2.8,east:true,y:.5}];
  const stops={grove:[38,1.45],glade:[51.7,.75],ridge:[66,1.45],dock:[50.8,4.25]};
  // Keep the lift beyond the farm's near-left corner: neither its sign nor hitbox
  // should steal a tap intended for the soil when seen from the Farm camera.
  const home=[-9.35,2.7], dock=[52,3.8];
  const homeLanding=[-9.61,3.58];
  const reserveX={min:31,max:73};
  const freeCameraX={min:-29,max:reserveX.max};
  const inWorld=x=>x>=reserveX.min&&x<=reserveX.max;
  const inside=()=>inWorld(farmerObj.x);
  // Free Cam can survey both regions; this never changes the farmer's region.
  const cameraX=()=>freeCameraX;
  const isTerrain=origin=>isles.includes(origin)||bridges.includes(origin);
  const title='Cloudroot Reserve';
  const destination=(key)=>({grove:'Timber Grove',glade:'Honeycap Glade',ridge:'Prism Ridge',dock:'Skyhaven lift'})[key];
  let nav, accessibleBoard, homePort, curtain;
  let liftCrossing=false, liftTransition=null;
  const transitioning=()=>liftCrossing;
  function offerBoard(offer){if(accessibleBoard)accessibleBoard.hidden=!offer||inside();}
  const frame=(x,z,distance,azimuth)=>({targetX:x,targetY:.85,targetZ:z,azimuth,polar:.92,distance});
  const focus=(x,z,dist=11.9,azimuth=.18)=>{
    gsap.killTweensOf(camState);
    Object.assign(camState,frame(x,z,dist,azimuth));
    updateCameraFromState();
  };
  function view(){
    if (!nav)return;
    nav.hidden=!inside();offerBoard(false);
    if (!inside())nav.open=false;
    byId('activeCamLabel').textContent=inside()?title:'Trailhead';
    for(const b of document.querySelectorAll('.cam-preset-btn'))b.classList.remove('active-tool');
  }
  function enter(node){
    if(liftCrossing||hasDialog()||activeCast||mailFlight||state.pendingPlacement||inWorld(node.x)!==inside())return;
    const outward=!inside();
    const [x,z]=outward?[50.8,4.45]:homeLanding;
    if(!isWalkable(x,z))return;
    const azimuth=outward?.18:-1.25; // At Home, look across the lift, not through the oak.
    const landing=frame(x,z,11.9,azimuth);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    pendingPlots.length=0;queuedWalk=null;clearMovement();resourceHover=resourceFocus=null;
    function land(){
      walkFarmerSmart(x,z,'farmerIdle',()=>{
        view();
        // Cut only while the old scene is covered, then ease the new frame locally.
        Object.assign(camState,reduced?landing:frame(x+.65,z-.55,14.7,azimuth));
        updateCameraFromState();
        targetHint(null);playSfx('chest');updateHud();
        showToast(outward?'Cloudroot Reserve · Timber west, ore east. Follow the signposts.':'Home again · Your gathered materials are in your inventory.',outward?'woodLog':'crestEmblem');
      },true);
    }
    gsap.killTweensOf(camState);
    if(reduced){land();return;}
    liftCrossing=true;
    curtain.style.opacity='0';
    curtain.hidden=false;
    liftTransition={land,landing,from:frame(x+.65,z-.55,14.7,azimuth),startDistance:camState.distance,
      phase:'cover',elapsed:0,lastFrame:null};
  }
  function tickLift(now){
    if(!liftTransition)return;
    const t=liftTransition;
    const elapsed=t.lastFrame===null?0:Math.max(0,now-t.lastFrame);
    t.lastFrame=now;
    if(t.phase==='land'){
      // The first destination draw may compile/upload new scenery. Keep it
      // covered, then begin the visible ease on the next world draw.
      t.land();
      t.phase='reveal';t.elapsed=0;t.nextPose=.25;
      return;
    }
    if(t.phase==='cover'){
      t.elapsed+=Math.min(90,elapsed);
      const p=Math.min(1,t.elapsed/140);
      curtain.style.opacity=String((1-Math.cos(Math.PI*p))/2);
      camState.distance=t.startDistance+(Math.min(82,t.startDistance+.75)-t.startDistance)*p*p;
      updateCameraFromState();
      if(p===1)t.phase='land';
      return;
    }
    // Aim for a 450ms ease at normal frame rates. On a slow renderer,
    // present each quarter-progress pose before settling, instead of either
    // skipping the sweep or stretching a fixed timestep over too many draws.
    const progress=Math.min(t.nextPose,(t.elapsed+elapsed)/450);
    // Do not repay unused time from a stalled draw by rushing through the
    // remaining poses if the renderer recovers its normal cadence.
    t.elapsed=progress*450;
    if(progress===t.nextPose)t.nextPose=Math.min(1,t.nextPose+.25);
    const ease=1-(1-progress)**2;
    for(const key of Object.keys(t.landing))camState[key]=t.from[key]+(t.landing[key]-t.from[key])*ease;
    updateCameraFromState();
    curtain.style.opacity=String((1+Math.cos(Math.PI*Math.min(1,progress*450/310)))/2);
    if(progress===1){
      curtain.hidden=true;
      clearMovement();
      liftCrossing=false;liftTransition=null;
    }
  }
  function approachFromHome(){
    if(!liftCrossing&&homePort&&!inside()&&!hasDialog()&&!state.pendingPlacement&&!activeCast&&!mailFlight&&
        !journey.active&&!cottageRoom.active&&!quarryRoom.active&&!district.current){
      interactWithNode(homePort);
    }
  }
  function ui(){
    curtain=document.createElement('div');curtain.id='cloudrootLiftCurtain';curtain.hidden=true;
    curtain.setAttribute('aria-hidden','true');document.body.appendChild(curtain);
    nav=document.createElement('details');nav.id='reserveNav';nav.hidden=true;
    nav.innerHTML='<summary>Cloudroot trail map</summary><nav aria-label="Walk the Cloudroot trails">'+
      Object.keys(stops).map(key=>'<button type="button" data-reserve-way="'+key+'">'+destination(key)+'</button>').join('')+
      '</nav><small>Walk to a clearing. Tap its resources to gather. Use the lift at the landing to return.</small>';
    document.body.appendChild(nav);
    accessibleBoard=document.createElement('button');
    accessibleBoard.id='boardCloudroot';accessibleBoard.hidden=true;accessibleBoard.type='button';
    accessibleBoard.textContent='Walk to lift & board';
    accessibleBoard.onclick=approachFromHome;
    document.body.appendChild(accessibleBoard);
    nav.addEventListener('click',e=>{
      const key=e.target.closest('button')?.dataset.reserveWay;if(!Object.hasOwn(stops,key)||!inside()||hasDialog())return;
      nav.open=false;
      const [x,z]=stops[key];
      focus(farmerObj.x,farmerObj.z);
      walkFarmerSmart(x,z,'farmerIdle',()=>{focus(x,z);showToast(destination(key),'farmerWalk',true);});
    });
  }
  function save(){
    const hp={};
    for(const node of [...choppableTrees,...oreNodes])if(node.reserveId&&node.hp!==node.maxHp)hp[node.reserveId]=node.hp;
    const position=inside()?[farmerObj.x,farmerObj.z]:null;
    return {hp,position};
  }
  function valid(data){
    if(!data||typeof data!=='object'||!data.hp||typeof data.hp!=='object'||Array.isArray(data.hp))return false;
    if(!Object.entries(data.hp).every(([key,hp])=>/^(oak|vein)-[123]$/.test(key)&&Number.isInteger(hp)&&hp>=0&&hp<=(key.startsWith('oak')?3:2)))return false;
    const p=data.position;return p===null||(Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&inWorld(p[0])&&isWalkable(p[0],p[1]));
  }
  function restore(data){
    if(!data||!valid(data)||!data.position)return;
    const [x,z]=data.position;
    Object.assign(farmerObj,{x,z,lastStepX:x,lastStepZ:z});placeFootGroup(farmerObj.group,x,z);
    view();focus(x,z);
  }
  // Each sign is a pixel-painted direction marker, not a reward button.
  function sign(group,x,y,z,label,background='#28483d',scale=1){
    const c=document.createElement('canvas');c.width=256;c.height=48;
    const g=c.getContext('2d');
    g.fillStyle='#392d27';g.fillRect(0,0,256,48);g.fillStyle=background;g.fillRect(3,3,250,42);
    g.strokeStyle='#e6c68d';g.lineWidth=2;g.strokeRect(6,6,244,36);
    g.font='bold 23px monospace';g.fillStyle='#fff1c5';g.textAlign='center';g.textBaseline='middle';g.fillText(label,128,25);
    const t=new THREE.CanvasTexture(c);t.magFilter=t.minFilter=THREE.NearestFilter;t.generateMipmaps=false;
    const plate=new THREE.Sprite(new THREE.SpriteMaterial({map:t,alphaTest:.1}));
    plate.position.set(x,y,z);plate.scale.set(2.31*scale,.44*scale,1);group.add(plate);
  }
  function port(group,x,z,atHome){
    const y=getTerrainHeight(x,z);
    const bronze=0xac7742,dark=0x514137;
    const part=(rx,ry,rz,w,h,d,col)=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshLambertMaterial({color:col}));
      m.position.set(x+rx,y+ry,z+rz);group.add(m);
    };
    for(let i=0;i<7;i++)part((i-3)*.24,.065,0,.22,.13,1.12,i%2?0xa47c51:0xc19869);
    for(const s of [-1,1]){
      part(s*.75,.78,-.36,.11,1.53,.14,dark);part(s*.75,1.48,-.36,.23,.19,.24,bronze);
      part(s*.56,.39,-.28,.065,.65,.07,0xcaa56e);
    }
    part(0,1.44,-.36,1.62,.16,.2,dark);
    part(0,.37,-.30,1.16,.32,.37,0xc59752);
    part(0,.60,-.44,1.17,.27,.1,0x73968a);
    sign(group,x,y+1.78,z-.35,atHome?'CLOUDROOT LIFT':'HOME LIFT','#345348');
    const hit=new THREE.Mesh(new THREE.BoxGeometry(1.78,2.2,1.1),new THREE.MeshBasicMaterial({visible:false}));
    hit.position.set(x,y+1.1,z);group.add(hit);
    const node={x,z,type:'reserveGate',label:atHome?'Cloudroot Reserve · board trail lift':'Skyhaven · return home',ready:true,group};
    if(atHome)homePort=node;
    hit.userData={kind:'node',node};worldNodes.push(node);interactables.push(hit);
  }
  function build({islet,box,plant,group,solid,addWorldProp,addOreBoulder,addVoxelTree}){
    const wood=0x71533b, cream=0xedd6a0,bark=0x694637;
    function edge(x,z,col){
      box(x,.17,z,.085,.34,.09,bark);box(x,.34,z,.21,.11,.2,col);
    }
    // A physical pond is not a magic loot button: use the original cast, bite,
    // energy and reel actions, with the float placed in this island’s water.
    function pond(land,lagoon){
      const x=0,z=3.75;
      box(x,.065,z,2.65,.12,1.48,0x677d68);
      box(x,.14,z,2.42,.073,1.29,lagoon?0x428e89:0x43888d);
      box(x-.10,.186,z,1.93,.025,1.02,lagoon?0x367d78:0x386f7e);
      solid(x,z,2.36,1.23);
      for(let j=0;j<7;j++)box(x-.95+j*.30,.205,z+(j%3-1)*.30,.18+(j%2)*.11,.012,.032,0x9ec9ac);
      for(let j=0;j<6;j++)box(x-.78+j*.30,.10,z-.98,.26,.20,.53,j%2?0xb08a59:0x96764f);
      for(const side of [-1,1]){
        box(x+side*.84,.22,z-.80,.11,.48,.12,wood);
        for(let j=0;j<4;j++){
          const xx=x+side*(1.23+.07*(j%2)),zz=z-.51+j*.31,hh=.24+(j%3)*.11;
          box(xx,hh*.5+.13,zz,.045,hh,.07,0x577b52,0,side*.14);
          if(j%2)box(xx+.012,hh+.12,zz,.09,.12,.09,0xae8047);
        }
      }
      const nx=land.x-.43,nz=land.z+2.64;
      addWorldProp('fishing',nx,nz,.85,.85,{type:'fishing',label:lagoon?'Prism spring · Fish the lagoon':'Grove brook · Fish the creek',
        lagoon,castWater:[land.x,land.y+.23,land.z+z],castStand:[nx,nz-.18]});
    }
    for(const land of isles){
      islet(land);
      // One continuous route; distant materials require a walk across the bridges.
      box(0,.018,0,land.key==='glade'?11.96:10.6,.035,1.28,land.path);
      for(let j=0;j<16;j++){
        const xx=-4.65+j*.58, zz=(j%2?-1:1)*(.52+((j*17)%9)*.014);
        box(xx,.045,zz,.16,.036,.075,j%3?0xb49871:0x968264, .25*j);
      }
      if(land.key==='grove'){
        box(.6,.022,-1.52,1.36,.039,3.15,0x99885e);
        for(let i=0;i<23;i++){const n=i*7%13;plant(-4.4+(i%6)*.39,(i<12?-3.85:2.6)+n*.065,0x829c61+(i%3)*0x080706,.12);}
        for(let i=0;i<5;i++){box(3.4,.13+(i%2)*.21,-2.9+(i>>1)*.31,.92,.2,.22,wood,.13);box(2.94,.13+(i%2)*.21,-2.88+(i>>1)*.31,.04,.16,.165,cream);}
        for(let i=0;i<9;i++){
          const x=-4.8+(i%3)*.35,z=-2.9+(i%5)*.38;
          box(x,.09,z,.56,.16,.13,0x765d48,i*.35);
          box(x,.21,z,.46,.085,.12,0x97a76a,i*.35);
        }
        box(2.9,.51,-3.1,.13,1.02,.13,wood);pond(land,false);
        sign(group,land.x+2.9,1.45,-3.1,'TIMBER GROVE','#405440',.85);
        [[37,-1.7,.91],[34.6,1.95,.82],[39.35,-3.65,.98]].forEach(([x,z,sz],i)=>{addVoxelTree(x,z,sz).reserveId='oak-'+(i+1);});
      }else if(land.key==='glade'){
        box(0,.023,1.75,1.2,.04,3.6,land.path);
        for(let i=0;i<18;i++){const xx=2.35+(i%5)*.40,zz=-3.66+(i%4)*.43;plant(xx,zz,i%3?0xe8be59:0xf6e7bd,.20);}
        for(let i=0;i<9;i++)edge(-3.9+(i%3)*.29,-3.1+(i%4)*.33,0xb6b782);
        for(let i=0;i<4;i++)box(3.05+i*.45,.31,-3.77,.10,.59,.10,wood);
        box(3.7,.42,-3.77,1.54,.1,.09,cream);
        box(-2.6,.55,-3.5,.13,1.10,.13,wood);
        // Small apiary frame and hanging wax comb, visually distinct from the hive pickup.
        for(const s of [-1,1])box(3.8+s*.41,.54,-2.67,.10,1.07,.12,wood);
        box(3.8,1.05,-2.67,.98,.11,.18,0xbd9c65);
        for(let i=0;i<4;i++)box(3.48+i*.21,.87-(i%2)*.1,-2.65,.17,.31+(i%2)*.14,.08,i%2?0xe6ae4e:0xcc9643);
        sign(group,land.x-2.6,1.67,-3.5,'HONEYCAP GLADE','#606039',.82);
        addWorldProp('beehive',53,-2.65,1.3,1.3,{type:'beehive',label:'Cloudroot honey',badgeTex:'honey'});
        addWorldProp('mushroom',49.5,-1.7,1.04,1.04,{type:'mushroom',label:'Cloudroot moon cap'});
        addWorldProp('mushroom',54.7,1.85,.98,.98,{type:'mushroom',label:'Glade moon cap'});
      }else{
        for(let j=0;j<9;j++){
          const x=-3.5+j*.76, h=.40+(j%4)*.19;
          box(x,h*.5,-4,.96,h,1.36,[0x71675f,0x625e57,0x847163][j%3]);
          box(x,h+.045,-4,.9,.09,1.29,0xa88872);
        }
        for(let i=0;i<7;i++){box(2.95,.07,-2.6+i*.46,.91,.1,.14,wood);for(const s of [-1,1])box(2.95+s*.32,.14,-2.6+i*.46,.065,.055,.49,0x535355);}
        for(let j=0;j<18;j++){
          const xx=2.6+(j%4)*.33,zz=-2.72+(Math.floor(j/4)%3)*.36,hh=.16+.075*(j%3);
          box(xx,hh/2,zz,.32,hh,.27,[0x8e7561,0x706459,0xab8671][j%3],j*.58);
        }
        for(const [xx,zz] of [[-3.7,-2.16],[4.32,2.67]])for(let j=0;j<4;j++){
          box(xx+j*.19,.15+j*.045,zz,.40,.28+j*.08,.42,0x796957,j*.19);
          box(xx+j*.19,.22+j*.065,zz+.216,.27,.044,.032,j%2?0xc19b77:0x9ea39a,0,.22);
        }
        box(1.9,.57,-3.1,.14,1.14,.14,wood);pond(land,true);
        sign(group,land.x+1.9,1.82,-3.1,'PRISM RIDGE','#664a3a',.83);
        [[65,-1.4],[68.1,1.85],[63.15,2.15]].forEach(([x,z],i)=>{addOreBoulder(x,z).reserveId='vein-'+(i+1);});
      }
    }
    reserveArt.mount(group,addWorldProp);
    port(group,...home,true);port(group,...dock,false);ui();
  }
  return {isles,bridges,inWorld,inside,cameraX,isTerrain,transitioning,tickLift,save,valid,restore,enter,build,offerBoard,approachFromHome};
})();
