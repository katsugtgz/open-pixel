// Two independent saves sharing a beacon via a temporary, real Express host.
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const assert = require('node:assert/strict');
const launch = require('./launch');
const report = path.resolve(process.env.REPORT || 'test-results/cooperative');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skyhaven-beacon-'));
process.env.SKYHAVEN_COOP_DIR = dir;
const app = require('../server');

const ready = page => page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls);
const panel = async page => {
  await page.click('#villageButton');
  await page.click('#coopButton');
};
const join = async (page,name) => {
  await panel(page);
  await page.fill('#beaconName', name);
  await page.fill('#beaconCode','STARS');
  await page.click('#beaconConnect');
  await page.waitForFunction(()=>byId('beaconRoster').textContent.includes('(you)'));
  await page.click('#beaconReturn');
};
const hitPlot = async (page,index) => {
  const point = await page.evaluate(i => {
    const pt=plots[i].mesh.getWorldPosition(new THREE.Vector3()).project(camera);
    return [(pt.x+1)*innerWidth/2,(1-pt.y)*innerHeight/2];
  },index);
  await page.mouse.click(...point);
  await page.waitForFunction(i=>plots[i].cropType && !farmerObj.acting && !farmerObj.walking,index);
};
const hit = async (page,kind,index,count) => {
  for (let before=count; before; before--) {
    const coords = await page.evaluate(({kind,index})=>{
      const mesh = interactables.filter(m=>m.userData.kind===kind)[index];
      const pt = mesh.getWorldPosition(new THREE.Vector3()).project(camera);
      return [(pt.x+1)*innerWidth/2,(1-pt.y)*innerHeight/2];
    },{kind,index});
    await page.mouse.click(...coords);
    await page.waitForFunction(({kind,index,before})=>{
      const obj=(kind==='tree'?choppableTrees:oreNodes)[index];
      return obj.hp===before-1 && !farmerObj.walking && !farmerObj.acting;
    },{kind,index,before},{timeout:25000});
  }
};
const server = app.listen(0,'127.0.0.1',async()=>{
  const base = 'http://127.0.0.1:'+server.address().port;
  let browser;
  const pages = [], errors = [];
  fs.mkdirSync(report,{recursive:true});
  try {
    // Resolve simultaneous role claims once, even across retries.
    const packet={name:'Aspen',room:'COAST',farmer:'1'.repeat(32),x:1,z:1,facing:1,acting:false,tree:true,crystal:true,leave:false};
    const post=async fields=>(await fetch(base+'/api/v1/beacon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...packet,...fields})})).json();
    const claims=await Promise.all(Array.from({length:12},()=>post({})));
    assert(claims.every(p=>p.tree==='Aspen'&&!p.crystal));
    const isolated=await post({room:'HILLS',tree:false,crystal:false});
    assert(!isolated.tree&&!isolated.crystal);
    const complete=await post({name:'Bay',farmer:'2'.repeat(32)});
    assert(complete.tree==='Aspen'&&complete.crystal==='Bay');
    browser=await launch();
    for (let i=0;i<2;i++) {
      const page=await browser.newPage({viewport:{width:1200,height:800}});
      pages.push(page);
      page.setDefaultTimeout(12500);
      page.on('pageerror',e=>errors.push(e.stack));
      page.on('response',r=>{if(r.status()>=400)errors.push([r.url(),r.status()]);});
      await page.goto(base);
      await ready(page);
    }
    const [a,b] = pages;
    assert.deepEqual(errors,[]);
    await join(a,'Aster');
    await join(b,'Briar');
    for(const p of pages) await p.waitForFunction(()=>islandGroup.getObjectByName('beaconFarmer')!==undefined);
    await panel(b);
    assert.equal(await b.locator('#peerGardens button').count(),0);
    await panel(a);
    await a.check('#shareField');
    await b.click('#peerGardens button');
    assert.equal(await b.textContent('#peerTitle'),'Aster · Live garden');
    assert.equal(await b.locator('#peerPlots span').count(),25);
    await a.click('#beaconReturn');
    if(!await a.isVisible('#camBarPanel'))await a.click('#btnToggleCamBar');
    await a.click('[data-cam=farm]');
    await a.waitForFunction(()=>!gsap.getTweensOf(camState).length);
    await a.keyboard.press('5');
    await hitPlot(a,20);
    await b.waitForFunction(()=>byId('peerPlots').children[20].title.includes('growing'));
    assert.equal(await b.evaluate(()=>plots[20].cropType),null);
    await b.screenshot({path:path.join(report,'garden.png')});
    await panel(a);
    await a.uncheck('#shareField');
    await b.waitForSelector('#peerView',{state:'hidden'});
    await a.click('#beaconReturn');
    await b.click('#beaconReturn');
    if(!await a.isVisible('#camBarPanel'))await a.click('#btnToggleCamBar');
    await a.click('[data-cam=iso]');
    await a.waitForFunction(()=>!gsap.getTweensOf(camState).length);
    await a.keyboard.press('u');
    await b.waitForFunction(()=>byId('toastContainer').textContent.includes('Aster says hello!'));
    await a.keyboard.press('x');
    await hit(a,'tree',1,3);
    const [x,z,gold] = await a.evaluate(()=>[farmerObj.x,farmerObj.z,state.gold]);
    await b.waitForFunction(([x,z])=>{
      const p=islandGroup.getObjectByName('beaconFarmer')?.position;
      return p && Math.hypot(p.x-x,p.z-z)<.12 && byId('beaconTree').textContent==='Aster';
    },[x,z]);
    assert.equal(await b.evaluate(()=>state.treesChopped),0);
    assert.equal(await b.textContent('#beaconCrystal'),'Open');
    await b.keyboard.press('z');
    await hit(b,'ore',0,2);
    for(const p of pages){
      await p.waitForFunction(()=>islandGroup.getObjectByName('twinflame') && preference('beaconGift',false));
      assert.equal(await p.textContent('#beaconCrystal'),'Briar');
    }
    assert.equal(await a.evaluate(()=>state.gold),gold+60);
    const rewarded = await b.evaluate(()=>state.gold);
    const saved=JSON.parse(fs.readFileSync(path.join(dir,'STARS.json'),'utf8'));
    assert.equal(saved.tree.name,'Aster');
    assert.equal(saved.crystal.name,'Briar');
    await b.screenshot({path:path.join(report,'flight.png')});
    await a.context().setOffline(true);
    await a.waitForFunction(()=>!islandGroup.getObjectByName('beaconFarmer'));
    await a.context().setOffline(false);
    await a.waitForFunction(()=>islandGroup.getObjectByName('beaconFarmer')!==undefined);
    assert.equal(await a.evaluate(()=>state.gold),gold+60);
    await panel(a);
    await a.screenshot({path:path.join(report,'beacon.png')});
    await a.click('#beaconLeave');
    await a.keyboard.press('Escape');
    await b.waitForFunction(()=>!islandGroup.getObjectByName('beaconFarmer'));
    assert.equal(await a.evaluate(()=>!!islandGroup.getObjectByName('twinflame')),false);
    await panel(b);
    await b.click('#beaconLeave');
    await b.reload();
    await ready(b);
    await join(b,'Briar');
    await b.waitForFunction(()=>islandGroup.getObjectByName('twinflame')!==undefined);
    assert.equal(await b.evaluate(()=>state.gold),rewarded);
    await b.setViewportSize({width:360,height:720});
    await panel(b);
    assert(await b.evaluate(()=>byId('coopModal').scrollWidth<=innerWidth));
    await b.screenshot({path:path.join(report,'mobile.png')});
    await b.click('#beaconLeave');
    assert.deepEqual(errors,[]);
    console.log('Co-op: role races, room isolation, two real farmers, hello, reconnect, live position, independent saves, shared tree and crystal, lanterns, reward, rejoin & mobile OK');
  } catch (e) {
    console.error(e,errors);
    for (const [i,p] of pages.entries()) await p.screenshot({path:path.join(report,'error-'+i+'.png')}).catch(()=>{});
    process.exitCode=1;
  } finally {
    await browser?.close();
    server.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
});
