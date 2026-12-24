'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require(process.env.PLAYWRIGHT || 'playwright');
const source=path.resolve(process.env.BUNDLE || path.join(__dirname,'../public/index.html'));
const root=path.resolve(process.env.REPORT || path.join(__dirname,'../test-results/copperwick-face'));
fs.mkdirSync(root,{recursive:true});
const hash=()=>crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const expect=process.env.EXPECT_SHA || hash();
const compact=process.env.MOBILE==='1';
const viewport=compact?{width:390,height:844}:{width:1240,height:734};
const label=process.env.LABEL || (compact?'touch':'desktop');
const file=n=>path.join(root,label+'-'+n);
(async()=>{
 assert.equal(hash(),expect);
 const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL || (fs.existsSync('/Applications/Google Chrome.app')?'chrome':undefined),args:['--enable-unsafe-swiftshader']});
 const page=await browser.newPage({offline:true,viewport,hasTouch:compact});
 const errors=[],rows=[],actions=[];
 page.on('pageerror',e=>errors.push(e.message));const shot=async id=>page.screenshot({path:file(id+'.png')});
 const press=async(key,delay)=>{await page.keyboard.press(key,{delay});actions.push({key,delay});};
 const spawn=async()=>{
   await page.goto(pathToFileURL(source).href);
   await page.waitForFunction(()=>document.body.dataset.ready&&renderer.info.render.calls>0);
   await page.locator('#villageButton').click();
   await page.locator('[data-page="travel"]').click();
   await page.locator('[data-action="travel"][data-key="copper"]').click();
   await page.locator('#visitName').waitFor();
   assert.equal(await page.locator('#visitName').innerText(),'Copperwick');
   await page.waitForFunction(()=>district.current?.kind==='yard' && !journey.walking);
 };
 function measure(synthetic){
   const a=district.current,p=a.body,view=a.view,eye=view.layers.mask,actor=p.layers.mask;
   const base=p.material.color.clone(),before=renderer.getRenderTarget(),beforeX=a.actor.position.x,beforeZ=a.actor.position.z;
   const W=620,H=Math.round(W*innerHeight/innerWidth),buf=new THREE.WebGLRenderTarget(W,H);
   function draw(){const b=new Uint8Array(W*H*4);renderer.render(a.world,view);renderer.readRenderTargetPixels(buf,0,0,W,H,b);return b;}
   function mask(solo){
     if(solo){view.layers.set(30);p.layers.enable(30);}
     p.material.color.setHex(0);const b=draw();p.material.color.setHex(0xffffff);const w=draw();
     view.layers.mask=eye;p.layers.mask=actor;
     const result=new Set();
     for(let i=0;i<b.length;i+=4)if(Math.abs(w[i]-b[i])+Math.abs(w[i+1]-b[i+1])+Math.abs(w[i+2]-b[i+2])>12)result.add(i>>2);
     return result;
   }
   try{
     if(synthetic)district.step(0,0,-4.25,1,false,null);
     const pose={x:a.actor.position.x,z:a.actor.position.z,yaw:a.yaw,mesh:p.type};
     renderer.setRenderTarget(buf);
     const ref=mask(true),actual=mask(false),ys=[...ref].map(i=>Math.floor(i/W));
     assertSize(ref.size);
     function assertSize(n){if(n<80)throw new Error('Test actor outside camera or too few reference pixels: '+n);}
     const min=Math.min(...ys),max=Math.max(...ys),cut=min+(max-min)*.54;
     const head=[...ref].filter(i=>Math.floor(i/W)>=cut);
     const feet=[...ref].filter(i=>Math.floor(i/W)<cut);
     return {...pose,head:head.filter(i=>actual.has(i)).length,headRef:head.length,
       body:feet.filter(i=>actual.has(i)).length,bodyRef:feet.length,
       faceFraction:head.filter(i=>actual.has(i)).length/head.length,synthetic};
   }finally{
     p.material.color.copy(base);renderer.setRenderTarget(before);buf.dispose();
     if(synthetic)district.step(0,beforeX,beforeZ,1,false,null);
   }
 }
 async function sample(stage,synthetic=false){
   if(!synthetic)await shot(stage);
   const row=await page.evaluate(measure,synthetic);row.stage=stage;rows.push(row);console.log(JSON.stringify(row));
 }
 try{
   await spawn();await shot('arrival');
   await press('ArrowUp',2000);
   assert.equal(await page.locator('#visitName').innerText(),'Copperwick');
   await sample('threshold-straight');
   if(!compact){
     await page.mouse.move(720,434);await page.mouse.down();await page.mouse.move(810,434,{steps:8});await page.mouse.up();
     actions.push({pointerDrag:[720,434,810,434]});await sample('threshold-orbit-left');
     await page.mouse.move(810,434);await page.mouse.down();await page.mouse.move(636,434,{steps:8});await page.mouse.up();
     actions.push({pointerDrag:[810,434,636,434]});await sample('threshold-orbit-right');
     await press('ArrowDown',185);await sample('exterior-step-right');
     await sample('behind-wall-depth-oracle',true);
   }
   const xy=await page.evaluate(()=>district.project('door'));
   assert(xy?.visible);
   if(compact)await page.touchscreen.tap(xy.x,xy.y);else await page.mouse.click(xy.x,xy.y);
   actions.push({actualDoor:[xy.x,xy.y]});
   await page.waitForFunction(()=>district.current?.kind==='forge',null,{timeout:8000});
   assert.equal(await page.locator('#visitName').innerText(),'Lantern forge');
   await shot('entered-forge');
   await press('Escape',0);
   await page.waitForFunction(()=>district.current?.kind==='yard',null,{timeout:8000});
   assert.equal(await page.locator('#visitName').innerText(),'Copperwick');
   await shot('returned-yard');
   assert.equal(hash(),expect);
   assert.deepEqual(errors,[]);
   for(const r of rows){
     if(r.synthetic)assert(r.faceFraction<.85,'genuinely behind wall, normal depth must still hide the player');
     else assert(r.faceFraction>.94,'foreground head cut off at '+r.stage+': '+r.head+'/'+r.headRef);
   }
   console.log('PASS exact bundle, actual threshold and door inputs, visible foreground and preserved occlusion');
 } catch(e){console.error(e.stack);process.exitCode=1;}
 finally{
   fs.writeFileSync(file('report.json'),JSON.stringify({sha:hash(),viewport,rows,actions,errors,exit:process.exitCode||0},null,2));
   await browser.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
