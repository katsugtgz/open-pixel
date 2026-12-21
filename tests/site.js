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
      assert.equal(await page.locator('script').count(),0,'Landing ships no client JavaScript');
      assert.equal(await page.locator('img[fetchpriority=high]').count(),1);
      await page.keyboard.press('Tab');
      assert.equal(await page.locator(':focus').innerText(),'Skip to main content');
      await page.keyboard.press('Enter');
      assert.equal(await page.locator(':focus').getAttribute('id'),'content');
      await page.emulateMedia({reducedMotion:'reduce'});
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
