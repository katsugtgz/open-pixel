// Exercise the distribution at a project subpath, including the offline file.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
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
      assert(fs.statSync('dist/preview.js').size < 11000,'Landing script budget');
      assert.equal(await page.locator('img[fetchpriority=high]').count(),1);
      assert.equal(await page.locator('video').count(),1);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').innerText(),'Skip to main content');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator(':focus').getAttribute('id'),'content');

      await page.waitForFunction(()=>document.querySelector('video').currentTime>.2);
      const stage=page.locator('.preview-stage');
      const actor=stage.locator('.sprite-position');
      assert.match(await page.locator('video').getAttribute('src'),/farm\.(mp4|webm)$/);
      await stage.click({position:{x:68,y:100}});
      assert.equal(await stage.getAttribute('data-exploring'),'');
      await page.waitForFunction(()=>document.querySelector('.sprite-pixels').style.backgroundPositionX!=='0%');
      await page.waitForFunction(()=>document.querySelector('.sprite-pixels').style.backgroundPositionX==='0%');
      const arrived=await actor.evaluate(node=>node.style.transform);
      assert.match(arrived,/translate3d/);
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(value=>document.querySelector('.sprite-position').style.transform!==value,arrived);
      assert(await page.locator('video').evaluate(node=>node.paused));
      const grass=await stage.boundingBox();
      await stage.click({position:{x:Math.round(grass.width*.85),y:Math.round(grass.height*.72)}});
      await page.waitForFunction(()=>{
        const stage=document.querySelector('.preview-stage');
        const matrix=new DOMMatrix(getComputedStyle(stage.querySelector('.sprite-position')).transform);
        return matrix.m41 > stage.clientWidth*.76;
      });
      await page.getByRole('button',{name:'Back to footage'}).click();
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
        await touch.locator('.preview-stage').tap({position:{x:95,y:89}});
        await touch.locator('.sprite-position').waitFor({state:'visible'});
        assert.equal(await touch.locator('.sprite-pixels').evaluate(node=>node.style.backgroundPositionX),'0%');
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
    assert.deepEqual(errors,[]);
    console.log('Landing, fonts, five screen sizes, field guide, offline download and game startup OK');
  } finally { await browser.close(); host?.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1});
