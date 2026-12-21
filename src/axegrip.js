// The axe has two fixed grips on the wooden shaft of the 68px tool art.
// Local XY is the same camera-facing plane Three uses for this tool sprite.
const axeLowerGrip=[13.5/68,16.5/68], axeUpperGrip=[27.5/68,29.5/68];
function axeGripRig(f) {
  if(f.axeGrip)return f.axeGrip;
  const image=SPRITE_TEX.farmerIdle.image;
  if(!image)return null;
  SPRITE_TEX.farmerAxeTorso=makePixelTexture(ctx=>{
    ctx.drawImage(image,0,0,88,88);
    // Keep the jacket and overalls; replace the pose's arms and held greenery.
    for(let y=46;y<82;y++){
      const left=y<49?35:y<52?37:y<66?36:y<72?33:32;
      // The original outer palm occupies x >= 57 at y 59–68.
      // Keep the jacket edge at x 56; only the rig draws hands.
      const right=y<49?59:y<54?60:y<59?61:y<69?57:59;
      ctx.clearRect(0,y,left,1);
      ctx.clearRect(right,y,88-right,1);
    }
  },88);
  const fist=makePixelTexture(ctx=>{
    ctx.fillStyle='#51312b';ctx.fillRect(1,2,6,4);ctx.fillRect(2,1,4,6);
    ctx.fillStyle='#a86144';ctx.fillRect(2,2,4,4);
    ctx.fillStyle='#efb181';ctx.fillRect(2,2,3,3);
    ctx.fillStyle='#ffd4a2';ctx.fillRect(3,2,2,1);
    ctx.fillStyle='#ce8d62';ctx.fillRect(5,3,1,2);
  },8);
  function sprite(map,order,cy=.5){
    const o=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,alphaTest:.1,depthWrite:false}));
    o.renderOrder=order;o.center.set(.5,cy);o.visible=false;f.group.add(o);
    return o;
  }
  // One continuous nearest-neighbor cloth silhouette per arm, under its fist.
  const arms=[0,1].map(i=>[sprite(makePixelTexture(()=>{},88),1+i*.1)]);
  for(const [arm] of arms){
    arm.raster=arm.material.map.image.getContext('2d').createImageData(88,88);
  }
  const hands=[sprite(fist,3),sprite(fist,3)];
  return f.axeGrip={arms,hands};
}
function poseAxeGrip(rig,tool,anchor,dir,lean,bend,wind,drive){
  // Keep the rear swing close to the shoulder, clear of the oak canopy.
  const cx=.52-.85*wind-.17*drive,cy=.42+.42*wind+.09*drive;
  const flip=u=>dir<0?1-u:u;
  const c=Math.cos(tool.material.rotation),s=Math.sin(tool.material.rotation);
  const l=Math.cos(lean),r=Math.sin(lean);
  tool.center.set(flip(axeLowerGrip[0]),axeLowerGrip[1]);
  anchor(tool,cx*dir,cy,.065);
  [axeLowerGrip,axeUpperGrip].forEach(([u,v],i)=>{
    const dx=(flip(u)-tool.center.x)*tool.scale.x,dy=(v-tool.center.y)*tool.scale.y;
    const grip=[cx*dir+dx*c-dy*s,cy+dx*s+dy*c];
    // Root the sleeve inside the original jacket. Pull the bend slightly
    // toward the ribcage, rather than hinging both arms into the same U.
    const shoulderX=(i===0?-.135:.148)*dir,shoulderY=.57-.42*bend;
    const shoulder=[shoulderX*l-shoulderY*r,shoulderY*l+shoulderX*r];
    const elbow=[
      shoulder[0]+(grip[0]-shoulder[0])*.48-dir*(i===0?.076:.063),
      shoulder[1]+(grip[1]-shoulder[1])*.47-(i===0?.114:.08)+wind*.052
    ];
    const sleeve=rig.arms[i][0];
    anchor(sleeve,0,.66,.044+i*.004);
    sleeve.scale.set(1.54,1.54,1);
    paintAxeSleeve(sleeve,shoulder,elbow,grip,dir,i);
    sleeve.visible=true;
    const glove=rig.hands[i];
    anchor(glove,grip[0],grip[1],.091);
    glove.scale.set(.203,.203,1);
    glove.material.rotation=tool.material.rotation-dir*.22;
    glove.visible=true;
  });
}
const axeClothPalette=[
  [[63,36,37],[108,48,45],[148,66,54],[181,88,67]],
  [[70,41,42],[130,55,49],[171,74,59],[197,95,73]]
];
function paintAxeSleeve(sprite,a,b,c,dir,i){
  const size=88, pixelsPerUnit=size/1.54;
  const uv=([x,y])=>[44+x*pixelsPerUnit,44+(.66-y)*pixelsPerUnit];
  const [start,bend,end]=[a,b,c].map(uv);
  // Interpolate short segments along a curved fabric silhouette; overlapping
  // widths give a rounded shoulder and elbow and a snug, shaded cuff.
  const points=Array.from({length:9},(_,j)=>{
    const t=j/8,u=1-t;
    return [u*u*start[0]+2*u*t*bend[0]+t*t*end[0],u*u*start[1]+2*u*t*bend[1]+t*t*end[1]];
  });
  const marks=points.slice(0,-1).map(([x,y],j)=>{
    const dx=points[j+1][0]-x,dy=points[j+1][1]-y;
    return [x,y,dx,dy,Math.max(.001,dx*dx+dy*dy)];
  });
  const data=sprite.raster.data;
  data.fill(0);
  const pal=axeClothPalette[i];
  const bound=k=>[Math.max(0,Math.floor(Math.min(...points.map(p=>p[k]))-5)),
                Math.min(size-1,Math.ceil(Math.max(...points.map(p=>p[k]))+5))];
  const [x0,x1]=bound(0),[y0,y1]=bound(1);
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
    let best=Infinity, along=0;
    for(let j=0;j<marks.length;j++){
      const [sx,sy,dx,dy,len]=marks[j];
      const local=Math.max(0,Math.min(1,((x+.5-sx)*dx+(y+.5-sy)*dy)/len));
      const d=(x+.5-sx-dx*local)**2+(y+.5-sy-dy*local)**2;
      if(d<best){best=d;along=(j+local)/marks.length;}
    }
    const radius=(i===0?3.45:4.08)-along*(i===0?1.55:1.9);
    if(best>radius*radius)continue;
    const edge=Math.sqrt(best);
    const shade=edge>radius-.9?0:along>.82?1:edge>radius-1.8||x*dir>points[Math.round(along*8)][0]*dir?2:3;
    const offset=(y*size+x)*4;
    data.set(pal[shade],offset);
    data[offset+3]=255;
  }
  const texture=sprite.material.map;
  texture.image.getContext('2d').putImageData(sprite.raster,0,0);
  texture.needsUpdate=true;
}
function hideAxeGrip(rig) {
  if(rig)for(const part of [...rig.arms.flat(),...rig.hands])part.visible=false;
}
