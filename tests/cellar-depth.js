// Pixel-level occlusion gate. The player approaches through ordinary controls.
// A separate synthetic geometry fixture checks behind a barrel, outside the aisle.
const assert=require('node:assert/strict');
const {session}=require('./play');
session(async ({page,act,shot})=>{
  await act(['key','v']);
  await act(['click','[data-page=farm]']);
  await act(['click','[data-action=cottage]']);
  await act(['click','[data-station=cellar]']);
  await act(['key','w',250]);
  assert.deepEqual(await page.evaluate(()=>cottageRoom.position),[255,112]);
  await shot('near-barrel');
  const rows=await page.evaluate(()=>{
    const a=district.current, body=a.body, view=a.view, color=body.material.color.clone();
    const w=450,h=320, target=new THREE.WebGLRenderTarget(w,h);
    const read=()=>{const p=new Uint8Array(4*w*h);renderer.render(a.world,view);renderer.readRenderTargetPixels(target,0,0,w,h,p);return p;};
    const before=renderer.getRenderTarget(), oldActor=a.actor.position.clone(), yaw=a.yaw;
    const layers=view.layers.mask, layer=body.layers.mask, rows=[];
    const footprint=solo=>{
      if(solo){view.layers.set(30);body.layers.enable(30);}
      body.material.color.setHex(0x000000);const dark=read();
      body.material.color.setHex(0xffffff);const light=read();
      view.layers.mask=layers;body.layers.mask=layer;
      let hits=0;
      for(let i=0;i<4*w*h;i+=4)if(Math.abs(dark[i]-light[i])+Math.abs(dark[i+1]-light[i+1])+Math.abs(dark[i+2]-light[i+2])>10)hits++;
      return hits;
    };
    try{
      renderer.setRenderTarget(target);
      for(const angle of [0.16,-.56,.56]){
        a.yaw=angle;
        for(const [label,x,z] of [['near',3.8,-.7],['behind',4,-2.7]]){
          district.step(0,x,z,1,false,null);
          const full=footprint(true),visible=footprint(false);
          rows.push({angle,label,full,visible,fraction:visible/full});
        }
      }
    }finally{
      renderer.setRenderTarget(before);view.layers.mask=layers;body.layers.mask=layer;
      body.material.color.copy(color);a.yaw=yaw;district.step(0,oldActor.x,oldActor.z,1,false,null);
      target.dispose();
    }
    return rows;
  });
  console.table(rows);
  for(const r of rows){
    assert(r.full>150,'Nonempty farmer silhouette at '+r.angle);
    if(r.label==='near')assert(r.fraction>.98,'A farmer on the near aisle is clipped: '+r.fraction);
    else assert(r.fraction<.92,'The rear barrel must hide the actor: '+r.fraction);
  }
}).catch(e=>{console.error(e);process.exitCode=1;});
