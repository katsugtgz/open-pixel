const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {PNG} = require('pngjs');
const {session} = require('./play');

const phone = process.env.SCENERY_PHONE === '1';
const config = phone ? {hasTouch:true,viewport:{width:390,height:844}} : {};
session(async ({page,act,snapshot,shot,dir}) => {
  const before = await snapshot();
  const idle = () => page.waitForFunction(() => !farmerObj.walking && !farmerObj.acting && !queuedWalk && !gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden);
  const click = sel => phone ? page.locator(sel).tap() : page.locator(sel).click();
  const pressAt = point => phone ? page.touchscreen.tap(...point) : page.mouse.click(...point);
  if(!await page.locator('#camBarPanel').isVisible())await click('#btnToggleCamBar');
  await click('[data-cam="trailhead"]');await idle();
  await pressAt((await snapshot()).targets['reserveGate:0'].click);await idle();
  const scenery = await page.evaluate(() => {
    const collection = scene.getObjectByName('Cloudroot scenery');
    return collection?.children.map(g => {
      const sprite = g.children.find(o => o.isSprite);
      return {
        id:g.name, map:sprite.material.map.image.src,
        x:g.position.x, z:g.position.z, land:outerIsleAt(g.position.x,g.position.z)?.key,
        sprites:g.children.filter(o=>o.isSprite).length,
        clickable:interactables.some(o=>o===g||o.parent===g),
        resource:worldNodes.some(n=>n.group===g),
        grounded:Math.abs(g.position.y-getTerrainHeight(g.position.x,g.position.z))<.01,
        nearest:sprite.material.map.magFilter===THREE.NearestFilter && sprite.material.map.minFilter===THREE.NearestFilter,
        h:sprite.scale.y
      };
    });
  });
  assert.equal(scenery?.length,9,'Cloudroot has nine physical pixel-art props in its playable world');
  const packed = new Set();
  let assetsBytes = 0;
  for(const p of scenery){
    assert(/^cloudroot-[a-z-]+$/.test(p.id),p.id);
    assert(p.nearest && p.grounded && p.sprites===1 && !p.clickable && !p.resource && p.h<=1.16,p.id);
    assert(p.map.startsWith('data:image/png;base64,'),p.id+' is transparently bundled offline');
    const bytes=Buffer.from(p.map.split(',')[1],'base64');
    assert(bytes.equals(fs.readFileSync(path.join(__dirname,'../assets/sprites',p.id+'.png'))),p.id+' is the actual generated PNG');
    const png=PNG.sync.read(bytes);
    assert.equal(png.width,png.height,p.id+' maintains square billboard coordinates');
    assert(png.width>=48 && png.width<=96,p.id+' is the right scale for this pixel-art game');
    let colored=0,alpha=0;
    for(let i=3;i<png.data.length;i+=4){if(png.data[i]===255)colored++;if(png.data[i]===0)alpha++;}
    assert(colored>140 && alpha>200,p.id+' needs opaque visual pixels and a true transparent background');
    packed.add(p.map);
    assetsBytes+=bytes.length;
    delete p.map;
  }
  assert.equal(packed.size,9,'each sprite is genuinely distinct');
  assert(assetsBytes<=64*1024,{assetsBytes});
  const go = async id => {
    if(!await page.locator('#reserveNav[open]').count())await click('#reserveNav summary');
    await click('[data-reserve-way="'+id+'"]');await idle();
  };
  const measurements = [];
  for(const [place,needle] of [['grove',[37,-1.7]],['glade',[49.5,-1.7]],['ridge',[65,-1.4]]]){
    assert.equal(scenery.filter(p=>p.land===place).length,3,place+' visual count');
    await go(place);
    await page.locator('#toastContainer').evaluate(el=>el.style.visibility='hidden');
    const sample = await page.evaluate(place => {
      const collection=scene.getObjectByName('Cloudroot scenery');
      const props=collection.children.filter(p=>outerIsleAt(p.position.x,p.position.z)?.key===place);
      const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const farmer=farmerObj.sprite,cameraPoint=new THREE.Vector3();
      const screen=(px,py,pz)=>{
        cameraPoint.set(px,py,pz).project(camera);
        return [Math.round((cameraPoint.x+1)*innerWidth/2),Math.round((1-cameraPoint.y)*innerHeight/2)];
      };
      function frame(){const out=new Uint8Array(w*h*4);renderer.render(scene,camera);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,out);return out;}
      const changed=(a,b,i)=>Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>=20;
      const full=frame();
      const seen = props.map(prop=>{
        prop.visible=false;
        const hidden = frame();prop.visible=true;
        let pixels=0;
        for(let i=0;i<full.length;i+=4)if(changed(full,hidden,i))pixels++;
        const pos=prop.getWorldPosition(new THREE.Vector3());
        return {id:prop.name,pixels,center:screen(pos.x,pos.y+prop.children.find(o=>o.isSprite).scale.y*.43,pos.z)};
      });
      // Measure head silhouette from the real rendered actor. Removing props
      // must not "uncover" head pixels that our shipped frame hid.
      farmer.visible=false;const objectOnly=frame();farmer.visible=true;
      collection.visible=false;const noDecor=frame();
      farmer.visible=false;const empty=frame();farmer.visible=true;collection.visible=true;
      renderer.render(scene,camera);
      let yMin=h,yMax=-1;const actor=[];
      for(let i=0;i<full.length;i+=4)if(changed(noDecor,empty,i)){const y=h-1-Math.floor(i/4/w);yMin=Math.min(yMin,y);yMax=Math.max(yMax,y);actor.push([i,y]);}
      const head=actor.filter(([,y])=>y<=yMin+(yMax-yMin)*.37);
      return {place,seen,head:head.length,hiddenHead:head.filter(([i])=>!changed(full,objectOnly,i)).length};
    },place);
    measurements.push(sample);
    assert(sample.head>100 && sample.hiddenHead<sample.head*.01,JSON.stringify(sample));
    assert(sample.seen.filter(s=>s.pixels>12).length>=(phone?1:3),JSON.stringify(sample));
    await shot(place);
    const resource=Object.values((await snapshot()).targets).find(t=>t.x===needle[0]&&t.z===needle[1]);
    assert(resource?.click,place+' retains a real path to a resource hitbox');
    const passive=sample.seen.find(p=>p.pixels>50&&p.center[0]>15&&p.center[0]<page.viewportSize().width-15&&p.center[1]>105&&p.center[1]<520);
    if(passive){
      const stageBefore=await snapshot();
      await pressAt(passive.center);await idle();
      const stageAfter=await snapshot();
      assert.equal(stageAfter.gold,stageBefore.gold);
      assert.deepEqual(stageAfter.quests,stageBefore.quests);
      assert.deepEqual(stageAfter.village.bag,stageBefore.village.bag);
      assert.equal(stageAfter.village.energy,stageBefore.village.energy);
    }
  }
  await go('dock');
  await pressAt((await snapshot()).targets['reserveGate:1'].click);await idle();
  assert((await snapshot()).player[0]<0 && (await snapshot()).wood===before.wood,'physical return without free loot');
  fs.writeFileSync(path.join(dir,'scenery-check.json'),JSON.stringify({scenery,assetsBytes,viewport:page.viewportSize(),measurements},null,2));
  console.log(`PASS Cloudroot: 9 offline raster-only props, ${assetsBytes} bytes, ${phone?'actual 390px taps':'actual mouse input'}, clear faces and interactive gathering targets`);
},config).catch(e=>{console.error(e);process.exitCode=1;});
