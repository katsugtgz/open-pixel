// Check both builds with an ephemeral listener. No writes to the world database.
const assert = require('node:assert/strict');
const launch = require('./launch');
const app = require('../server');
const server=app.listen(0,'127.0.0.1',async()=>{
  let browser;
  try {
    const base='http://127.0.0.1:'+server.address().port;
    const health=await (await fetch(base+'/api/v1/health')).json();
    assert(health.ok);
    assert.equal((await fetch(base+'/api/v1/world/unused')).status,404);
    assert.equal((await fetch(base+'/api/v1/beacon',{method:'POST',headers:{Origin:'https://example.com'}})).status,403);
    assert.equal((await fetch(base+'/api/v1/beacon',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({field:['bad']})})).status,400);
    const manifest=await (await fetch(base+'/api/v1/assets')).json();
    assert(manifest.sprites.length >= 68);
    assert.equal(new Set(manifest.sprites.map(s => s.file)).size, manifest.sprites.length);
    for (const sprite of manifest.sprites) assert(require('node:fs').existsSync(sprite.file), sprite.file);
    browser=await launch();
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('response',r=>{if(r.status()>=400) errors.push(r.url())});
    for(const url of ['/','/src/skyhaven_source.html']){
      await page.goto(base+url);
      await page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
      assert.deepEqual(errors,[]);
      await page.click('#villageButton');
      await page.click('#coopButton');
      assert(await page.isVisible('#beaconJoin'));
      const save=await page.evaluate(()=>getSerializableWorldPayload());
      assert(await page.evaluate(s=>{validateExport(s); return true;},save));
      assert(await page.evaluate(s=>{
        s.day=-2;
        try {validateExport(s);} catch {return true;}
        return false;
      },save));
    }
    // A static web host can serve this file over HTTPS without the beacon API.
    await page.route(base+'/static-demo', route => route.fulfill({
      path:require('node:path').resolve(__dirname,'../public/index.html'),
      contentType:'text/html'
    }));
    await page.goto(base+'/static-demo');
    await page.waitForFunction(()=>document.body.dataset.ready);
    await page.click('#villageButton');
    await page.click('#coopButton');
    assert(await page.isVisible('#beaconOffline'), 'Static builds must explain local hosting');
    assert(await page.isHidden('#beaconJoin'));
    assert.deepEqual(errors,[]);
    console.log('Server, manifest, standalone, source and save validation OK');
  }catch(e){ console.error(e); process.exitCode=1; }
  finally {await browser?.close(); server.close();}
});
