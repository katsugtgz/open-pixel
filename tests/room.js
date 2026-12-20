// One browser and five scripted LAN neighbours at the default landing.
// The browser should be able to tell them apart before anyone moves.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const {once} = require('node:events');
const launch = require('./launch');

async function run() {
  const report=path.resolve(process.env.REPORT || 'test-results/room');
  fs.mkdirSync(report,{recursive:true});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'skyhaven-welcome-'));
  process.env.SKYHAVEN_COOP_DIR=dir;
  const server=require('../server').listen(0,'127.0.0.1');
  await once(server,'listening');
  const root='http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser=await launch();
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.stack));
    await page.goto(root);
    await page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls);
    await page.click('#villageButton');
    await page.click('#coopButton');
    await page.fill('#beaconName','Rowan');
    await page.fill('#beaconCode','GARDEN');
    await page.click('#beaconConnect');
    await page.waitForFunction(()=>byId('beaconRoster').textContent.includes('(you)'));
    await page.click('#beaconReturn');
    const spawn=await page.evaluate(()=>({x:farmerObj.x,z:farmerObj.z}));
    const join=(name,i,room='GARDEN',update={})=>fetch(root+'/api/v1/beacon',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({room,name,farmer:String(i).repeat(32),...spawn,facing:1,acting:false,tree:false,crystal:false,leave:false,...update})});
    const names=['Indigo','Honey','Briar','Mallow','Lily'];
    const clients=await Promise.all(names.map((name,i)=>join(name,i+1)));
    assert(clients.every(r=>r.ok));
    const ids=await Promise.all(clients.map(async r=>(await r.json()).connection));
    let seq=1;
    async function heartbeat(first={}) {
      seq++;
      const results=await Promise.all(names.map((n,i)=>join(n,i+1,'GARDEN',{
        connection:ids[i],seq,...(i===0 ? first : {})
      }).then(r=>r.json())));
      assert(results.every((r,i)=>r.connection===ids[i]));
    }
    assert.equal((await join('Seventh',7)).status,409);
    assert.equal((await (await join('Seventh',7,'MEADOW')).json()).peers.length,0);
    await page.waitForFunction(()=>byId('coopButton').textContent.includes('6'));
    await page.keyboard.press('f');
    await page.waitForFunction(()=>!gsap.getTweensOf(camState).length);
    async function checkView(name) {
      await heartbeat();
      await page.waitForTimeout(950);
      await page.screenshot({path:path.join(report,name+'.png')});
      const others=await page.evaluate(()=>islandGroup.children.filter(c=>c.name==='beaconFarmer').map(group=>{
        const [shadow,sprite,label]=group.children;
        const project=o=>{
          const point=o.getWorldPosition(new THREE.Vector3()).project(camera);
          return [(1+point.x)*innerWidth/2,(1-point.y)*innerHeight/2];
        };
        return {sprite:project(sprite),label:project(label),shadow:project(shadow),
          x:group.position.x,z:group.position.z,visible:label.visible};
      }));
      assert.equal(others.length,5);
      for (const [i,p] of others.entries()) {
        // Label and shadow follow the projected art, while coordinates still
        // report the original position of every connected player.
        assert.equal(p.x,spawn.x);
        assert.equal(p.z,spawn.z);
        const {width,height} = page.viewportSize();
        assert(p.visible && p.label[1]<p.sprite[1]);
        for (const [x,y] of [p.sprite,p.label]) assert(x>0 && x<width && y>0 && y<height);
        assert(Math.abs(p.label[0]-p.sprite[0])<1 && Math.abs(p.shadow[0]-p.sprite[0])<1);
        for(const q of others.slice(0,i)) {
          for(const part of ['sprite','label']){
            const [x,y]=p[part], [u,v]=q[part];
            assert(Math.hypot(x-u,y-v)>30,name+' overlapping '+part);
          }
        }
      }
    }
    await checkView('welcome');
    await page.setViewportSize({width:375,height:812});
    await checkView('portrait');
    await page.setViewportSize({width:1200,height:800});
    await page.mouse.move(800,510);await page.mouse.down({button:'right'});
    await page.mouse.move(640,495,{steps:10});await page.mouse.up({button:'right'});
    await checkView('orbit');
    if(!await page.isVisible('#camBarPanel')) await page.click('#btnToggleCamBar');
    await page.click('[data-cam=iso]');
    await page.waitForFunction(()=>!gsap.getTweensOf(camState).length);
    await checkView('iso');
    await heartbeat({x:-8,z:-3,acting:true,wave:true});
    await page.waitForFunction(()=>byId('toastContainer').textContent.includes('Indigo says hello!'));
    await page.waitForFunction(()=>islandGroup.children.some(g=>g.name==='beaconFarmer' &&
      Math.hypot(g.position.x+8,g.position.z+3)<.05 &&
      Math.hypot(g.children[1].position.x,g.children[1].position.z)<.05));
    await page.screenshot({path:path.join(report,'moving.png')});
    assert.deepEqual(errors,[]);
    console.log('Six seats, five distinct LAN guests at spawn, seventh redirected to a separate room OK');
  } finally {
    await browser?.close();
    server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
