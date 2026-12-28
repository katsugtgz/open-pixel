// Entry uses the ordinary ferry and a held Up key. The synthetic rear pose
// below separately proves that a wall still hides a truly occluded actor.
const assert=require('node:assert/strict');
const {session}=require('./play');
session(async({page,act,shot})=>{
  await act(['key','v']);await act(['click','[data-page=travel]']);await act(['click','[data-action=travel][data-key=bramble]']);
  await act(['key','ArrowUp',1750]);assert.equal(await page.evaluate(()=>journey.scene),'yard');
  const actual=await page.evaluate(()=>({x:district.current.actor.position.x,z:district.current.actor.position.z,where:journey.position}));
  await shot('actual-doorstep');
  const rows=await page.evaluate(({x,z})=>{
    const a=district.current,p=a.body,view=a.view,eye=view.layers.mask,actor=p.layers.mask;
    const yaw=a.yaw,base=p.material.color.clone(),before=renderer.getRenderTarget();
    const w=660,h=440,target=new THREE.WebGLRenderTarget(w,h),rows=[];
    function render(){const b=new Uint8Array(4*w*h);renderer.render(a.world,view);renderer.readRenderTargetPixels(target,0,0,w,h,b);return b}
    function mask(solo){if(solo){view.layers.set(30);p.layers.enable(30)}
      p.material.color.setHex(0);const black=render();p.material.color.setHex(0xffffff);const white=render();view.layers.mask=eye;p.layers.mask=actor;
      const result=new Set();for(let i=0;i<black.length;i+=4)if(Math.abs(white[i]-black[i])+Math.abs(white[i+1]-black[i+1])+Math.abs(white[i+2]-black[i+2])>12)result.add(i/4);
      return result;
    }
    try{renderer.setRenderTarget(target);
      for(const angle of [.11,-.50,.50])for(const [place,pos] of [['threshold',z],['step',z+.52],['behind',-4.28]]){
        a.yaw=angle;district.step(0,x,pos,1,false,null);const ref=mask(true),avail=mask(false),ys=[...ref].map(i=>Math.floor(i/w));
        const lo=Math.min(...ys),hi=Math.max(...ys),head=[...ref].filter(i=>Math.floor(i/w)>lo+(hi-lo)*.54);
        rows.push({angle,place,full:ref.size,face:head.filter(i=>avail.has(i)).length/head.length});
      }
    }finally{p.material.color.copy(base);renderer.setRenderTarget(before);a.yaw=yaw;district.step(0,x,z,1,false,null);target.dispose()}
    return rows;
  },actual);
  console.log('Actual keyboard stop',actual);console.table(rows);
  for(const r of rows){assert(r.full>100);if(r.place==='behind')assert(r.face<.90,'Rear wall must hide the actor');else assert(r.face>.95,'Near porch hides face at '+r.angle+'/'+r.place+': '+r.face);}
  await act(['approach','door']);assert.equal(await page.evaluate(()=>district.current.kind),'studio');
  await act(['key','Escape']);assert.equal(await page.evaluate(()=>district.current.kind),'yard');
}).catch(e=>{console.error(e);process.exitCode=1});
