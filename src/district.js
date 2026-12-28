// The homestead and all ferry/cottage scenes share one WebGL context.
// Dispose only the objects owned by the current stop. SPRITE_TEX stays global.
const district = (() => {
  let active;
  const point=new THREE.Vector3(), ray=new THREE.Raycaster();
  const ground=new THREE.Plane(new THREE.Vector3(0,1,0),0);
  const v3=(x,y,z)=>new THREE.Vector3(x,y,z);
  function dispose() {
    if (!active) return;
    const {world,geometries,materials}=active;
    world.traverse(o=>{
      if (o.isMesh) geometries.add(o.geometry);
      if (o.material) materials.add(o.material);
    });
    for (const m of materials) m.dispose();
    for (const g of geometries) g.dispose();
    active.bubble?.dispose();
    active.sun.shadow.map?.dispose();
    world.clear();
    active=null;
    document.body.classList.remove('away');
    renderer.shadowMap.needsUpdate=true;
  }

  // Batch the opaque fixtures into a single vertex-coloured mesh. Moving
  // branches and billboards retain independent transforms and materials.
  function bake({root,geometries}) {
    const vertices=[],normals=[],colors=[],remove=[];
    const p=v3(), n=new THREE.Matrix3();
    root.updateMatrixWorld(true);
    function visit(o){
      if(o.userData.dynamic) return;
      if(o.isMesh && o.material.isMeshLambertMaterial && !o.material.map && !o.material.transparent){
        const {index,attributes:{position,normal}}=o.geometry;
        const c=o.material.color;
        n.getNormalMatrix(o.matrixWorld);
        for(let j=0;j<(index?index.count:position.count);j++){
          const i=index?index.getX(j):j;
          p.fromBufferAttribute(position,i).applyMatrix4(o.matrixWorld);
          vertices.push(p.x,p.y,p.z);
          p.fromBufferAttribute(normal,i).applyNormalMatrix(n);
          normals.push(p.x,p.y,p.z);
          colors.push(c.r,c.g,c.b);
        }
        geometries.add(o.geometry);
        remove.push(o);
      }
      for (const child of o.children) visit(child);
    }
    visit(root);
    for (const o of remove) o.parent.remove(o);
    const geo=new THREE.BufferGeometry();
    for(const [key,data] of Object.entries({position:vertices,normal:normals,color:colors}))
      geo.setAttribute(key,new THREE.Float32BufferAttribute(data,3));
    const shell=new THREE.Mesh(geo,new THREE.MeshLambertMaterial({vertexColors:true}));
    shell.name='Architecture';
    shell.castShadow=shell.receiveShadow=true;
    root.add(shell);
  }
  function enter(kind, options, action) {
    dispose();
    const indoor=['cottage','forge','studio','drift'].includes(kind);
    const world=new THREE.Scene(), view=new THREE.OrthographicCamera(-8,8,5,-5,.1,100);
    const root=new THREE.Group(), materials=new Set(),geometries=new Set(),ticks=[],targets=[];
    const cache=new Map(),cube=new THREE.BoxGeometry();
    const a=active={kind,indoor,brambleYard:kind==='yard'&&!options.copper,world,view,root,materials,geometries,targets,ticks,action,
      yaw:indoor?.16:.11,zoom:1,time:0,focus:0,pulse:0,first:true};
    document.body.classList.add('away');
    world.background=new THREE.Color(indoor?(kind==='forge'?0x302339:0x263540):options.copper?0xffbe89:0x8dddef);
    world.add(root,new THREE.HemisphereLight(0xfff4dc,indoor?0xffb1ac:0xc7bfef,indoor?.66:.71));
    const key=new THREE.DirectionalLight(0xfff3db,.61);
    key.position.set(-4,9,5);
    // Static scenery needs a shadow pass just once per crossing.
    key.castShadow=true;
    key.shadow.mapSize.set(1024,1024);
    key.shadow.bias=-.00045;
    key.shadow.normalBias=.028;
    Object.assign(key.shadow.camera,{left:-9,right:9,bottom:-9,top:9,near:.25,far:32});
    key.shadow.camera.updateProjectionMatrix();
    a.sun=key;
    renderer.shadowMap.needsUpdate=true;
    world.add(key);
    const animate=fn=>ticks.push(fn);
    const put=(o,x,y,z,parent=root)=>{o.position.set(x,y,z);parent.add(o);return o;};
    const group=(x,y,z,parent)=>put(new THREE.Group(),x,y,z,parent);
    function material(color){
      if (!cache.has(color)) {
        const mat=new THREE.MeshLambertMaterial({color});
        cache.set(color,mat);materials.add(mat);
      }
      return cache.get(color);
    }
    function box(x,y,z,w,h,d,c,parent) {
      const b=put(new THREE.Mesh(cube,material(c)),x,y,z,parent);
      b.scale.set(w,h,d);
      return b;
    }
    function cyl(x,y,z,rt,rb,h,c,sides=10,parent) {
      const id=[rt,rb,h,sides].join('/');
      if (!cache.has(id))cache.set(id,new THREE.CylinderGeometry(rt,rb,h,sides));
      return put(new THREE.Mesh(cache.get(id),material(c)),x,y,z,parent);
    }
    function sprite(id,x,y,z,size,parent) {
      const pic=put(new THREE.Sprite(new THREE.SpriteMaterial({map:SPRITE_TEX[id],alphaTest:.36,transparent:false})),x,y,z,parent);
      pic.center.set(.5,.025);
      pic.scale.set(size,size,1);
      return pic;
    }
    function target(id,x,y,z,w,h,d){
      targets.push({id,center:v3(x,y,z),bounds:new THREE.Box3().setFromCenterAndSize(v3(x,y,z),v3(w,h,d))});
    }
    function shadow(x,z,r,parent){
      const disc=put(new THREE.Mesh(new THREE.CircleGeometry(r,16),
        new THREE.MeshBasicMaterial({color:0x251828,transparent:true,opacity:.31,depthWrite:false})),x,.055,z,parent);
      disc.rotation.x=-Math.PI/2;
      disc.scale.y=.58;
    }
    const kit={root,box,cyl,group,sprite,animate,target,shadow};
    const {copper,gift,picked}=options;
    if(kind==='drift') quarryRoom.buildScene(kit);
    else if(indoor) buildInterior(kit,kind,gift);
    else buildWharf(kit,copper,kind==='lookout',gift,picked);
    if (kind==='yard') {
      target('door',0,1.04,-2.68,2.4,2.3,1);
      if(copper)target('gather',-3.6,.6,-2,3.1,1.5,1.85);
      else target('gather',-5.58,.45,-.95,.84,.9,.78);
      target('trail',5,.78,-1.4,1.4,1.9,1);
      target('exit',0,.08,3.46,2.1,.5,1.5);
    } else if(kind==='lookout'){
      target('talk',3.92,1,-1,1.7,2.5,1.6);
      target('exit',-5.2,.12,.45,1.45,.7,2.1);
    }
    if(kind!=='cottage' && kind!=='lookout' && kind!=='drift'){
      const id=indoor?(copper?'sol':'nell'):(copper?'pip':'mira');
      const x=indoor?0:3.52, z=indoor?-1.73:-1.6;
      const npc=sprite(id+'Idle',x,.055,z,1.83);
      npc.name=id;
      shadow(x,z,.47);
      target('talk',x,.94,z,1.47,2.05,.95);
      const marker=new THREE.Sprite(new THREE.SpriteMaterial({map:chatMarker(),alphaTest:.4}));
      a.bubble=marker.material.map;
      marker.scale.set(.49,.39,1);
      root.add(marker);
      animate((t,dt,pulse)=>{
        const working=kind==='forge' && a.actionName==='anvil' && pulse>0;
        const greet=working ? pulse>.88 : pulse>0 || t%7.5>6.65;
        npc.material.rotation=working ? (pulse>.88?-.11:.19*Math.min(1,pulse*3)) : 0;
        npc.position.x=working?-.47*Math.min(1,pulse*4,(1.25-pulse)*5):x;
        npc.material.map=SPRITE_TEX[id+(greet?'Work':'Idle')];
        npc.scale.y=1.83+.025*Math.sin(3*t);
        marker.position.set(x,2.15+.045*Math.sin(3*t),z);
        marker.visible=!greet && !working;
      });
    }
    const actor=group(0,0,0);
    a.actor=actor;
    actor.userData.dynamic=true;
    if (kind==='cottage' || kind==='drift' || kind==='yard') {
      // A camera-facing Sprite puts the hat at the same camera depth as the
      // boots. At this downward angle, a barrel behind the player can then
      // cover the face. An upright, foot-anchored cutout has actual height;
      // normal depth testing still lets nearer furniture obscure it.
      const card=new THREE.PlaneGeometry(1,1).translate(0,.475,0);
      a.body=put(new THREE.Mesh(card,new THREE.MeshBasicMaterial({
        map:SPRITE_TEX.farmerIdle,alphaTest:.36,transparent:false
      })),0,.05,0,actor);
      a.cameraForward=v3();
    } else {
      a.body=sprite('farmerIdle',0,.05,0,1.71,actor);
    }
    if(kind==='yard'&&!copper){
      // Hand toss, water arc and basket lift use the same tool sprites as home.
      const tool=sprite('seed',0,0,0,.49);tool.userData.dynamic=true;
      tool.visible=false;
      const grains=Array.from({length:4},()=>{const grain=box(0,0,0,.065,.075,.065,0xffe7a0);grain.userData.dynamic=true;grain.visible=false;return grain});
      animate((t,dt,pulse,name)=>{
        const match=/^(seed|water|harvest):([0-5])$/.exec(name||'');
        const elapsed=1.25-pulse;
        tool.visible=!!match&&pulse>0&&elapsed<.76;
        if(!tool.visible){for(const grain of grains)grain.visible=false;return;}
        const [tx,tz]=brambleGarden.pos(+match[2]),u=Math.max(0,Math.min(1,elapsed/.56));
        const sx=actor.position.x+.28,sz=actor.position.z+.10;
        tool.material.map=match[1]==='seed' ? seedSackArt(a.actionCrop) : SPRITE_TEX[match[1]==='water'?'watercan':'basket'];
        tool.position.set(sx+(tx-sx)*u,.8+Math.sin(Math.PI*u)*.52-u*.58,sz+(tz-sz)*u);
        tool.material.rotation=-.4*Math.sin(Math.PI*u);
        a.body.position.y-=.17*Math.sin(Math.PI*u);
        for(const [i,grain] of grains.entries()){
          const v=(elapsed-.12-.047*i)/.40;
          grain.visible=match[1]==='seed' && v>0 && v<1;
          if(grain.visible)grain.position.set(sx+(tx-sx)*v+(i-1.5)*.07*v,.78+Math.sin(Math.PI*v)*.44-v*.59,sz+(tz-sz)*v);
        }
      });
    }
    shadow(0,0,.46,actor);
    const ring=new THREE.Mesh(new THREE.RingGeometry(.19,.24,20),new THREE.MeshBasicMaterial({color:0xfff1a5,side:THREE.DoubleSide}));
    ring.rotation.x=-Math.PI/2;
    root.add(ring);a.ring=ring;
    bake(a);
  }
  function step(dt,x,z,facing,moving,goal) {
    const a=active;
    const {view,indoor,body,actor,ring}=a;
    a.time+=dt;
    a.pulse=Math.max(0,a.pulse-dt);
    const t=a.time;
    actor.position.set(x,0,z);
    body.material.map=orientedArt(moving?'farmerWalk':'farmerIdle',facing<0);
    body.position.y=.045+(moving?.12*Math.abs(Math.sin(11*t)):.014*Math.sin(3*t));
    const roll=moving?.055*Math.sin(11*t):0;
    if(body.isSprite)body.material.rotation=roll;
    ring.visible=!!goal;
    if(goal)ring.position.set(goal[0],.067,goal[1]);
    for(const fn of a.ticks)fn(t,dt,a.pulse,a.actionName);
    const ratio=innerWidth/innerHeight;
    const span=Math.max(8.1,Math.min(indoor?15.4:16.6,ratio*11.8),ratio*8.6)/a.zoom;
    const half=span*.5;
    view.left=-half;view.right=half;view.top=half/ratio;view.bottom=-view.top;
    view.updateProjectionMatrix();
    const follow=Math.max(0,6.8-half);
    // On a portrait screen the dock and six beds sit on opposite sides of the view.
    // Lead left from the wharf entrance; walking to another target eases back to actor follow.
    const bedLead=a.brambleYard ? 1.5*THREE.MathUtils.clamp((.85-ratio)/.25,0,1)*Math.max(0,1-Math.abs(x)/4) : 0;
    const aim=THREE.MathUtils.clamp(x*.87-bedLead,-follow-.35,follow+.35);
    const amount=a.first?1:1-Math.exp(-5*dt);
    a.focus+=(aim-a.focus)*amount;
    a.first=false;
    const back=indoor?-.42:-.73;
    const height=indoor ? .85 : 1.09;
    view.position.set(a.focus+16*Math.sin(a.yaw),height+11.45,back+16*Math.cos(a.yaw));
    view.lookAt(a.focus,height,back);
    view.updateMatrixWorld();
    if(a.cameraForward){
      const dir=view.getWorldDirection(a.cameraForward);
      body.rotation.set(0,Math.atan2(-dir.x,-dir.z),roll,'YXZ');
      // Keep the pixel art's displayed height unchanged as the camera pitches.
      body.scale.set(1.71,1.71/Math.max(.01,Math.hypot(dir.x,dir.z)),1);
    }
    renderer.render(a.world,view);
  }
  function pick(px,py) {
    ray.setFromCamera({x:px/innerWidth*2-1,y:1-py/innerHeight*2},active.view);
    let id=null,dist=Infinity;
    for(const o of active.targets){
      if(ray.ray.intersectBox(o.bounds,point)){
        const d=point.distanceTo(ray.ray.origin);
        if(d<dist){dist=d;id=o.id;}
      }
    }
    ray.ray.intersectPlane(ground,point);
    return {id,x:point.x,z:point.z};
  }
  function bind(surface){
    let drag;
    surface.onpointerdown=e=>{
      if(!e.isPrimary || e.button!==0 || !active)return;
      surface.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,yaw:active.yaw,moved:false};
    };
    surface.onpointermove=e=>{
      if(!active||!e.isPrimary)return;
      if(drag){
        const dx=e.clientX-drag.x;
        if(Math.hypot(dx,e.clientY-drag.y)>6)drag.moved=true;
        if(drag.moved)active.yaw=THREE.MathUtils.clamp(drag.yaw-dx*.005,-.56,.56);
      }else surface.style.cursor=pick(e.clientX,e.clientY).id?'pointer':'crosshair';
    };
    surface.onpointerup=e=>{
      if (!drag||!e.isPrimary)return;
      const clicked=!drag.moved;drag=null;
      if(clicked && active)active.action(pick(e.clientX,e.clientY));
    };
    surface.onpointercancel=()=>{drag=null;};
    surface.onwheel=e=>{
      e.preventDefault();
      active.zoom=THREE.MathUtils.clamp(active.zoom*Math.exp(-e.deltaY*.001),.8,1.32);
    };
  }
  function project(id) {
    const item=active?.targets.find(t=>t.id===id);
    if(!item)return;
    const v=point.copy(item.center).project(active.view);
    const x=Math.round((v.x+1)*innerWidth/2),y=Math.round((1-v.y)*innerHeight/2);
    return {x,y,visible:!!document.elementFromPoint(x,y)?.classList.contains('roomView') && pick(x,y).id===id};
  }
  return {enter,step,bind,project,dispose,react(actionName,cropKey){if(active){active.pulse=1.25;active.actionName=actionName;active.actionCrop=cropKey;}},
    get current(){return active;}};
})();

function showRoomHud(room){
  room.classList.remove('foldedRoom');
  const button=room.querySelector('.foldRoom');
  button.textContent='−';
  button.setAttribute('aria-label','Hide controls');
}
function bindRoomFold(room){
  const button=room.querySelector('.foldRoom');
  button.onclick=()=>{
    if(room.classList.contains('foldedRoom'))return showRoomHud(room);
    room.classList.add('foldedRoom');
    button.setAttribute('aria-label','Show controls');
    button.textContent='+';
  };
}
