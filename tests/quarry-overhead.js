'use strict';
// User-reported overhead view beside the western Starfall shale bench. The
// player's feet must be in front of the bench; a foreground wall must still win.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {session}=require('./play');
session(async({page,act,shot,dir})=>{
 await act(['camera','quarry']);
 const target=await page.evaluate(()=>{
   const pt=new THREE.Vector3(-20.386,.75+islandGroup.position.y,-11.172).project(camera);
   const x=(pt.x+1)*innerWidth/2,y=(1-pt.y)*innerHeight/2;
   return {x,y,canvas:document.elementFromPoint(x,y)===byId('webglCanvas')};
 });
 assert(target.canvas,'Ground tap must not hit HUD');await page.mouse.click(target.x,target.y);
 await page.waitForFunction(()=>Math.hypot(farmerObj.x+20.386,farmerObj.z+11.172)<.12&&!farmerObj.walking,null,{timeout:75000});
 await page.keyboard.press('f');await page.waitForFunction(()=>!gsap.getTweensOf(camState).length);
 async function orbit(az,polar){
   const [dx,dy]=await page.evaluate(([a,p])=>[(camState.azimuth-a)/.0072,(camState.polar-p)/.0065],[az,polar]);
   await page.mouse.move(515,330);await page.mouse.down({button:'right'});await page.mouse.move(515+dx,330+dy,{steps:6});await page.mouse.up({button:'right'});
 }
 await orbit(-Math.PI/4,.15);await page.mouse.move(520,335);await page.mouse.wheel(0,-350);await page.waitForTimeout(170);
 async function measure(name,referenceWall=false){
   const row=await page.evaluate(wall=>{
     const p=farmerObj.sprite,mat=p.material,w=660,h=440,t=new THREE.WebGLRenderTarget(w,h);
     const orig=renderer.getRenderTarget(),col=mat.color.clone(),layers=camera.layers.mask,sl=p.layers.mask;let screen;
     const bytes=()=>{const a=new Uint8Array(w*h*4);renderer.render(scene,camera);renderer.readRenderTargetPixels(t,0,0,w,h,a);return a;};
     function mask(solo){if(solo){camera.layers.set(30);p.layers.enable(30)}
       mat.color.setHex(0);const a=bytes();mat.color.setHex(0xffffff);const b=bytes();camera.layers.mask=layers;p.layers.mask=sl;
       const s=new Set();for(let j=0;j<a.length;j+=4)if(Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2])>16)s.add(j/4);return s;
     }
     try{if(wall){const aim=p.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.45,0));screen=new THREE.Mesh(new THREE.PlaneGeometry(6,6),new THREE.MeshBasicMaterial({color:0x35291c,side:THREE.DoubleSide}));screen.position.copy(camera.position).lerp(aim,.45);screen.quaternion.copy(camera.quaternion);scene.add(screen);}
       renderer.setRenderTarget(t);const ref=[...mask(true)],visible=mask(false),rows=ref.map(i=>Math.floor(i/w)),lo=Math.min(...rows),hi=Math.max(...rows);
       // The stock sprite is an exact same-frame comparator outside this fix.
       const stock=new THREE.SpriteMaterial().copy(mat);let changed=0;
       try{const post=bytes();p.material=stock;const pre=bytes();
         for(let i=0;i<post.length;i+=4)if(post[i]!==pre[i]||post[i+1]!==pre[i+1]||post[i+2]!==pre[i+2])changed++;
       }finally{p.material=mat;stock.dispose();}
       const face=ref.filter(i=>{const y=(Math.floor(i/w)-lo)/(hi-lo);return y>.46&&y<.83;});return {changed,full:ref.length,face:face.length,clear:face.filter(i=>visible.has(i)).length/face.length,total:visible.size/ref.length,depth:mat.depthTest,x:farmerObj.x,z:farmerObj.z,az:camState.azimuth,polar:camState.polar};
     }finally{if(screen){scene.remove(screen);screen.geometry.dispose();screen.material.dispose();}p.layers.mask=sl;camera.layers.mask=layers;mat.color.copy(col);renderer.setRenderTarget(orig);t.dispose();renderer.render(scene,camera);}
   },referenceWall);if(!referenceWall)await shot(name);return row;
 }
 const overhead=await measure('overhead'),wall=await measure('near-wall',true);
 await orbit(-.65,.23);const right=await measure('overhead-right');
 await orbit(-.83,.19);const left=await measure('overhead-left');
 await orbit(-Math.PI/4,.90);const standard=await measure('standard');
 await orbit(Math.PI*.75,.16);const behind=await measure('opposite-side');
 const out={overhead,right,left,wall,standard,behind};fs.writeFileSync(dir+'/visibility.json',JSON.stringify(out,null,2));console.log(JSON.stringify(out));
 assert(overhead.depth&&wall.clear<.02,'A nearer wall must occlude normally');
 assert.equal(standard.changed,0,'Ordinary camera changed a pixel compared with stock rendering');
 assert.equal(behind.changed,0,'Camera beyond the rock changed a pixel compared with stock rendering');
 for(const q of [overhead,left,right])assert(q.face>=300&&q.clear>=.97,'Reachable front-of-bench face obscured: '+JSON.stringify(q));
},{viewport:{width:1100,height:800}}).catch(e=>{console.error(e);process.exitCode=1;});
