// Regression captured by independent QA: prove the actual rendered face is not covered by DOM.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {session}=require('./play');
const sha=crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname,'../public/index.html'))).digest('hex');
if(process.env.EXPECTED_SHA)assert.equal(sha,process.env.EXPECTED_SHA);
session(async({page,act,snapshot,shot,dir})=>{
 const evade=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden,null,{timeout:30000});
 const tap=s=>page.locator(s).tap();
 const hit=async id=>{const pt=(await snapshot()).targets[id].click;await page.touchscreen.tap(...pt);await evade();};
 if(!await page.locator('#camBarPanel').isVisible())await tap('#btnToggleCamBar');
 await tap('[data-cam="trailhead"]');await evade();await hit('reserveGate:0');await tap('#reserveNav summary');await tap('[data-reserve-way=grove]');await evade();
 const tree=Object.entries((await snapshot()).targets).find(([k,o])=>k.startsWith('tree:')&&o.x===37&&o.z===-1.7)[0];
 if(!await page.locator('[data-tool="axe"]').isVisible())await tap('[data-hotbar-cat="tools"]');
 await tap('[data-tool="axe"]');await hit(tree);await hit(tree);await hit(tree);
 await page.waitForFunction(()=>!byId('resourceFocus').hidden&&byId('resourceFocus').innerText.includes('Regrows in'));
 const out=await page.evaluate(()=>{
   const panel=byId('resourceFocus'),rect=panel.getBoundingClientRect(),body=farmerObj.sprite,gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
   const render=()=>{renderer.render(scene,camera);const bytes=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;};
   let withActor,withoutActor;const visible=body.visible;
   try{withActor=render();body.visible=false;withoutActor=render();}finally{body.visible=visible;renderer.render(scene,camera);}
   let ymin=h,ymax=0,mask=[];
   for(let j=0;j<w*h;j++){const i=j*4,diff=Math.abs(withActor[i]-withoutActor[i])+Math.abs(withActor[i+1]-withoutActor[i+1])+Math.abs(withActor[i+2]-withoutActor[i+2]);if(diff<15)continue;
   const y=innerHeight*(h-1-Math.floor(j/w))/h,x=innerWidth*(j%w)/w;ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);mask.push([x,y]);}
   const head=mask.filter(([,y])=>y<=ymin+(ymax-ymin)*.40);
   const covered=head.filter(([x,y])=>x>=rect.left&&x<=rect.right&&y>=rect.top&&y<=rect.bottom);
   return {headPixels:head.length,coveredHead:covered.length,percent:100*covered.length/head.length,ymin,ymax,panel:rect.toJSON()};
 });
 await shot('stump-head');
 fs.writeFileSync(path.join(dir,'face-coverage.json'),JSON.stringify({sha,viewport:[390,844],...out},null,2));
 assert(out.headPixels>300,'Too few genuine visible head pixels '+JSON.stringify(out));
 assert(out.percent<=1,'Resource UI covers face '+JSON.stringify(out));
},{hasTouch:true,viewport:{width:390,height:844}}).then(()=>console.log('PASS face-label '+sha)).catch(e=>{console.error(e);process.exitCode=1});
