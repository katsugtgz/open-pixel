// Reuse the original side-facing raster: hat, face, jacket, hands, and pack
// stay painted as before. Only the lower overalls and existing boots articulate.
const farmerStride = (() => {
  const frames=12;
  const stance=.56;
  const ease=t=>t*t*(3-2*t);
  function pose(phase,near){
    const p=(phase+(near?0:.5))%1;
    const ground=p<stance;
    const t=ground?p/stance:(p-stance)/(1-stance);
    const swing=ground?0:Math.sin(t*Math.PI);
    return {
      x:Math.round((near?48:43)+(ground?1-2*t:2*ease(t)-1)*10),
      y:(near?87:85)-Math.round(swing*5),
      swing
    };
  }
  function leg(ctx,img,step,near,weight){
    const hipX=near?49:42, hipY=62+weight, ankleY=step.y-5;
    const kneeX=hipX+(step.x-hipX)*.58+step.swing*3;
    const kneeY=Math.round((hipY+ankleY)/2)-Math.round(step.swing);
    for(let y=hipY;y<=ankleY;y++){
      const u=y<=kneeY?(y-hipY)/(kneeY-hipY):(y-kneeY)/(ankleY-kneeY);
      const x=Math.round(y<=kneeY?hipX+(kneeX-hipX)*u:kneeX+(step.x-kneeX)*u);
      const half=y<kneeY?5:4;
      ctx.fillStyle='#282324';ctx.fillRect(x-half,y,half*2,1);
      ctx.fillStyle=near?'#547595':'#35545c';ctx.fillRect(x-half+1,y,half*2-2,1);
      ctx.fillStyle=near?'#6284a6':'#4b6559';ctx.fillRect(x-1,y,2,1);
    }
    // These are the actual shoe pixels from the old step sprite, not vector art.
    if(near)ctx.drawImage(img,49,79,11,8,step.x-4,step.y-8,11,8);
    else ctx.drawImage(img,27,81,12,6,step.x-5,step.y-6,12,6);
  }
  function imageAt(progress,mirror){
    const img=SPRITE_TEX.farmerWalk?.image;
    if(!img)return orientedArt('farmerWalk',mirror);
    // progress counts footsteps; two steps are a full gait cycle. Begin in a
    // passing pose so short clicks turn into a step instead of a raised leap.
    const frame=Math.floor(((progress/2+.22)%1)*frames);
    const key='farmerStride'+frame;
    if(!SPRITE_TEX[key]){
      const phase=frame/frames;
      const weight=Math.round((1-Math.cos(phase*4*Math.PI))*.5);
      const tex=makePixelTexture(ctx=>{
        leg(ctx,img,pose(phase,false),false,weight);
        // The narrow lower edge of the original green pack stays behind the legs.
        for(let y=66;y<=79;y++){
          const w=y<70?41:y<74?39:y<78?37:35;
          ctx.drawImage(img,0,y,w,1,0,y+weight,w,1);
        }
        leg(ctx,img,pose(phase,true),true,weight);
        ctx.drawImage(img,0,0,88,66,0,weight,88,66);
      },88);
      tex.name=key;
      SPRITE_TEX[key]=tex;
    }
    return orientedArt(key,mirror);
  }
  return {imageAt};
})();
