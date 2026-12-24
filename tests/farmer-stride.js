'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {session}=require('./play');
const touch=process.env.STRIDE_TOUCH==='1';

session(async({page,act,dir,snapshot})=>{
  const reports=[];
  const settled=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk);
  async function sample(label,action){
    const initial=await page.evaluate(()=>[farmerObj.x,farmerObj.z]);
    await page.evaluate(()=>{
      const f=farmerObj,render=renderer.render.bind(renderer),rows=[],pictures=[],seen=new Set();
      renderer.render=function(...args){
        const result=render(...args);
        if(!f.walking||f.acting)return result;
        const tex=f.spriteMat.map;
        if(!tex?.image)return result;
        const pose=tex.name||String(tex.id);
        const draw=renderer.domElement;
        rows.push({t:performance.now(),pose,x:f.x,z:f.z,facing:f.facing,y:f.sprite.position.y,
          scaleY:f.sprite.scale.y,rotation:f.spriteMat.rotation,pixelWidth:draw.width});
        if(!seen.has(pose)&&pictures.length<12){
          seen.add(pose);
          const point=new THREE.Vector3(f.x,f.group.position.y+.66,f.z).project(camera);
          // Snapshot the actual just-rendered canvas, but do not force GPU
          // readback and PNG compression while the movement clock is running.
          const raster=createImageBitmap(draw,Math.round((point.x+1)*draw.width/2-86),
            Math.round((1-point.y)*draw.height/2-86),172,172)
            .then(bitmap=>({bitmap}),error=>({error:String(error)}));
          pictures.push({pose,facing:f.facing,texture:tex.image,raster});
        }
        return result;
      };
      window.strideDraws=()=>rows.length;
      window.takeStride=async()=>{
        renderer.render=render;
        const captures=await Promise.all(pictures.map(async p=>{
          const {bitmap,error}=await p.raster;
          if(error)throw Error('Rendered stride capture failed: '+error);
          const atlas=document.createElement('canvas');atlas.width=atlas.height=88;
          const paint=atlas.getContext('2d');paint.imageSmoothingEnabled=false;
          paint.drawImage(p.texture,0,0,88,88);
          const skin=paint.getImageData(0,83,88,5).data;
          let planted=0;
          for(let i=3;i<skin.length;i+=4)if(skin[i]>200)planted++;
          const shot=document.createElement('canvas');shot.width=shot.height=172;
          shot.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
          return {pose:p.pose,facing:p.facing,planted,atlas:atlas.toDataURL().split(',')[1],rendered:shot.toDataURL().split(',')[1]};
        }));
        return {rows,pictures:captures};
      };
    });
    await action();
    await settled();
    const trace=await page.evaluate(()=>window.takeStride());
    const final=await page.evaluate(()=>[farmerObj.x,farmerObj.z]);
    for(const p of trace.pictures){
      fs.writeFileSync(path.join(dir,label+'-'+p.pose+'-sprite.png'),Buffer.from(p.atlas,'base64'));
      fs.writeFileSync(path.join(dir,label+'-'+p.pose+'-render.png'),Buffer.from(p.rendered,'base64'));
      delete p.atlas;delete p.rendered;
    }
    reports.push({label,...trace});
    fs.writeFileSync(path.join(dir,'stride.json'),JSON.stringify(reports,null,2));
    assert(Math.hypot(final[0]-initial[0],final[1]-initial[1])>=(label==='click-walk'?3:.5),
      label+' actual movement must cover a meaningful distance');
    const cap=(label==='click-walk'?7.8:4.4)*.05+.001;
    assert(trace.rows.slice(1).every((r,i)=>Math.hypot(r.x-trace.rows[i].x,r.z-trace.rows[i].z)<=cap),
      label+' simulated travel must not jump over strides on slow frames');
    assert(trace.rows.length>=9,label+' observes real rendered walking frames');
    assert(trace.pictures.length>=5,label+' must visibly change the step atlas, not reuse one static walk PNG');
    assert(trace.pictures.every(p=>p.planted>=3),label+' at least one boot sits in the ground band');
    const ys=trace.rows.map(p=>p.y);
    assert(Math.max(...ys)-Math.min(...ys)<.005,label+' the body must not bob through the air');
    assert(trace.rows.every(p=>Math.abs(p.scaleY-1.36)<.001&&Math.abs(p.rotation)<.001),'no whole-body stretching or rocking');
    assert(await page.evaluate(()=>farmerObj.spriteMat.map===SPRITE_TEX.farmerIdle&&farmerObj.sprite.position.y===.02),
      label+' restores original idle raster on stop');
    console.log(label,JSON.stringify({frames:trace.pictures.length,facing:[...new Set(trace.rows.map(r=>r.facing))],
      spriteY:[Math.min(...ys),Math.max(...ys)],distance:Math.hypot(trace.rows.at(-1).x-trace.rows[0].x,trace.rows.at(-1).z-trace.rows[0].z)}));
  }

  const original=await snapshot();
  await act(['camera','farm']);
  let clickTarget;
  await sample('click-walk',async()=>{
    const dest=await page.evaluate(()=>{
      const ray=new THREE.Raycaster(),canvas=byId('webglCanvas');
      for(const dist of [5.4,4.5,3.6]){
        for(let i=0;i<36;i++){
          const a=i*Math.PI/18,x=farmerObj.x+dist*Math.cos(a),z=farmerObj.z+dist*Math.sin(a);
          if(!isWalkable(x,z)||!computeSafeWaypoints(farmerObj.x,farmerObj.z,x,z).length)continue;
          const pos=new THREE.Vector3(x,getTerrainHeight(x,z),z).project(camera);
          const X=(pos.x+1)*innerWidth/2,Y=(1-pos.y)*innerHeight/2;
          if(document.elementFromPoint(X,Y)!==canvas)continue;
          ray.setFromCamera(new THREE.Vector2(pos.x,pos.y),camera);
          if(ray.intersectObjects(interactables,false).some(h=>canTarget(h.object.userData)))continue;
          const hit=ray.intersectObjects(terrainWalkMeshes,false)[0]?.point;
          if(hit&&Math.hypot(x-hit.x,z-hit.z)<.3)return {point:[X,Y],target:[hit.x,hit.z]};
        }
      }
      return null;
    });
    assert(dest,'a real, walkable world ground point is visible');
    clickTarget=dest.target;
    if(touch)await page.touchscreen.tap(...dest.point);else await page.mouse.click(...dest.point);
    await page.waitForFunction(()=>farmerObj.walking);
  });

  assert(await page.evaluate(target=>Math.hypot(farmerObj.x-target[0],farmerObj.z-target[1])<.2,clickTarget),
    'click-walk must reach its actual ground target');

  if(touch){
    await page.keyboard.press('Escape');
    await page.locator('[data-menu-tab=settings]').tap();
    await page.locator('#togglePad').tap();
    await page.locator('#btnCloseGameMenu').tap();
  } else {
    await page.keyboard.press('c');
    await page.waitForFunction(()=>state.wasdMode==='farmer');
  }
  const direction=await page.evaluate(()=>{
    for(const [x,z,move] of [[1,0,'right'],[-1,0,'left'],[0,1,'down'],[0,-1,'up']]){
      const cos=Math.cos(camState.azimuth),sin=Math.sin(camState.azimuth);
      const dx=x*cos+z*sin,dz=-x*sin+z*cos;
      if(Array.from({length:15},(_,i)=>(i+1)*.19).every(d=>isWalkable(farmerObj.x+dx*d,farmerObj.z+dz*d)))return move;
    }
    return null;
  });
  assert(direction,'visible test area has a clear direction');
  const opposite={left:'right',right:'left',up:'down',down:'up'};
  async function move(dir,duration){
    // A real player holds a direction until the character visibly moves.
    // Keep the original hold minimum and bound extra time on slow renderers.
    const hold=async()=>{
      await page.waitForTimeout(duration);
      await page.waitForFunction(()=>window.strideDraws()>=9,null,{timeout:2500});
    };
    if(!touch){
      const key={up:'w',left:'a',down:'s',right:'d'}[dir];
      await page.keyboard.down(key);
      try{await hold();}finally{await page.keyboard.up(key);}
      return;
    }
    const r=await page.locator('[data-move='+dir+']').boundingBox();
    assert(r,'D-pad is visibly on');
    const c=await page.context().newCDPSession(page);
    try {
      await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2}]});
      await hold();
    }finally{
      await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await c.detach();
    }
  }
  await sample('held-walk',()=>move(direction,620));
  await sample('turn-back',()=>move(opposite[direction],600));
  const after=await snapshot();
  for(const key of ['gold','wood','ore','harvested','day','tool'])assert.equal(after[key],original[key],key+' unaffected by locomotion');
  console.log('PASS grounded distance-based footsteps and real controls');
},{bundle:process.env.STRIDE_BUNDLE, ...(touch?{hasTouch:true,viewport:{width:390,height:844}}:{})}).catch(e=>{console.error(e);process.exitCode=1});
