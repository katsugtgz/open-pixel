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
      const right=y<49?59:y<54?60:y<62?61:y<69?62:59;
      ctx.clearRect(0,y,left,1);
      ctx.clearRect(right,y,88-right,1);
    }
  },88);
  function sleeve(skin){
    return makePixelTexture(ctx=>{
      ctx.fillStyle='#402728';ctx.fillRect(0,1,8,14);
      ctx.fillStyle='#683230';ctx.fillRect(1,0,6,16);
      ctx.fillStyle='#9a3631';ctx.fillRect(1,1,5,skin?9:14);
      ctx.fillStyle='#c65b49';ctx.fillRect(2,1,3,skin?7:13);
      if(skin){
        ctx.fillStyle='#ac6748';ctx.fillRect(1,10,6,5);
        ctx.fillStyle='#f1b186';ctx.fillRect(2,11,4,4);
        ctx.fillStyle='#f8c691';ctx.fillRect(2,11,2,3);
      }
    },16);
  }
  const upper=sleeve(false), lower=sleeve(true);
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
  const arms=[0,1].map(i=>[sprite(upper,1,.96),sprite(lower,1,.96)]);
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
  function segment(sprite,a,b){
    const dx=b[0]-a[0],dy=b[1]-a[1];
    anchor(sprite,a[0],a[1],.045);
    sprite.material.rotation=Math.atan2(dx,-dy);
    // The colored sleeve is half the 16px tile width.
    sprite.scale.set(.252,(Math.hypot(dx,dy)+.038)*1.065,1);
    sprite.visible=true;
  }
  [axeLowerGrip,axeUpperGrip].forEach(([u,v],i)=>{
    const dx=(flip(u)-tool.center.x)*tool.scale.x,dy=(v-tool.center.y)*tool.scale.y;
    const grip=[cx*dir+dx*c-dy*s,cy+dx*s+dy*c];
    const shoulderX=(i===0?-.185:.185)*dir,shoulderY=.59-.42*bend;
    const shoulder=[shoulderX*l-shoulderY*r,shoulderY*l+shoulderX*r];
    const elbow=[shoulder[0]+(grip[0]-shoulder[0])*.43+dir*(i===0?-.054:.045),
        shoulder[1]+(grip[1]-shoulder[1])*.48-(i===0?.118:.075)];
    segment(rig.arms[i][0],shoulder,elbow);
    segment(rig.arms[i][1],elbow,grip);
    const glove=rig.hands[i];
    anchor(glove,grip[0],grip[1],.091);
    glove.scale.set(.203,.203,1);
    glove.material.rotation=tool.material.rotation-dir*.22;
    glove.visible=true;
  });
}
function hideAxeGrip(rig) {
  if(rig)for(const part of [...rig.arms.flat(),...rig.hands])part.visible=false;
}
