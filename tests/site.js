// Exercise the distribution at a project subpath, including the offline file.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL}=require('node:url');
const launch = require('./launch');
const report = path.resolve('test-results/site');
fs.mkdirSync(report,{recursive:true});
async function run(){
  const browser=await launch();
  const page=await browser.newPage();
  const errors=[];
  const published=process.argv.includes('--published');
  const express=require('express');
  const host=published ? null : express().use('/open-pixel',express.static('dist')).listen(0,'127.0.0.1');
  if(host) await require('node:events').once(host,'listening');
  const root=published ? 'https://katsugtgz.github.io/open-pixel/' : 'http://127.0.0.1:'+host.address().port+'/open-pixel/';
  try {
    page.on('pageerror',err=>errors.push(err.message));
    page.on('requestfailed',r=>errors.push(r.url()));
    page.on('response',r=>{if(r.status()>=400)errors.push(r.url());});
    await page.goto(root);
    await page.evaluate(()=>document.fonts.ready);
    if(!published){
      assert.match(await page.title(),/^Skyhaven/);
      assert.equal(await page.getByRole('heading',{level:1}).count(),1);
      assert.deepEqual(await page.locator('script').evaluateAll(scripts=>scripts.map(script=>[script.getAttribute('src'), script.defer])),[['./preview.js',true]],'Landing uses only a deferred, standalone enhancement');
      assert(fs.statSync('dist/preview.js').size < 14000,'Landing script budget');
      assert.equal(await page.locator('img[fetchpriority=high]').count(),1);
      assert.equal(await page.locator('video').count(),1);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').innerText(),'Skip to main content');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator(':focus').getAttribute('id'),'content');

      await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);
      const actor=page.locator('.roam-actor');
      assert.match(await page.locator('video').getAttribute('src'),/farm\.(mp4|webm)$/);
      await page.locator('.preview [data-roam-start]').click();
      await actor.waitFor({state:'visible'});
      const spot=await page.locator('.preview-stage').boundingBox();
      const clickX=Math.round(spot.x+spot.width*.31);
      const clickY=Math.round(Math.max(85,spot.y+spot.height*.24));
      await page.mouse.click(clickX,clickY);
      await page.waitForFunction(()=>document.querySelector('.roam-pixels').style.backgroundPositionX!=='0%');
      await page.waitForFunction(()=>document.querySelector('.roam-pixels').style.backgroundPositionX==='0%');
      assert.equal(await page.locator('video').evaluate(node=>node.paused),false,'roaming must not replace or pause the visible film');
      const landingPoint=await actor.evaluate(node=>{const b=node.getBoundingClientRect();return {x:b.x+b.width*.5,y:b.y+b.height*.92};});
      assert(Math.abs(landingPoint.x-clickX)<3 && Math.abs(landingPoint.y-clickY)<3,'farmer reaches the clicked hero point');

      await page.getByRole('link',{name:'Field guide'}).click();
      assert.equal(new URL(page.url()).hash,'#guide','native guide link while roaming');
      const guidePoint=await page.locator('#guide .field-header').boundingBox();
      await page.mouse.click(guidePoint.x+44,Math.min(guidePoint.y+60,590));
      await page.waitForFunction(()=>document.querySelector('.roam-pixels').style.backgroundPositionX!=='0%');
      await page.waitForFunction(()=>document.querySelector('.roam-pixels').style.backgroundPositionX==='0%');
      assert(await actor.isVisible());
      const footer=page.locator('.attribution');
      await footer.scrollIntoViewIfNeeded();
      const footerPoint=await footer.boundingBox();
      const footerX=Math.round(footerPoint.x+Math.min(120,footerPoint.width*.4));
      const footerY=Math.round(footerPoint.y+footerPoint.height*.5);
      await page.mouse.click(footerX,footerY);
      await page.waitForFunction(([x,y])=>{
        const actor=document.querySelector('.roam-actor');
        const b=actor.getBoundingClientRect();
        return Math.abs(b.x+b.width*.5-x)<3 && Math.abs(b.y+b.height*.92-y)<3;
      },[footerX,footerY]);
      const beforeKey=await actor.evaluate(node=>node.style.transform);
      await page.locator('.footer [data-roam-summon]').focus();
      await page.keyboard.press('ArrowLeft');
      await page.waitForFunction(value=>document.querySelector('.roam-actor').style.transform!==value,beforeKey);
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('.roam-layer').isVisible(),false);
      await page.evaluate(()=>scrollTo(0,0));
      await page.getByRole('button',{name:'Cloudroot'}).click();
      await page.waitForFunction(()=>document.querySelector('video').currentSrc.includes('cloudroot.') && document.querySelector('video').currentTime>.1);
      await page.getByRole('button',{name:'Pause footage'}).click();
      assert(await page.locator('video').evaluate(node=>node.paused));
      await page.getByRole('button',{name:'Overhead'}).click();
      assert.match(await page.locator('.scene-caption').innerText(),/gardens from above/);
      assert(await page.locator('video').evaluate(node=>node.paused));

      const touch=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
      const noScript=await browser.newPage({javaScriptEnabled:false});
      try {
        const videoRequests=[];
        touch.on('request',request=>{if(/\.(webm|mp4)$/.test(request.url()))videoRequests.push(request.url());});
        await touch.goto(root);
        assert.equal(await touch.locator('video').getAttribute('src'),null);
        await touch.getByRole('button',{name:'Overhead'}).tap();
        assert.equal(await touch.locator('video').getAttribute('src'),null);
        await touch.locator('.preview [data-roam-start]').tap();
        await touch.locator('.roam-actor').waitFor({state:'visible'});
        await touch.locator('.attribution').scrollIntoViewIfNeeded();
        const target=await touch.locator('.attribution').boundingBox();
        await touch.touchscreen.tap(Math.round(target.x+30), Math.round(target.y+12));
        assert.equal(await touch.locator('.roam-pixels').evaluate(node=>node.style.backgroundPositionX),'0%');
        assert(await touch.locator('.roam-actor').isVisible());
        const controlsLink=touch.getByRole('link',{name:'All controls'});
        for(const width of [320,390]){
          await touch.setViewportSize({width,height:844});
          await touch.evaluate(()=>scrollTo(0,document.documentElement.scrollHeight-innerHeight-140));
          await touch.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
          assert(await touch.evaluate(()=>{
            const all=[...document.querySelectorAll('a[href],button:not([disabled])')];
            return all.filter(control=>{
              const r=control.getBoundingClientRect();
              return r.width && r.height && r.top>=0 && r.bottom<=innerHeight;
            }).every(control=>{
              const r=control.getBoundingClientRect();
              return control.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
            });
          }), 'all visible native links and buttons remain hit-testable at '+width+'px');
          assert(await controlsLink.evaluate(link=>{
            const b=link.getBoundingClientRect();
            return b.top>=0 && b.bottom<=innerHeight &&
              document.elementFromPoint(b.x+b.width*.5,b.y+b.height*.5)?.closest('a')===link;
          }), 'roaming must not occlude the native All controls link at '+width+'px');
        }
        await touch.locator('.footer [data-roam-start]').tap();
        assert.equal(await touch.locator('.roam-layer').isVisible(),false);
        assert.deepEqual(videoRequests,[]);
        await noScript.goto(root);
        assert(await noScript.locator('.preview-poster').evaluate(image=>image.complete && image.naturalWidth>0));
        assert.equal(await noScript.locator('video').getAttribute('src'),null);
        assert(await noScript.locator('.mast .play').isVisible());
      } finally { await touch.close(); await noScript.close(); }
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.evaluate(()=>scrollTo(0,0));
    }
    for(const [width,height] of [[1440,900],[1024,768],[800,1024],[390,844],[320,640]]){
      await page.setViewportSize({width,height});
      await page.screenshot({path:path.join(report,width+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const btn=await page.locator(published ? '.play' : '.mast .play').first().boundingBox();
      assert(btn.y+btn.height<height,'Play visible at '+width);
    }
    await page.click('a[href="#guide"]');
    for(const picture of await page.locator('img[loading=lazy]').all()){
      await picture.scrollIntoViewIfNeeded();
      assert(await picture.evaluate(async image=>{await image.decode();return image.naturalWidth>0;}));
    }
    await page.waitForFunction(()=>[...document.images].every(i=>i.complete && i.naturalWidth));
    await page.screenshot({path:path.join(report,'guide.png'),fullPage:true});
    const [file]=await Promise.all([page.waitForEvent('download'),page.click('.download')]);
    assert.deepEqual(fs.readFileSync(await file.path()),fs.readFileSync('public/index.html'));
    await page.locator(published ? '.play' : '.mast .play').first().click();
    await page.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
    assert.equal(page.url(),root+'game/');
    await page.click('#villageButton');
    await page.click('[data-page=travel]');
    assert(await page.isVisible('[data-action=travel][data-key=bramble]'));
    if(!published){
      // The downloaded standalone retains real offline startup and exports; file:
      // autosave across documents is browser-dependent, not the HTTP save gate.
      const standalone=path.join(report,'offline.html');await file.saveAs(standalone);
      assert.deepEqual(fs.readFileSync(standalone),fs.readFileSync('public/index.html'));
      const offline=await browser.newPage({offline:true,viewport:{width:1200,height:800}});
      try{
        offline.on('pageerror',err=>errors.push(err.message));
        offline.on('requestfailed',r=>errors.push(r.url()));
        await offline.goto(pathToFileURL(standalone).href);
        await offline.waitForFunction(()=>document.body.dataset.ready && renderer.info.render.calls>0);
        assert.equal(await offline.evaluate(()=>state.day),1);
        await offline.click('#villageButton');await offline.click('[data-page=travel]');
        await offline.click('[data-action=travel][data-key=bramble]');await offline.click('#visitGather');
        await offline.waitForFunction(()=>state.village.bag.popberry===2 && !journey.walking);
        await offline.click('#visitHome');
        const progress=await offline.evaluate(()=>({day:state.day,gold:state.gold,berries:state.village.bag.popberry}));
        assert.equal(progress.berries,2);
        const storage=await offline.evaluate(()=>{
          try{return {origin:location.origin,available:!!localStorage.getItem('skyhaven_save_v2')};}
          catch(error){return {origin:location.origin,available:false,error:String(error)};}
        });
        const builder=async p=>{
          await p.click('#btnOpenGameMenu');await p.click('[data-menu-tab=studios]');await p.click('#btnToggleEngine');
        };
        await builder(offline);
        const [saved]=await Promise.all([offline.waitForEvent('download'),offline.click('#btnEngineExportJson')]);
        const exportPath=path.join(report,'offline-world.json');await saved.saveAs(exportPath);
        const payload=JSON.parse(fs.readFileSync(exportPath,'utf8'));
        assert.deepEqual({day:payload.day,gold:payload.gold,berries:payload.village.bag.popberry},progress);
        // Restore through the actual file chooser on the stable HTTP origin.
        await page.keyboard.press('Escape');await builder(page);
        const [chooser]=await Promise.all([page.waitForEvent('filechooser'),page.locator('label:has(#engineImportInput)').click()]);
        const documentId=await page.evaluate(()=>performance.timeOrigin);
        await chooser.setFiles(exportPath);
        await page.waitForFunction(id=>performance.timeOrigin!==id && document.body.dataset.ready && renderer.info.render.calls>0,documentId);
        const restored=await page.evaluate(()=>({day:state.day,gold:state.gold,berries:state.village.bag.popberry}));
        assert.deepEqual(restored,progress);
        fs.writeFileSync(path.join(report,'offline-save-capability.json'),JSON.stringify({startup:'PASS',fileStorage:storage,
          fileReloadDurability:'UNVERIFIED: browser-dependent',export:'PASS',importOnHttp:'PASS',progress,restored},null,2));
      }finally{await offline.close();}
    }
    assert.deepEqual(errors,[]);
    console.log('Film and page roaming, input accessibility, five layouts, guide, offline download and game startup OK');
  } finally { await browser.close(); host?.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
