'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {session}=require('./play');
const zone=process.env.PLANT_ZONE||'home';
assert(['home','bramble'].includes(zone));
session(async ({page,act,snapshot,shot,dir})=>{
  const labelHashes=new Map();
  // Arm before clicking: route travel can take several real seconds on
  // slow SwiftShader frames. Sample the visible tool and its raster together.
  const arm=async(kind,index)=>page.evaluate(({kind,index})=>{
    delete window.__plantIconFrame;
    const stopAt=performance.now()+12000;
    const sampleFrame=now=>{
      const getKey=texture=>texture?.name||Object.keys(CROPS).concat('seed','watercan','basket')
        .find(key=>SPRITE_TEX[key]?.image===texture?.image);
      let texture;
      if(kind==='home'){
        const tool=farmerObj.toolSprite;
        if(farmerObj.acting&&tool.visible&&tool.material.map?.image)texture=tool.material.map;
      }else{
        const dc=district.current;
        if(dc?.actionName==='seed:'+index&&dc.pulse>=.56)dc.root.traverse(node=>{
          if(node.isSprite&&node.visible&&node.userData.dynamic&&Math.abs(node.scale.x-.49)<1e-6)
            texture=node.material.map;
        });
      }
      if(texture){
        const marker={icon:getKey(texture),visible:true};
        const bag=SPRITE_TEX.seed.image,canvas=texture.image;
        if(!(canvas instanceof HTMLCanvasElement)){
          window.__plantIconFrame={marker,art:{raster:false}};
          return;
        }
        const sample=document.createElement('canvas');
        sample.width=sample.height=64;
        const ctx=sample.getContext('2d');
        ctx.drawImage(bag,0,0);
        const old=ctx.getImageData(0,0,64,64).data;
        const data=canvas.getContext('2d').getImageData(0,0,64,64).data;
        let outerDeltas=0,labelDeltas=0,silhouetteDeltas=0;
        for(let y=0;y<64;y++)for(let x=0;x<64;x++){
          const pos=4*(64*y+x);
          if((data[pos+3]>0)!==(old[pos+3]>0))silhouetteDeltas++;
          if(![0,1,2,3].some(c=>Math.abs(data[pos+c]-old[pos+c])>3))continue;
          if(x>=17 && x<47 && y>=28 && y<55)labelDeltas++;
          else outerDeltas++;
        }
        const art={raster:true,outerDeltas,labelDeltas,silhouetteDeltas,
          crisp:texture.magFilter===THREE.NearestFilter&&texture.minFilter===THREE.NearestFilter&&!texture.generateMipmaps,
          data:canvas.toDataURL('image/png')};
        window.__plantIconFrame={marker,art};
        return;
      }
      if(now<stopAt)requestAnimationFrame(sampleFrame);
    };
    requestAnimationFrame(sampleFrame);
  },{kind,index});
  async function verify(crop,index,point,kind,tag=crop){
    const before=await page.evaluate(({kind,index})=>(kind==='home'?plots:brambleGarden.beds)[index].cropType,{kind,index});
    assert.equal(before,null,'Plant test starts from an empty plot');
    await arm(kind,index);
    await page.mouse.click(...point);
    const frame=await page.waitForFunction(()=>window.__plantIconFrame,null,{timeout:12000});
    const {marker,art}=await frame.jsonValue();
    assert(marker.visible,'tool should be visible during the actual planting animation');
    assert.equal(marker.icon,'seed-sack:'+crop,kind+' '+tag+' animation must show the labeled seed sack, not raw produce');
    assert(art?.raster&&art.crisp,'Actual icon uses a crisp pixel raster texture');
    assert.equal(art.silhouetteDeltas,0,'The bag alpha silhouette must never change');
    assert(art.outerDeltas<12,'Tie and shaded edges stay identical apart from tiny raster readback variance');
    assert(art.labelDeltas>=400,'Generic seedling stamp is replaced by a distinct woven label');
    const png=Buffer.from(art.data.split(',')[1],'base64');
    const hash=createHash('sha256').update(png).digest('hex');
    if(labelHashes.has(crop))assert(await page.evaluate(crop=>seedSackArt(crop)===seedSackArt(crop),crop),'Same crop reuses the same cached sack texture');
    for(const [other,prior] of labelHashes)if(other!==crop)assert.notEqual(prior,hash,'Different crops render different sack art');
    labelHashes.set(crop,hash);
    if(process.env.PLANT_SHOTS==='1'){
      fs.writeFileSync(path.join(dir,kind+'-'+tag+'-sack.png'),png);
      await shot(kind+'-'+tag+'-toss');
    }
    const done=await page.waitForFunction(({kind,index})=>{
      const plot=(kind==='home'?plots:brambleGarden.beds)[index];
      return !farmerObj.acting&&!journey.walking&&plot.status==='planted'&&plot.cropType;
    },{kind,index},{timeout:10000});
    assert.equal(await done.jsonValue(),crop,'Planted state agrees with the actual icon');
    console.log(kind+' '+tag+': actual '+marker.icon+' sprite; planted '+crop);
  }
  if(zone==='home'){
    await act(['camera','farm']);
    for(const [i,crop] of [[4,'carrot'],[9,'wheat'],[13,'sunflower']]){
      await act(['tool','seed_'+crop]);
      const {targets}=await snapshot();
      assert(targets['plot:'+i]?.click,'Home plot visible');
      await verify(crop,i,targets['plot:'+i].click,zone);
    }
    await act(['tool','auto']);await act(['hit','plot:14']);
    await page.waitForFunction(()=>!farmerObj.acting&&plots[14].status==='tilled',null,{timeout:10000});
    const auto=await page.evaluate(()=>autoSeed());
    await verify(auto,14,(await snapshot()).targets['plot:14'].click,zone,'auto-'+auto);
    return;
  }
  await act(['camera','falls']);await act(['hit','ferry:0']);await act(['click','[data-sail=bramble]']);
  for(const [i,crop,tool] of [[0,'carrot','seed'],[1,'wheat','seed'],[2,'popberry','auto']]){
    await page.selectOption('#gardenTool',tool);
    await page.selectOption('#gardenSeed',crop);
    const t=(await snapshot()).district.targets['bed:'+i];
    assert(t.visible,'Bramblebank plot visible');
    await verify(crop,i,[t.x,t.y],zone,tool+'-'+crop);
  }
},{bundle:process.env.PLANT_BUNDLE}).catch(e=>{console.error(e);process.exitCode=1;});
