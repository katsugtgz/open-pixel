'use strict';
const assert=require('node:assert/strict');
const {session}=require('./play');

session(async ({page,act,shot})=>{
  const active=()=>page.evaluate(()=>document.activeElement?.id||document.activeElement?.tagName);
  const within=sel=>page.evaluate(s=>document.querySelector(s).contains(document.activeElement),sel);
  const receipts=[];
  for(const [opener,dialog,close] of [['#btnOpenGameMenu','#gameMenuModal','#btnCloseGameMenu'],['#villageButton','#villageModal','#closeMarket']]){
    await act(['click',opener]);await page.locator(dialog).waitFor();
    const initial=await active(), cycle=[];
    // Shift+Tab from the initial close button then enough keypresses to hit both boundaries.
    for(const key of ['Shift+Tab',...Array(30).fill('Tab'),...Array(30).fill('Shift+Tab')]){
      await page.keyboard.press(key);
      cycle.push({key,focused:await active(),inside:await within(dialog)});
    }
    await act(['key','Escape']);await page.locator(dialog).waitFor({state:'hidden'});
    const escape=await active();
    // Keyboard reopen from the original launcher, then real close button.
    await page.locator(opener).focus();await act(['key','Enter']);await page.locator(dialog).waitFor();
    await act(['click',close]);await page.locator(dialog).waitFor({state:'hidden'});
    receipts.push({opener,dialog,close,initial,cycle,escape,button:await active()});
  }
  console.log(JSON.stringify(receipts.map(({opener,initial,cycle,escape,button})=>({
    opener,initial,escaped:cycle.filter(x=>!x.inside).slice(0,8),inside:cycle.filter(x=>x.inside).length,escape,button
  })),null,2));
  for(const {opener,dialog,close,initial,cycle,escape,button} of receipts){
    assert.equal(initial,close.slice(1),dialog+' starts at its own Resume/Close');
    assert(cycle.every(c=>c.inside),dialog+' contains Tab and Shift+Tab');
    assert.equal(escape,opener.slice(1),dialog+' Escape returns focus to its launcher');
    assert.equal(button,opener.slice(1),dialog+' click close returns focus to its launcher');
  }
  for(const [shortcut,dialog] of [['m','#gameMenuModal'],['v','#villageModal']]){
    await page.locator('#webglCanvas').focus();await act(['key',shortcut]);await page.locator(dialog).waitFor();
    await act(['key','Escape']);await page.locator(dialog).waitFor({state:'hidden'});
    assert.equal(await active(),'webglCanvas',shortcut+' world shortcut keeps world focus');
  }
  await shot('world-focus-restored');
  console.log('PASS: both dialogs contain tab cycles, close button/Escape return to launcher, world shortcuts return to canvas.');
}).catch(err=>{console.error(err);process.exitCode=1;});
