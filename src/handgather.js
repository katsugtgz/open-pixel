// The two native hand-gather actions share timing but not hand height.
// In-flight work is transient: nothing may enter save/inventory before contact finishes.
let handGather=null;
const gatherMotion=matchMedia('(prefers-reduced-motion: reduce)');
const gatherTextures=new Map();

function handGatherKind(node){
  if(node.type==='mushroom' && node.label==='Crystal Mushroom')return 'mushroom';
  if(node.type==='beehive' && node.label==='Royal Beehive')return 'honey';
  return null;
}

function cancelHandGather(){
  const action=handGather;
  if(!action)return false;
  handGather=null;
  byId('resourceProgress').hidden=true;
  if(action.started!==null){
    queuedWalk=null;
    finishFarmerAction();
  }else if(action.walkId===walkQueueId && farmerObj.walking){
    walkQueueId++;
    gsap.killTweensOf(farmerObj);
    endStride();
  }
  return true;
}

function approachHandGather(node,kind){
  if(handGather?.node===node)return; // repeat taps do not replace intent, pose or clock
  cancelHandGather();
  if(farmerObj.acting || hasDialog() || activeCast || mailFlight)return;
  pendingPlots.length=0;
  queuedWalk=null;
  const action={node,kind,routing:true,walkId:null,started:null,progress:0};
  handGather=action;
  // Royal Beehive has a second hive in front of its left shoulder. Work
  // on the open side of the terrace first, so furniture cannot hide this pose.
  approachResource(node,kind==='honey'?.84:.72,()=>{
    if(handGather!==action)return;
    if(!node.ready || !node.group.parent || hasDialog() || Math.hypot(node.x-farmerObj.x,node.z-farmerObj.z)>1.3){
      cancelHandGather();return;
    }
    const f=farmerObj,v=state.village;
    const cost=economy.level(v,'farm')>=3?1:2;
    economy.recover(v,Date.now());
    if(v.energy<cost){
      cancelHandGather();
      showToast('Low energy · Eat from your bag, visit the fire or rest until tomorrow.','heart');
      return;
    }
    const dx=node.x-f.x,dz=node.z-f.z;
    const side=dx*Math.cos(camState.azimuth)-dz*Math.sin(camState.azimuth);
    if(Math.abs(side)>.04)f.facing=Math.sign(side);
    action.started=performance.now();
    f.acting=true;
  },kind==='honey'?1:0);
  action.routing=false;
  action.walkId=walkQueueId;
  if(!farmerObj.walking && action.started===null && handGather===action)cancelHandGather();
}

// Pose the existing farmer art, preserving the hat/face and feet. Rounded
// integer pixel runs describe a planted boot, folded denim knee and bare hand;
// no detached watering can, tool, or stretch-only treatment.
function handGatherTexture(kind,dir,bend,reach){
  const key=[kind,dir,bend,reach].join('/');
  if(gatherTextures.has(key))return gatherTextures.get(key);
  const img=SPRITE_TEX.farmerIdle.image;
  if(!img)return SPRITE_TEX.farmerIdle;
  const tex=makePixelTexture(ctx=>{
    if(dir<0){ctx.translate(88,0);ctx.scale(-1,1);}
    const box=(x,y,w,h,color)=>{ctx.fillStyle=color;ctx.fillRect(Math.round(x),Math.round(y),w,h);};
    const stroke=(a,b,w,t,color)=>{
      const n=Math.max(Math.abs(b[0]-a[0]),Math.abs(b[1]-a[1]),1);
      for(let i=0;i<=n;i++)box(a[0]+(b[0]-a[0])*i/n-w/2,a[1]+(b[1]-a[1])*i/n-t/2,w,t,color);
    };
    const ink='#39291f', navy='#355365', blue='#59879d', light='#6798aa';
    const low=kind==='mushroom';
    const drop=Math.round(bend*(low?19:14)/4),forward=Math.round(bend*9/4), stretch=reach/4;
    const behindHip=[40+forward,66+Math.round(drop*.25)],frontHip=[52+forward,67+Math.round(drop*.20)];
    const backKnee=[39+Math.round(bend*.75),74],frontKnee=[55+Math.round(bend*3.15),73];
    const bootBack=[39,81],bootFront=[55+Math.round(bend/1.5),81];
    stroke(behindHip,backKnee,10,9,ink);stroke(backKnee,bootBack,10,9,ink);
    stroke(behindHip,backKnee,8,7,navy);stroke(backKnee,bootBack,8,7,navy);
    stroke(frontHip,frontKnee,12,9,ink);stroke(frontKnee,bootFront,11,9,ink);
    stroke(frontHip,frontKnee,10,7,blue);stroke(frontKnee,bootFront,9,7,blue);
    box(frontKnee[0]-2,frontKnee[1]-3,5,2,light);
    ctx.drawImage(img,30,81,16,6,31,81,16,6);
    ctx.drawImage(img,53,81,16,6,49+Math.round(bend/1.5),81,16,6);
    // Lowered body passes in front of the rear leg, keeping the knee outline clear.
    ctx.drawImage(img,28,40,33,29,28+forward,40+Math.round(drop*.72),33,29-Math.round(drop*.39));
    const sideArm=[39+forward,54+Math.round(drop*.7)],braced=[49+forward,70+Math.round(drop*.25)];
    stroke(sideArm,braced,6,5,ink);stroke(sideArm,braced,4,3,'#8d453a');
    box(braced[0]-2,braced[1]-1,4,3,'#cf9167');
    // Same hair, eyes and brim; different body silhouette beneath it.
    ctx.drawImage(img,14,1,62,42,14+forward,1+drop,62,42);
    const shoulder=[57+forward,50+Math.round(drop*.7)];
    const hand=[64+Math.round(19*stretch),low?69+Math.round(stretch*5):62-Math.round(stretch*5)];
    const elbow=[Math.round((shoulder[0]+hand[0])/2)-1,Math.max(shoulder[1],hand[1])+3];
    stroke(shoulder,elbow,8,7,ink);stroke(shoulder,elbow,6,5,'#af5d4c');
    stroke(elbow,hand,6,6,ink);stroke(elbow,hand,4,4,'#d39371');
    box(hand[0]-1,hand[1]-2,4,3,'#edb689');
  },88);
  gatherTextures.set(key,tex);
  return tex;
}

function tickHandGather(now){
  const a=handGather;
  if(!a || a.started===null)return;
  const {node}=a;
  if(!node.ready || !node.group.parent || hasDialog() || journey.active || cottageRoom.active ||
     quarryRoom.active || state.remotionOpen || state.engineOpen ||
     Math.hypot(node.x-farmerObj.x,node.z-farmerObj.z)>1.3){
    cancelHandGather();return;
  }
  const p=Math.max(0,Math.min(1,(now-a.started)/790));
  a.progress=p;
  const f=farmerObj,still=gatherMotion.matches;
  if(p>=1){
    handGather=null;
    byId('resourceProgress').hidden=true;
    finishFarmerAction();
    awardWorldForage(node);
    return;
  }
  // In reduced motion keep one still contact pose instead of bending/reaching
  // through frames; the same progress and commit boundary stay in force.
  const bend=still?4:Math.round(4*Math.min(1,p/.30,(1-p)/.19));
  const hand=still?3:Math.round(4*Math.max(0,Math.min(1,(p-.16)/.43,(1-p)/.21)));
  f.spriteMat.map=bend ? handGatherTexture(a.kind,f.facing,bend,hand) : SPRITE_TEX.farmerIdle;
}
