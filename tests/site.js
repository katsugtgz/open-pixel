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
      assert.deepEqual(await page.locator('script').evaluateAll(scripts=>scripts.map(s=>[s.getAttribute('src'), s.defer])),[['./postcard.js',true]],'Landing uses only a deferred, standalone enhancement');
      assert(fs.statSync('dist/postcard.js').size<3500,'Postcard must stay under 3.5KB uncompressed');
      assert.equal(await page.locator('img[fetchpriority=high]').count(),1);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').innerText(),'Skip to main content');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator(':focus').getAttribute('id'),'content');
      const scene=page.locator('.postcard-scene');
      const stop=page.getByRole('link',{name:'Homestead delivery'});
      const touch=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
      const noScript=await browser.newPage({javaScriptEnabled:false});
      try {
        await page.emulateMedia({reducedMotion:'no-preference'});
        await stop.hover();
        await page.waitForFunction(()=>document.querySelector('.postcard-scene').style.getPropertyValue('--hover-x')!=='');
        assert.match(await scene.locator('.postcard-parallax').evaluate(node=>getComputedStyle(node).transform),/^matrix3d/);
        await stop.click();
        assert.match(await page.locator('output').innerText(),/carrot for Mira/);
        assert.equal(new URL(page.url()).hash,'#content','Choosing a stop must not jump away from the postcard');
        assert.equal(await scene.evaluate(node=>getComputedStyle(node.querySelector('.postcard-courier')).transitionDuration),'0.52s');
        await page.getByRole('link',{name:'Skywhale delivery'}).focus();
        await page.keyboard.press('Enter');
        assert.match(await page.locator('output').innerText(),/Skywhale mail route/);
        assert.equal(await page.getByRole('link',{name:'Read this stop'}).getAttribute('href'),'#skywhale');
        await page.getByRole('button',{name:'Pause motion'}).click();
        assert.equal(await scene.getAttribute('data-motion'),'still');
        assert.equal(await scene.locator('.cloud-a').evaluate(node=>getComputedStyle(node).animationPlayState),'paused');
        await page.getByRole('button',{name:'Resume motion'}).click();
        assert.equal(await scene.locator('.cloud-a').evaluate(node=>getComputedStyle(node).animationPlayState),'running');
        await touch.goto(root);
        await touch.getByRole('link',{name:'Ferry delivery'}).tap();
        assert.match(await touch.locator('output').innerText(),/orchards of Bramblebank/);
        assert.equal(await touch.locator('.postcard-scene').evaluate(node=>node.style.getPropertyValue('--hover-x')),'');
        await noScript.goto(root);
        await noScript.getByRole('link',{name:'Homestead delivery'}).click();
        assert.equal(new URL(noScript.url()).hash,'#mira');
      } finally { await touch.close(); await noScript.close(); }
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.waitForFunction(()=>document.querySelector('.postcard-scene').dataset.motion==='still');
      assert.equal(await page.locator('.postcard-courier').evaluate(node=>getComputedStyle(node).transitionDuration),'0s');
      assert.equal(await page.locator('.cloud-a').evaluate(node=>getComputedStyle(node).animationName),'none');
      assert.equal(await page.getByRole('button',{name:'Pause motion'}).count(),0);
      assert.equal(await page.locator('.postmark').evaluate(node=>getComputedStyle(node).animationName),'none');
      await page.evaluate(()=>scrollTo(0,0));
    }
    for(const [width,height] of [[1440,900],[1024,768],[800,1024],[390,844],[320,640]]){
      await page.setViewportSize({width,height});
      await page.screenshot({path:path.join(report,width+'.png')});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      const btn=await page.locator('.play').boundingBox();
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
    await page.click('.play');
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
