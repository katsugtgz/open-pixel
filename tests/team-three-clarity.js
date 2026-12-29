'use strict';
// Regression probes enter through the actual Home Lift, ferry and Village. The
// story fixtures only position the letter counter; they use the public importer.
const assert=require('node:assert/strict'), fs=require('node:fs');
const {session}=require('./play');
const task=process.argv[2]||'story';
process.env.REPORT ||= 'test-results/team-three-clarity/'+task;
async function story({act,page,shot}){
  const click=sel=>act(['click',sel]);
  async function read(n){
    await click('#villageButton');await click('[data-page=stories]');
    const s=await page.locator('#skyIllustration').innerText();
    await shot('letters-'+n); return {copy:s,routes:await page.locator('[data-action=fly]').count()};
  }
  async function fixture(n){
    await click('#closeMarket');await click('#btnOpenGameMenu');await click('[data-menu-tab=studios]');await click('#btnToggleEngine');
    const [d]=await Promise.all([page.waitForEvent('download'),click('#btnEngineExportJson')]);
    const data=JSON.parse(fs.readFileSync(await d.path())); data.village.rep=n;data.village.story=n===6?{mira:2,pip:2,flint:2}:{mira:3,pip:3,flint:3};
    const [p]=await Promise.all([page.waitForEvent('filechooser'),click('#engineDock label:has(#engineImportInput)')]);
    const next=page.waitForEvent('load');await p.setFiles({name:'qa-story-progress.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});await next;
    await page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
  }
  const a=await read(0);await fixture(6);const b=await read(6);await fixture(9);const c=await read(9);
  console.log(JSON.stringify({a,b,c}));assert.deepEqual([a.routes,b.routes,c.routes],[0,4,4]);
  assert.match(a.copy,/0\/9 stories/);assert.match(a.copy,/0\/6 letters/);
  assert.match(b.copy,/6\/9 stories/);assert.match(b.copy,/3 letters? (left|remain)/i);
  assert.match(c.copy,/all nine stories complete/i);assert.doesNotMatch(c.copy,/sky lanes are open/i);
}
async function landing({page,act,shot}){
  await act(['camera','trailhead']);await act(['hit','reserveGate:0']);
  await act(['click','#reserveNav summary']);await act(['click','[data-reserve-way=dock]']);await act(['hit','reserveGate:1']);await shot('home-lift-arrival');
  const score=await page.evaluate(()=>{
    const p=farmerObj.sprite,mat=p.material,w=720,h=480,target=new THREE.WebGLRenderTarget(w,h);
    const old=renderer.getRenderTarget(),c=mat.color.clone(),cam=camera.layers.mask,layer=p.layers.mask;
    function render(){const a=new Uint8Array(w*h*4);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,w,h,a);return a}
    function measure(solo){if(solo){camera.layers.set(30);p.layers.enable(30)}mat.color.setHex(0);const a=render();mat.color.setHex(0xffffff);const b=render();camera.layers.mask=cam;p.layers.mask=layer;const out=new Set();
      for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>14)out.add(i/4);return out;}
    try{renderer.setRenderTarget(target);const whole=measure(true),now=measure(false),ys=[...whole].map(i=>Math.floor(i/w));const lo=Math.min(...ys),hi=Math.max(...ys);
      const head=[...whole].filter(i=>Math.floor(i/w)>lo+.48*(hi-lo));return {pos:[farmerObj.x,farmerObj.z],depth:mat.depthTest,head:head.length,uncovered:head.filter(i=>now.has(i)).length/head.length};}
    finally{mat.color.copy(c);p.layers.mask=layer;camera.layers.mask=cam;renderer.setRenderTarget(old);target.dispose();renderer.render(scene,camera)}
  });console.log(JSON.stringify(score));assert(score.depth && score.head>=100);assert(score.uncovered>=.98,'Home lift hid head at arrival: '+JSON.stringify(score));
}
async function garden({page,act,shot}){
  await act(['key','v']);await act(['click','[data-page=travel]']);await act(['click','[data-action=travel][data-key=bramble]']);
  await page.waitForTimeout(400);
  const points=await page.evaluate(()=>Array.from({length:6},(_,i)=>district.project('bed:'+i)));
  console.log(JSON.stringify(points));await shot('arrival-tall');
  assert(points.every(p=>p.visible&&p.x>=10&&p.x<=380),'Six physical beds must be visible and tappable, not just in a menu: '+JSON.stringify(points));
  await page.touchscreen.tap(points[0].x,points[0].y);
  await page.waitForFunction(()=>brambleGarden.beds[0].status==='planted');
}
async function field({page,act,shot}){
  await act(['tool','seed_carrot']);await act(['camera','farm']);
  const samples=await page.evaluate(()=>{
    const p=plots[20],ray=new THREE.Raycaster(),cameraSpace=new THREE.Vector2(),point=new THREE.Vector3();
    const out=[]; for(const dx of [-.4,0,.4])for(const dz of [-.4,0,.4]){
      point.set(p.x+dx,.59,p.z+dz).project(camera);
      const x=Math.round((1+point.x)*innerWidth/2),y=Math.round((1-point.y)*innerHeight/2);
      ray.setFromCamera(cameraSpace.set(2*x/innerWidth-1,1-2*y/innerHeight),camera);
      const hit=ray.intersectObjects(interactables,false).find(o=>canTarget(o.object.userData))?.object.userData;
      out.push({x,y,id:hit?.node?.type||hit?.kind,plot:hit?.plot?.index,canvas:document.elementFromPoint(x,y)===byId('webglCanvas')});
    }return out;
  });
  console.log(JSON.stringify(samples));await shot('farm-and-lift');
  assert(samples.every(q=>q.id==='plot' && q.plot===20 && q.canvas),'Bed 20 must win clicks at its centre and corners in the Farm view');
  await page.mouse.click(samples[4].x,samples[4].y);
  await page.waitForFunction(()=>plots[20].cropType==='carrot');
  assert.equal((await act(['state'])).gold,154,'Exactly one carrot was planted, not a lift trip');
}
session(({story,landing,garden,field})[task],task==='garden'?{hasTouch:true,viewport:{width:390,height:844}}:{})
  .then(()=>console.log('PASS '+task)).catch(e=>{console.error(e);process.exitCode=1});
