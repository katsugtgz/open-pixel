const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const {session}=require('./play');
const capture=async(page,id,tree)=>{
  await page.evaluate(({id,tree})=>{
    const f=farmerObj, can=renderer.domElement;
    const frames=[];
    window.qaAxe={frames};
    // Sample the frames already painted by the game, without changing its clock or pose.
    const render=renderer.render.bind(renderer);
    const started=performance.now();let effective=null, saw=false;
    const key=id.split(':')[0];
    const target=key==='tree'?choppableTrees.find(t=>t.x===tree.x&&t.z===tree.z):oreNodes.find(t=>t.x===tree.x&&t.z===tree.z);
    if(!target)throw Error('Missing real scene target');
    const before=target.hp;
    const point=(obj,x,y)=>{
      const p=new THREE.Vector3().setFromMatrixPosition(obj.matrixWorld);
      p.add(new THREE.Vector3(x,y,0).applyQuaternion(camera.quaternion));p.project(camera);
      return [(p.x+1)*can.width/2,(1-p.y)*can.height/2];
    };
    const offset=(x,y,theta)=>[x*Math.cos(theta)-y*Math.sin(theta),x*Math.sin(theta)+y*Math.cos(theta)];
    renderer.render=function(...args){
      const result=render(...args);
      if(!f.acting){return result;}
      saw=true;
      if(!f.toolSprite?.visible)return result;
      const facing=f.facing,t=f.toolMat.rotation*facing;
      // Real wind-up, first painted impact, and follow-through.
      let phase=target.hp===before?(t>.7?'windup':null):(effective===null?'impact':'recovery');
      if(phase==='impact')effective=performance.now();
      const prior=frames.findIndex(f=>f.phase===phase);
      if(!phase||(phase==='recovery'&&performance.now()-effective<110)||
          prior>=0&&(phase!=='windup'||frames[prior].angle>=t))return result;
      const pos=point(f.sprite,.16*facing,.56), size=210;
      const snap=document.createElement('canvas');snap.width=snap.height=size;
      const left=Math.round(pos[0]-size/2),top=Math.round(pos[1]-size/2);
      const ctx=snap.getContext('2d');
      ctx.drawImage(can,left,top,size,size,0,0,size,size);
      const origin=f.toolSprite.center,scale=f.toolSprite.scale,theta=f.toolMat.rotation;
      // Both points are measured on the wood in the supplied 68px axe image.
      const toXY=([u,v])=>point(f.toolSprite,...offset(((facing<0?1-u:u)-origin.x)*scale.x,(v-origin.y)*scale.y,theta));
      const shaft=[[13.5/68,16.5/68],[27.5/68,29.5/68]].map(toXY);
      const gloves=(f.axeGrip?.hands||[]).filter(g=>g.visible).map(g=>point(g,0,0));
      const glovesInk=gloves.map(([x,y])=>{
        const sample=ctx.getImageData(Math.round(x)-left-2,Math.round(y)-top-2,5,5).data;
        const shades=[[168,97,68],[239,177,129],[255,212,162],[206,141,98]];
        let ink=0;
        for(let j=0;j<sample.length;j+=4){
          if(sample[j+3]!==255)continue;
          if(shades.some(rgb=>Math.hypot(...rgb.map((c,i)=>c-sample[j+i]))<15))ink++;
        }
        return ink;
      });
      // The axe body is derived from the held-crop idle pose. The original
      // palm and the forearms must not supply additional skin sprites.
      const skinPalette=new Set([0xf8c691,0xf1b186,0xac6748,0xe5b868,0xdb9d67]);
      function countSkin(image,x,y,w,h){
        const rgba=image.getContext("2d").getImageData(x,y,w,h).data;
        let count=0;
        for(let k=0;k<rgba.length;k+=4){
          if(rgba[k+3]&&skinPalette.has(rgba[k]*65536+rgba[k+1]*256+rgba[k+2]))count++;
        }
        return count;
      }
      const fixedPalm=gloves.length?countSkin(SPRITE_TEX.farmerAxeTorso.image,57,59,5,9):0;
      const sleeveSkin=gloves.length?f.axeGrip.arms.flat().map(o=>countSkin(o.material.map.image,0,0,o.material.map.image.width,o.material.map.image.height)):[];
      const sleeveOutline=gloves.length?f.axeGrip.arms.map(parts=>parts.map(({visible,material})=>{
        const image=material.map.image,w=image.width,h=image.height;
        const rgba=image.getContext('2d').getImageData(0,0,w,h).data;
        const filled=new Set();
        for(let i=0;i<w*h;i++)if(rgba[i*4+3]>180)filled.add(i);
        const area=filled.size;
        let connected=0;
        if(area){
          const stack=[filled.values().next().value];filled.delete(stack[0]);
          while(stack.length){
            const j=stack.pop(),x=j%w,y=Math.floor(j/w);
            connected++;
            for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){
              if(nx<0||nx>=w||ny<0||ny>=h)continue;
              const n=ny*w+nx;
              if(filled.delete(n))stack.push(n);
            }
          }
        }
        return {visible,area,connected};
      })):[];
      const frame={phase,shaft,gloves,glovesInk,fixedPalm,sleeveSkin,sleeveOutline,facing,polar:camState.polar,angle:t,t:Math.round(performance.now()-started),png:snap.toDataURL().split(',')[1]};
      if(prior>=0)frames[prior]=frame;
      else frames.push(frame);
      return result;
    };
    window.qaAxe.finish=()=>{renderer.render=render;if(!saw)throw Error('No rendered swing');return frames;};
  },{id,tree});
};
const runTest=async({page,act,dir,snapshot})=>{
  const control = process.env.AXE_EXPECT_ONE==='1';
  const tap=async id=>{
    const {targets} = await snapshot();
    const t=targets[id];assert(t.click,'Target must be clickable: '+id);
    if(process.env.AXE_TOUCH==='1'){
      await page.touchscreen.tap(...t.click);
      await page.waitForFunction(()=>!farmerObj.acting&&!farmerObj.walking,null,{timeout:15000});
    }else await act(['hit',id]);
  };
  const reports=[];
  async function swing(label,id){
    const target=(await snapshot()).targets[id];
    await capture(page,id,target);await tap(id);
    const frames=await page.evaluate(()=>window.qaAxe.finish());
    // Save the actual rendered WebGL frame alongside the contact measurements.
    for(const {phase,png} of frames)fs.writeFileSync(path.join(dir,label+'-'+phase+'.png'),Buffer.from(png,'base64'));
    const measurements=frames.map(({png,...row})=>row);reports.push({label,measurements});
    fs.writeFileSync(path.join(dir,'contacts.json'),JSON.stringify(reports,null,2));
    assert.deepEqual(frames.map(x=>x.phase),['windup','impact','recovery']);
    for(const {shaft,gloves,glovesInk,phase,fixedPalm,sleeveSkin,sleeveOutline} of frames){
      assert.equal(gloves.length,control?0:label==='pickaxe'?0:2,label+': '+phase+' must show both axe gloves and no mining gloves');
      if(!gloves.length)continue;
      assert.equal(fixedPalm,0,label+": "+phase+" must hide the baked idle palm");
      assert(sleeveSkin.every(n=>n===0),label+": "+phase+" sleeve ends cannot look like spare hands: "+sleeveSkin);

      assert.deepEqual(sleeveOutline.map(parts=>parts.length),[1,1],phase+' uses one continuous sleeve per shoulder, not four separate bars');
      for(const [{visible,area,connected}] of sleeveOutline){
        assert(visible&&area>=45,phase+' shows both arms, not just the floating hands');
        assert.equal(connected,area,phase+' must not disconnect sleeve pixels at the elbow');
      }
      const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
      assert(distance(...gloves)>4,'Separate hands must not blend as one');
      gloves.forEach((g,i)=>{
        assert(distance(shaft[i],g)<1.25,'Glove must stay on shaft (not near it) at '+phase);
        assert(glovesInk[i]>=3,phase+' contact must show real fist pixels: '+glovesInk[i]+'/25');
      });
    }
  }
  const start=await snapshot();
  await act(['key','x']);
  assert.equal(await page.evaluate(()=>farmerObj.toolSprite.visible),false,'same equipped idle');
  assert.deepEqual(await page.evaluate(()=>({opacity:farmerObj.slashMesh.material.opacity,depthWrite:farmerObj.slashMesh.material.depthWrite})),
    {opacity:0,depthWrite:false},'invisible slash must not write depth before first wind-up');
  await swing('home-oak','tree:1');
  let s=await snapshot();assert.equal(s.trees[1],2); assert.equal(s.wood,start.wood);
  await tap('tree:1');await tap('tree:1');s=await snapshot();assert.equal(s.trees[1],0);assert.equal(s.wood,start.wood+3);
  await act(['key','z']);await swing('pickaxe','ore:0');
  s=await snapshot();assert.equal(s.rocks[0],1);assert.equal(s.ore,start.ore);
  await tap('ore:0');s=await snapshot();assert.equal(s.rocks[0],0);assert.equal(s.ore,start.ore+2);
  await act(['camera','trailhead']);await act(['hit','reserveGate:0']);
  await page.locator('#reserveNav summary').click();await act(['click','[data-reserve-way="grove"]']);
  const cloud=Object.entries((await snapshot()).targets).find(([k,v])=>k.startsWith('tree:')&&v.x===37&&v.z===-1.7)[0];
  await act(['key','x']);await swing('cloudroot-oak',cloud);
  s=await snapshot();assert.equal(s.targets[cloud].hp,2);assert.equal(s.wood,start.wood+3);
  assert.equal(await page.evaluate(()=>farmerObj.toolSprite.visible||farmerObj.axeGrip?.hands.some(g=>g.visible) || false),false,'cleanup restored idle');
  console.log('PASS real tree impacts/wood exactly once, ore unchanged, render contacts, and tool idle.');
};
session(runTest,{bundle:process.env.AXE_BUNDLE}).catch(e=>{console.error(e);process.exitCode=1;});
