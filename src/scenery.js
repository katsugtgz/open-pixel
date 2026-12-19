// Keep the small details in the same draw as their neighbours. A tree has its
// own pivot so it can lean, fall and regrow independently.
const unitBox=new THREE.BoxGeometry(1,1,1);
const blockMaterial=new THREE.MeshLambertMaterial();
function blockBatch(parent,blocks,shadows=false) {
  const mesh=new THREE.InstancedMesh(unitBox,blockMaterial,blocks.length);
  const pose=new THREE.Object3D();
  blocks.forEach(([x,y,z,w,h,d,color,angle=0],i)=>{
    pose.position.set(x,y,z);
    pose.rotation.y=angle;
    pose.scale.set(w,h,d);
    pose.updateMatrix();
    mesh.setMatrixAt(i,pose.matrix);
    mesh.setColorAt(i,new THREE.Color(color));
  });
  mesh.castShadow=shadows;
  mesh.receiveShadow=shadows;
  parent.add(mesh);
}
function buildCrown(group,scale,pink,x,z) {
  const [dark,mid,light,tip]=pink?[0xbe4267,0xe26c96,0xfa95a7,0xffbead]:
    (Math.sin(x*7+z)>0?[0x15614e,0x268153,0x529c4a,0x80ad48]:[0x114c49,0x1a7055,0x338554,0x66a548]);
  const blocks=[[0,.59,0,.39,1.18,.39,0x75432e],[0,.14,0,.54,.28,.54,0x603928],
    [0,1.35,0,1.52,.67,1.46,dark],[0,1.86,0,1.44,.64,1.26,mid],
    [-.11,2.29,0,1.09,.42,.92,light],[.02,2.56,0,.63,.26,.69,tip]];
  for(let i=0;i<9;i++){
    const a=i*2.4;
    const r=i%3===0?.76:.59;
    const size=.44+.15*Math.cos(a);
    blocks.push([r*Math.sin(a),1.48+(i%3)*.34,r*Math.cos(a),size,.43,size,[mid,mid,light][i%3]]);
  }
  blocks.push([-.38,2.45,-.2,.5,.35,.52,tip],[.41,2.19,.31,.43,.27,.46,light]);
  blockBatch(group,blocks.map(b=>b.map((v,i)=>i<6?v*scale:v)),true);
}

const monarchs=[];
function decorateHaven() {
  const blocks=[];
  const box=(...args)=>blocks.push(args);
  const random=i=>{const v=Math.sin(i*655.3)*8356.21;return v-Math.floor(v)};
  // Meadows grow in drifts around the paths, not over the planting grid.
  for(const [x,z,r] of [[-7.8,4.6,1.65],[-4,5.4,.95],[-9.3,1.8,.73],[-6.1,-5.4,.62],
    [4.6,4.8,.95],[9,4.5,.98],[5.7,.72,.7],[9.2,-5,.69],[3.94,-5.27,.76],[-16.2,1.6,.85],[-15.7,-3.22,.6]]){
    for(let i=0;i<23;i++) {
      const px=x+r*(random(i+x)*2-1), pz=z+r*(random(i-z)*2-1), y=getTerrainHeight(px,pz);
      const h=.08+random(i+z)*.17;
      box(px,y+h/2,pz,.08,h,.08, i%2?0x43833e:0x68983b);
      box(px+.06,y+.05,pz,.10,.1,.06,0x488949);
      if(i%3===0) box(px,y+h,pz,.145,.125,.14,[0xffad30,0xfff3d4,0xf55d62,0xef91b3][i%4]);
    }
  }
  for(const [x,z] of [[-7.5,4.6],[-5.3,-4.5],[4.4,4.6],[-15.9,.8]]){
    const butterfly=new THREE.Sprite(new THREE.SpriteMaterial({map:SPRITE_TEX.monarch,alphaTest:.15}));
    islandGroup.add(butterfly);
    monarchs.push({x,z,mesh:butterfly});
  }
  // Timber rails, cottage beams, window frames and a flower-lined porch.
  for(let i=0;i<6;i++) for(const [x,z] of [[-9,-5.8],[3+i*1.2,5.8]]){
    box(x<0?x+i*1.2:x,.91,z,1.23,.15,.09,0x98603a);
  }
  for(let i=0;i<8;i++) if(i!==4 && i!==3) box(-9.6,.91,-5.2+i*1.2,.1,.15,1.22,0x98603a);
  for(const x of [5.21,6.21,6.99,7.99]) box(x,2.01,-2.615,.115,1.82,.14,0x613629);
  box(6.6,2.87,-2.6,2.85,.145,.17,0x623223);
  box(6.6,1.16,-2.45,.95,.12,.44,0x805037);
  box(6.6,2.33,-2.52,.96,.12,.34,0x763d28);
  for(const x of [5.72,7.48]){
    box(x,2.12,-2.565,.05,.55,.045,0x623223);
    box(x,2.12,-2.565,.55,.05,.045,0x623223);
    for(const side of [-1,1]) box(x+side*.34,2.12,-2.588,.17,.57,.09,0x286660);
  }
  // Broken rock strata and snow lips, kept clear of the falling water.
  for(const [top,front,width] of [[2.2,-9,6.95],[4,-10,5.15],[5.8,-10.8,4],[7.5,-11.4,2.94]]){
    for(let i=0;i<30;i++){
      const x=(i%2?-1:1)*(1+random(i*top)*(width-1.2));
      const h=.08+random(i-front)*.26;
      box(x,top-.23-random(i+front)*1.24,front,.26+random(i)*.44,h,.11,[0x647987,0x526a7d,0x4d6779,0x7b8d95][i%4]);
    }
    for(let i=1;i<width-.3;i+=.54)for(const sign of [-1,1]){
      const h=.13+.4*random(i*sign+top);
      box(i*sign,top-h/2+.03,front,.55,h,.28,top>5?0xb6d6e1:0x468358);
    }
  }
  blockBatch(islandGroup,blocks);
}
function animateMonarchs(t) {
  monarchs.forEach(({mesh,x,z},i)=>{
    const a=t*1.36+i*7;
    mesh.position.set(x+Math.cos(a),1.2+.2*Math.sin(a*3),z+.5*Math.sin(2*a));
    mesh.scale.set(.38*(.28+.72*Math.abs(Math.cos(t*12+i))),.3,1);
    mesh.material.rotation=.24*Math.sin(a*3);
  });
}

// BoxGeometry emits one draw group per face. Group the four identical walls.
function batchDeckFaces(root,deck,sakura) {
  root.traverse(obj=>{
    if(obj.material!==deck && obj.material!==sakura) return;
    const g=obj.geometry;
    if(g.groups.length!==6) return;
    const old=g.index.array.slice();
    [0,1,4,5,2,3].forEach((face,i)=>g.index.array.set(old.subarray(face*6,face*6+6),i*6));
    g.clearGroups();
    g.addGroup(0,24,0);g.addGroup(24,6,2);g.addGroup(30,6,3);
  });
}

// Pick a clear shoulder view on demand. Probe at chest and head height to
// avoid framing flags or a tree directly in front of the player.
function farmerView() {
  const origin=farmerObj.group.getWorldPosition(new THREE.Vector3());
  const ray=new THREE.Raycaster();
  ray.near=.15;
  ray.far=8.6;
  const objects=interactables.filter(m=>m.userData.kind!=='plot' && canTarget(m.userData));
  for(const polar of [1.02,.72,.45]){
    for(const delta of [0,.74,-.74,1.48,-1.48,2.25,-2.25,Math.PI]){
      const azimuth=camState.azimuth+delta;
      const direction=new THREE.Vector3().setFromSphericalCoords(1,polar,azimuth);
      if([.55,1.18].every(height=>{
        ray.set(origin.clone().add(new THREE.Vector3(0,height,0)),direction);
        return !ray.intersectObjects(objects,false).length;
      })) return {polar,azimuth};
    }
  }
  return {polar:.56,azimuth:camState.azimuth};
}
