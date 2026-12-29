// The outer ring. Every coordinate is relative to the same bobbing islandGroup.
const outerIsles = [
  { key: 'quarry', x: -16, z: -14, y: .75, grass: 0x615a51, stone: 0x49413c, path: 0x847761 },
  { key: 'orchard', x: 22, z: 0, y: .5, grass: 0x7c923d, stone: 0x814639, path: 0xcd9852 },
  { key: 'bay', x: 22, z: 17, y: .5, grass: 0xd6a762, stone: 0xa96146, path: 0xd79c63 }
];
const outerBridges = [
  { x: -15.5, z: -6.3, length: 3.4, y: .75 },
  { x: 13.2, z: 1, length: 5.6, y: .5, east: true },
  { x: 22, z: 8.5, length: 5, y: .5 }
];
const allBridges=[...outerBridges,...cloudroot.bridges];
const allIsles=[...outerIsles,...cloudroot.isles];
function outerBridgeAt(x,z) {
  return allBridges.find(b => {
    const dx = Math.abs(x-b.x), dz = Math.abs(z-b.z);
    return (b.east ? dx : dz) <= b.length/2 + .45 && (b.east ? dz : dx) <= .62;
  });
}
function outerIsleAt(x,z) {
  return allIsles.find(i => {
    const dx = Math.abs(x-i.x), dz = Math.abs(z-i.z);
    return dx <= 5.76 && dz <= 5.76 && (dx <= 4.25 || dz <= 4.25);
  });
}
function outerSurface(x,z) {
  if (outerBridgeAt(x,z) || (x>=19.98 && x<=20.98 && z>=18.58 && z<=20.85)) return 'wood';
  const key=outerIsleAt(x,z)?.key;
  if (key==='quarry' || key==='ridge') return 'stone';
  return null;
}

// Walkable rectangles share their edges with both the keyboard collision test
// and the segment test. Splitting the east shore keeps the cliff impassable.
const walkRects = [
  [-10.05,-1.32,-6.25,6.25],            // field
  [1.32,10.05,-.14,6.25],               // pasture
  [1.32,2.61,-6.25,-.14],               // promenade
  [3.25,9.75,-6.05,-.78],               // cottage terrace
  [1.55,3.35,-2.35,-.95],               // stair ramp
  [-1.4,1.4,-2.3,-1.1], [-1.4,1.4,2.2,3.4],
  [-13.35,-10,-1.5,-.5], [-17.6,-13.3,-4.2,2.2],
  [-2.95,-1.65,6.1,8.35], [-5.1,-1.35,-8.65,-6.1]
];
for (const {x,z} of allIsles) {
  walkRects.push([x-5.76,x+5.76,z-4.25,z+4.25],[x-4.25,x+4.25,z-5.76,z+5.76]);
}
for (const {x,z,east,length} of allBridges) {
  const w = east ? length/2+.45 : .62, d = east ? .62 : length/2+.45;
  walkRects.push([x-w,x+w,z-d,z+d]);
}

// Do one grid search per destination, never per frame. Narrow bridges and stairs
// are all at least one cell wide. Skip intermediate cells only with clear sight.
let routeGrid;
function makeRouteGrid() {
  const width = 400, height = 192, n = width * height;
  const xOf = i => (i % width) / 4 - 24;
  const zOf = i => Math.floor(i / width) / 4 - 22;
  const land = new Uint8Array(n);
  for (let i = 0; i < n; i++) land[i] = isWalkable(xOf(i),zOf(i));
  const parent = new Int32Array(n), queue = new Int32Array(n);
  const sides = [-width, width, -1, 1];
  function nearest(x,z) {
    const center = Math.round((z+22)*4) * width + Math.round((x+24)*4);
    let chosen = -1, distance = Infinity;
    for (let j=-1; j<=1; ++j) for (let k=-1; k<=1; ++k) {
      const i = center + j*width + k;
      if (!land[i]) continue;
      const d = Math.hypot(x-xOf(i), z-zOf(i));
      if (d < distance && clearLine(x,z,xOf(i),zOf(i))) {
        chosen = i;
        distance = d;
      }
    }
    return chosen;
  }
  return (fx,fz,tx,tz) => {
    const from = nearest(fx,fz), to = nearest(tx,tz);
    if (from < 0 || to < 0) return [];
    parent.fill(-1);
    parent[from] = from;
    queue[0] = from;
    let count = 1;
    for (let k=0; k<count && parent[to] === -1; k++) {
      const i = queue[k];
      for (const delta of sides) {
        const j = i + delta;
        if (!land[j] || parent[j] !== -1) continue;
        parent[j] = i;
        queue[count++] = j;
      }
    }
    if (parent[to] === -1) return [];
    const reverse = [{x:tx,z:tz}];
    for (let i=to;;i=parent[i]) {
      reverse.push({x:xOf(i),z:zOf(i)});
      if (i===from) break;
    }
    const path = [];
    let x = fx, z = fz;
    for (let i=reverse.length-1; i>=0;) {
      while (i > 0 && clearLine(x,z,reverse[i-1].x,reverse[i-1].z)) i--;
      const next = reverse[i--];
      path.push(next);
      x = next.x;
      z = next.z;
    }
    return path;
  };
}
function clearLine(x,z,u,v) {
  // Test building and rock corners analytically, including grazing contacts.
  const dx = u-x, dz = v-z;
  for (const [left,right,back,front] of SOLID_OBSTACLES) {
    if (Math.max(x,u)<left || Math.min(x,u)>right || Math.max(z,v)<back || Math.min(z,v)>front) continue;
    if (!dx || !dz) return false;
    const x0 = (left-x)/dx, x1 = (right-x)/dx;
    const z0 = (back-z)/dz, z1 = (front-z)/dz;
    if (Math.max(Math.min(x0,x1),Math.min(z0,z1)) <= Math.min(Math.max(x0,x1),Math.max(z0,z1))) return false;
  }
  // Clip the segment against each deck. Their intervals must cover [0,1]
  // without gaps, so shortcuts never cross water, even at shallow angles.
  let covered = 0;
  while (covered < 1) {
    let end = covered;
    for (const [left,right,back,front] of walkRects) {
      if (Math.max(x,u)<left || Math.min(x,u)>right || Math.max(z,v)<back || Math.min(z,v)>front) continue;
      const x0 = dx ? (left-x)/dx : 0, x1 = dx ? (right-x)/dx : 1;
      const z0 = dz ? (back-z)/dz : 0, z1 = dz ? (front-z)/dz : 1;
      const start = Math.max(Math.min(x0,x1),Math.min(z0,z1));
      if (start <= covered+1e-10) end = Math.max(end,Math.min(Math.max(x0,x1),Math.max(z0,z1)));
    }
    if (end <= covered) return false;
    covered = end;
  }
  return true;
}
function routeAcrossIsles(x,z,u,v) {
  if (cloudroot.inWorld(x)!==cloudroot.inWorld(u))return [];
  if (clearLine(x,z,u,v)) return [{x:u, z:v}];
  if (!routeGrid) routeGrid = makeRouteGrid();
  return routeGrid(x,z,u,v);
}

// The above-ground shale benches share a walkable edge with the ore trail.
const shaleBenches=[[-4,-3,1.65],[3.9,-3.4,1.52],[-4.8,1.8,1.02],[4.7,1.7,.82]];
function fitQuarryActorDepth(material,sprite){
  // A foot-anchored Sprite normally shares the boots' depth at every pixel.
  // At a steep pitch a waist-high bench can then draw through a nearer face.
  // Add a bounded depth ramp, not a second overlay: the outline/screen XY,
  // placement, normal camera and genuine foreground occlusion stay intact.
  const lift={value:0};
  material.onBeforeCompile=shader=>{
    shader.uniforms.quarryLift=lift;
    shader.vertexShader='uniform float quarryLift;\n'+shader.vertexShader.replace('#include <logdepthbuf_vertex>',`
      if(quarryLift>0.){
        vec4 raised=projectionMatrix*(mvPosition+vec4(0.,0.,(.20+.80*uv.y)*quarryLift,0.));
        gl_Position.z=raised.z*gl_Position.w/raised.w;
      }
      #include <logdepthbuf_vertex>`);
  };
  sprite.onBeforeRender=()=>{
    lift.value=0;
    if(camState.polar>=.58)return;
    const q=outerIsles[0],x=farmerObj.x-q.x,z=farmerObj.z-q.z;
    if(Math.abs(x)>6||Math.abs(z)>5)return;
    const smooth=THREE.MathUtils.smoothstep,angle=1-smooth(camState.polar,.28,.58);
    for(const [bx,bz,h] of shaleBenches){
      const dx=x-bx,dz=z-bz,r=Math.hypot(dx,dz);
      if(r>2.15)continue;
      const front=dx*Math.sin(camState.azimuth)+dz*Math.cos(camState.azimuth);
      const side=smooth(front,.03,.31),range=1-smooth(r,1.64,2.15);
      lift.value=Math.max(lift.value,(h+.85)*angle*side*range);
    }
  };
}
function buildOuterIsles({addWorldProp, addOreBoulder, addVoxelTree}) {
  const timber = 0x874531, oak = 0xb66937, cream = 0xffedb1;
  const group = new THREE.Group();
  islandGroup.add(group);
  const blocks = [];
  let origin = {x:0,y:0,z:0};
  function box(x,y,z,w,h,d,color,angle=0,tilt=0) {
    blocks.push({x:x+origin.x,y:y+origin.y,z:z+origin.z,w,h,d,color,angle,tilt});
  }
  const invisible = new THREE.MeshBasicMaterial({visible:false});
  function ground(x,z,w,d) {
    const plane = new THREE.Mesh(new THREE.BoxGeometry(w,.04,d),invisible);
    plane.position.set(origin.x+x,origin.y-.02,origin.z+z);
    group.add(plane);
    if (cloudroot.isTerrain(origin)) plane.userData.cloudrootTerrain=true;
    terrainWalkMeshes.push(plane);
  }
  function solid(x,z,w,d) {
    const cx = origin.x+x, cz = origin.z+z;
    SOLID_OBSTACLES.push([cx-w/2,cx+w/2,cz-d/2,cz+d/2]);
  }
  function plant(x,z,color,size) {
    box(x,.13,z,.065,.26,.065,0x327046);
    box(x,.28,z,size,.14,size,color);
    box(x,.36,z,.09,.03,.09,cream);
  }
  function islet(i) {
    origin = i;
    for (const [x,z,w,d] of [[0,0,12,9],[0,-5.25,9,1.5],[0,5.25,9,1.5]]) {
      ground(x,z,w,d);
      box(x,-.15,z,w,.3,d,i.grass);
      box(x,-.68,z,w,.76,d,i.stone);
    }
    // Stepped overhangs with staggered rock faces.
    box(0,-1.45,0,9.6,.8,9.6,i.stone);
    box(-.4,-2,0,7,.7,7,0x493746);
    box(-.4,-2.6,.65,4,.65,3.2,i.stone);
    box(-.65,-3.1,.5,1.75,.65,1.85,0x493746);
    let seed = 796;
    const rand = () => (seed = seed * 16807 % 2147483647)/2147483647;
    for (let j=0;j<40;j++) {
      const side = j%2 === 0 ? 1 : -1;
      const u = Math.floor(j/4)*.85-3.8, h = .5+rand()*1.55;
      box(j%4<2 ? side*5.7 : u, -.3-h/2, j%4<2 ? u : side*5.7,
        .81,h,.81, j%3 ? i.stone : 0x65454b);
    }
    const randomShade = new THREE.Color(i.grass);
    for (let n=0;n<90;n++) {
      const x = rand()*11.2-5.6, z = rand()*11.2-5.6;
      if (Math.abs(x)>4.2 && Math.abs(z)>4.2) continue;
      if (i.key === 'bay' && Math.abs(x)<1) continue;
      box(x,.006,z,.18+rand()*.28,.012,.15,randomShade.clone().multiplyScalar(.8+rand()*.4).getHex());
    }
  }

  for (const b of allBridges) {
    origin = b;
    const along = (u,v,h,w,d,t,color) => b.east ? box(u,h,v,w,t,d,color) : box(v,h,u,d,t,w,color);
    ground(0,0,b.east?b.length:1.5,b.east?1.5:b.length);
    const steps = Math.ceil(b.length/.4);
    for (let j=0;j<steps;j++) {
      const u = b.length*((j+.5)/steps-.5);
      along(u,0,-.07,b.length/steps-.02,1.65,.14,j%2 ? oak : 0xd18843);
    }
    for (const v of [-.76,.76]) {
      along(0,v,.48,b.length,.09,.09,timber);
      along(0,v,-.18,b.length,.17,.17,timber);
      for (const u of [-b.length/2,0,b.length/2]) {
        along(u,v,.18,.18,.18,1,timber);
        along(u,v,.72,.23,.23,.1,cream);
      }
    }
  }

  // Starfall: the timber portal and cartway read first; the four actual ore
  // nodes are the only freestanding bright crystals. Reuse collision bounds.
  islet(outerIsles[0]);
  const charcoal=0x393635, shale=0x655e55, rust=0xaa6848, sleeper=0x755139, iron=0x474b48;
  box(0,.025,1.15,1.64,.05,9.75,origin.path);
  for(let j=0;j<18;j++){
    const z=5.32-j*.51;
    box(0,.064,z,1.20,.075,.155,j%3?sleeper:0x90694c,0,j%2?.012:-.012);
    for(const side of [-1,1])box(side*.44,.112,z,.065,.054,.51,iron);
  }
  // Helved posts, battered steel shoes and a timber cap, not a magic ring.
  for(const side of [-1,1]){
    const x=side*1.8;solid(x,-2.75,1.1,1.1);
    box(x,.30,-2.75,.94,.59,1.11,charcoal);
    box(x,1.54,-2.75,.64,2.32,.76,sleeper);
    box(x+.08,1.61,-2.35,.105,2.04,.034,0xa87a4d);
    box(x,.66,-2.75,.73,.16,.83,iron);
    box(x,2.62,-2.75,.81,.23,.85,iron);
    box(side*1.44,2.36,-2.72,.26,1.18,.46,sleeper,0,-side*.68);
    box(side*1.76,2.64,-2.21,.13,.13,.075,0xe4ab69);
    // Receding cut-rock shoulders frame a physically dark opening.
    for(let j=0;j<3;j++)box(side*(2.31+j*.44),.38+j*.20,-3.08,.88,.78+j*.4,1.43,[shale,0x746051,charcoal][j]);
  }
  box(0,1.41,-3.40,3.20,2.78,.12,0x292623);
  solid(0,-3.51,3.05,.25);
  box(0,2.94,-2.75,4.32,.50,.94,sleeper);
  box(0,3.24,-2.75,4.45,.15,1.03,0xb4895e);
  box(0,2.98,-2.22,1.48,.29,.1,charcoal);
  for(let j=0;j<3;j++)box((j-1)*.31,2.99,-2.155,.12,.14,.03,0xd9be7f);
  function pitLamp(x,y,z){
    box(x,y+.32,z,.12,.45,.12,iron);box(x,y+.10,z,.36,.09,.35,charcoal);
    box(x,y-.07,z,.24,.28,.23,0xffc164);box(x,y-.23,z,.34,.08,.32,iron);
    for(const q of [-1,1])box(x+q*.113,y-.07,z+.11,.026,.25,.024,rust);
  }
  pitLamp(-1.52,2.19,-2.10); pitLamp(1.52,2.19,-2.10);
  // Rock faces show sediment and sparse copper/quartz veins. Nothing on these
  // sections sparkles like a resource; the harvestable boulders stay unchanged.
  for(const [x,z,h] of shaleBenches){
    solid(x,z,1.75,1.6);
    for(let j=0;j<3;j++){
      const w=2.04-j*.28,y=.12+(j+.5)*(h/3),off=(j%2?.12:-.09);
      box(x+off,y,z,w,h/3-.02,1.63-j*.19,[charcoal,shale,0x948573][j],.045*(j-1));
      box(x+off,y+.11,z+.82-j*.094,w*.67,.04,.035,j===1?rust:0xb19d83);
    }
    for(let j=0;j<3;j++)box(x+(j-1)*.23,.28+j*.12,z+.842,.24,.065,.065,j%2?0xadc0b5:0xbf886a,0,.36);
  }
  // Split the four faces into weathered benches; ballast and dusty work pads
  // give the player a material trail without adding fake interactive nodes.
  for(const [x,z,h] of shaleBenches){
    for(let j=0;j<8;j++){
      const v=(j%4)*.35, q=j<4?-1:1;
      box(x+q*(.46+v*.47),.13+j%3*.07,z+.53+Math.sin(j*3)*.26,.36+v*.15,.20+j%3*.13,.32,[shale,charcoal,0x897f6d][j%3],j*.42);
    }
    for(let j=0;j<3;j++)box(x-.34+j*.30,h-.07-j*.10,z-.04,.12,.18,.28,shale,.46);
  }
  // Three descending coal bands across the rear cut, behind the gallery,
  // with small breaks so their silhouette doesn't read as another solid wall.
  for(let j=0;j<8;j++){
    const q=j-3.5,h=.78+.21*(j%3);
    box(q*.90,h/2,-3.82,.95,h,.91,[shale,charcoal,0x806e5b][j%3]);
    box(q*.90,h+.13,-3.89,.82,.28,.72,[0x958673,shale][j%2]);
  }
  for(let j=0;j<23;j++){
    const side=j%2?-1:1, z=4.83-(j%12)*.66, x=side*(.70+.13*((j*7)%5));
    box(x,.054,z,.16+(j%3)*.07,.12,.17,[shale,0x786e5f,0x9b8873][j%3],j*.66);
  }
  // Battered tool rack beside the siding: two spare picks and a coil of rope.
  for(const x of [-3.96,-3.17])box(x,.43,-.76,.09,.86,.12,sleeper);
  box(-3.57,.67,-.76,.99,.091,.13,iron);
  for(let j=0;j<2;j++){
    box(-3.78+j*.39,.45,-.67,.065,.69,.069,0xa57d4f,0,.12);
    box(-3.82+j*.39,.77,-.66,.31,.077,.11,iron,0,.06);
  }
  // A loaded low-sided minecart on the west siding, out of the planting/ore route.
  for(const side of [-1,1])box(-3.2+side*.39,.085,-1.95,.07,.06,2.35,iron);
  for(let j=0;j<4;j++)box(-3.2,.048,-2.75+j*.47,.98,.06,.14,sleeper);
  for(const dx of [-.37,.37])for(const dz of [-.38,.38])box(-3.2+dx,.21,-2.13+dz,.2,.32,.32,iron);
  box(-3.2,.44,-2.13,1.1,.37,1.29,rust);
  for(const side of [-1,1])box(-3.2+side*.5,.73,-2.13,.13,.39,1.32,charcoal);
  for(let j=0;j<3;j++)box(-3.42+j*.19,.70,-2.12,.30,.31-j*.05,.72,shale,.23*j);
  solid(-3.2,-2.13,1.08,1.25);
  quarryRoom.markDoor(group,origin.x,origin.y,origin.z-2.28);
  for (const [x,z] of [[-3,2.8],[-2,-.7],[2.3,.4],[3.1,3.35]]) addOreBoulder(origin.x+x,origin.z+z);
  addWorldProp('mushroom',-19,-14.1,.95,.95,{type:'mushroom',label:'Mooncap',reward:35});

  // Amber Orchard. Stripe awnings, fruit crates, rust and gold apple trees.
  islet(outerIsles[1]);
  box(0,.014,1,12,.026,1.3,origin.path);
  box(0,.016,1,1.3,.03,10,origin.path);
  for (const [x,z,h] of [[-4,-3,1.2],[-1,-4.5,.95],[4.15,-3.4,1.3],[4.4,2.8,.9],[-3,4,1]]) {
    solid(x,z,.55,.55);
    box(x-.24,.018,z+.24,1.92*h,.033,1.67*h,0x598039);
    box(x,.7*h,z,.42,1.4*h,.46,timber);
    box(x,1.5*h,z,1.95*h,.95*h,1.95*h,0xb55322);
    box(x,2*h,z,1.58*h,.56*h,1.62*h,0xe88922);
    box(x-.13,2.4*h,z,1.2*h,.34*h,1.12*h,0xfbb436);
    for (let j=0;j<4;j++) {
      const u = x+(j-1.5)*.45*h, v = z+h*(j%2?.82:.99);
      box(u,(1.34+j%2*.65)*h,v,.26,.25,.26,0xc31e3d);
      box(u+.05,(1.34+j%2*.65)*h+.16,v,.12,.08,.12,0x3e8037);
    }
  }
  for (let i=0;i<7;i++) {
    const x = .65+i*.4, color = i%2 ? cream : 0xcd3046;
    box(x,2.47,-2.05,.4,.16,1.84,color);
    box(x,2.32,-1.18,.4,.25,.15,color);
    box(x,2.61,-2.21,.4,.14,1.22,color);
  }
  solid(1.85,-2,2.6,1.3);
  for (const x of [.75,2.95]) box(x,1.27,-2,.13,2.54,.13,timber);
  box(1.85,.4,-2,2.54,.8,1.26,oak);
  box(1.85,.78,-2,2.7,.16,1.32,timber);
  for(let j=0;j<3;j++) {
    const x = 1.08+j*.75;
    box(x,.91,-2,.69,.22,.8,0xc08748);
    for (const dx of [-.16,.16]) for (const dz of [-.17,.17]) {
      box(x+dx,1.12,-2+dz,.29,.28,.29,[0xd63731,0xffae22,0x86b02c][j]);
    }
  }
  for (let j=0;j<12;j++) plant(-4.3+j*.56,2.5+Math.sin(j)*.29,j%2 ? 0xffb936 : 0xd3414a,.24);
  addVoxelTree(17.25,-1,.85);
  addWorldProp('beehive',24.25,3.7,1.32,1.32,{type:'beehive',label:'Orchard honey',reward:40,badgeTex:'honey'});
  addWorldProp('workbench',19,-1,1.32,1.32,{type:'workbench',label:'Orchard workbench'});

  // Tidewatch Bay. Lighthouse, sea glass shallows, surf and palms.
  islet(outerIsles[2]);
  box(-.03,.017,-2.4,1.12,.03,6.75,origin.path);
  solid(2.55,-2.35,2.3,2.3);
  box(1.68,.04,-1.92,3.55,.025,2.65,0xa87d54);
  box(2.55,.21,-2.35,2.45,.42,2.45,0x565068);
  for (let j=0;j<5;j++) {
    const s = 1.98-j*.15;
    box(2.55,.81+j*.8,-2.35,s,.8,s,j%2 ? 0xcf3730 : cream);
    box(2.55,.81+j*.8,-2.34+s*.5,.33,.52,.07,0x353656);
  }
  box(2.55,4.47,-2.35,2.13,.2,2.13,0x493046);
  box(2.55,5,-2.35,1.12,.9,1.12,0xffc643);
  for (const dx of [-.6,.6]) for (const dz of [-.6,.6]) box(2.55+dx,5,-2.35+dz,.14,1,.14,0x493046);
  box(2.55,5.61,-2.35,1.85,.29,1.85,0xcc3536);
  box(2.55,5.88,-2.35,1.2,.27,1.2,0xa93139);
  box(2.55,6.18,-2.35,.29,.48,.29,0xf5bc4e);
  // Leave the pier open down its center, stopping just short of the surf.
  solid(-2.4,3.6,.75,3.75);
  solid(.98,3.6,3.99,3.75);
  solid(-1.52,4.66,1.1,1.63);
  box(.1,.04,3.6,5.75,.08,3.75,0x3fafa4);
  box(.1,.095,3.6,5,.04,3.12,0x197ea0);
  for (let j=0;j<15;j++) box(Math.sin(j*7)*2.15,.13,2.1+j*.2,.22+j%4*.1,.045,.1,0x8ee7e9);
  for(let j=0;j<6;j++) box(-1.5,.168,1.7+j*.39,1.26,.094,.34,j%2 ? oak:timber);
  for (const [x,z] of [[-4,-2.4],[-4.6,1.55],[4.4,1.9]]) {
    solid(x,z,.55,.55);
    box(x-.42,.023,z+.36,1.43,.024,.8,0xb28552,.68);
    box(x,1.24,z,.32,2.48,.32,oak,0,-.1);
    for(let j=0;j<6;j++) {
      const a = Math.PI*j/3;
      box(x+.09+Math.cos(a)*.68,2.32,z-Math.sin(a)*.68,1.6,.22,.52,j%2 ? 0x248a57 : 0x509c43,a,-.25);
    }
    box(x,2.01,z+.17,.35,.33,.36,timber);
    box(x+.25,2.11,z+.18,.35,.39,.34,0xaa532f);
  }
  addWorldProp('fishing',20.5,18.5,1.05,1.05,{type:'fishing',label:'Lagoon trout · Cast a line',lagoon:true});
  addWorldProp('chest',25.7,20.45,1.22,1.22,{type:'chest',label:'Driftwood chest',reward:45,badgeTex:'coin'});

  for (const [x,z,label,icon] of [
    [-16,-14,'Moonstone','moonstone'],[22,1,'Amber bloom','amberBloom'],[22,17,'Tide pearl','tidePearl']
  ]) {
    addWorldProp(icon,x,z,1.16,1.16,{type:'relic',label,badgeTex:'questScroll',icon});
  }
  cloudroot.build({islet,box,plant,group,solid,addWorldProp,addOreBoulder,addVoxelTree});
  // One color-instanced batch for all static scenery and the three bridges.
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),new THREE.MeshLambertMaterial(),blocks.length);
  const transform = new THREE.Object3D(), tint = new THREE.Color();
  blocks.forEach((b,i) => {
    transform.position.set(b.x,b.y,b.z);
    transform.rotation.set(0,b.angle,b.tilt);
    transform.scale.set(b.w,b.h,b.d);
    transform.updateMatrix();
    mesh.setMatrixAt(i,transform.matrix);
    mesh.setColorAt(i,tint.setHex(b.color));
  });
  mesh.receiveShadow = true;
  group.add(mesh);
}

function collectOuterRelic(node) {
  if (!node.ready) return;
  const claimed = 1+worldNodes.filter(n=>n.type==='relic' && !n.ready).length;
  const complete = claimed === 3;
  const reward = complete ? 95 : 20;
  if (!economy.creditWorld(state,complete ? {gold:reward,item:'ore',quantity:2} : {gold:reward})) return;
  node.ready = false;
  node.group.visible = false;
  state.harvested++;
  const y = getTerrainHeight(node.x,node.z);
  playSfx(complete ? 'chest' : 'harvest');
  spawnPooledBurst(node.x,y+.85,node.z,0xffc345,14);
  spawnFloatingWorldText('+'+reward+'G',node.x,y+1.45,node.z);
  showToast(complete ? 'All 3 treasures! +95G and 2 crystals' :
    node.label+' • '+claimed+'/3 treasures • +20G',node.icon);
  addCozyXp(complete ? 40 : 15);
}

// Map labels are ordinary buttons. They reuse the camera controls, disappear
// when leaving the map and are reprojected after a viewport change.
let mapPins;
function updateMapPins() {
  const preset = CAM_PRESETS.atlas;
  if (state.remotionOpen || state.engineOpen ||
      Math.abs(camState.distance - preset.distance) > .02 ||
      Math.abs(camState.polar - preset.polar) > .001 ||
      Math.abs(camState.azimuth - preset.azimuth) > .001 ||
      Math.abs(camState.targetX - preset.targetX) > .01 ||
      Math.abs(camState.targetY - preset.targetY) > .01 ||
      Math.abs(camState.targetZ - preset.targetZ) > .01) {
    if (mapPins) mapPins.hidden = true;
    return;
  }
  if (!mapPins) {
    mapPins = document.createElement('nav');
    mapPins.setAttribute('aria-label','Island destinations');
    mapPins.id = 'mapPins';
    document.getElementById('hudTopContainer').appendChild(mapPins);
    for (const key of ['iso','quarry','orchard','bay']) {
      const btn = document.createElement('button');
      const presetButton = document.querySelector('[data-cam="'+key+'"]');
      btn.textContent = key === 'iso' ? 'Home farm' : presetButton.textContent;
      btn.className = 'panel';
      btn.dataset.pin = key;
      btn.addEventListener('click',()=>presetButton.click());
      mapPins.appendChild(btn);
    }
  }
  mapPins.hidden = false;
  camera.updateMatrixWorld();
  for (const btn of mapPins.children) {
    const dest = CAM_PRESETS[btn.dataset.pin];
    const pt = new THREE.Vector3(dest.targetX, 2, dest.targetZ - 1.6).project(camera);
    const x = Math.max(63,Math.min(innerWidth-63,(1+pt.x)*innerWidth/2));
    btn.style.left = x+'px';
    btn.style.top = (1-pt.y)*innerHeight/2+'px';
  }
}
