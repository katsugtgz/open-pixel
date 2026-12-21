// Real browser input, including a touch-enabled viewport. A synthetic standard
// controller drives the same polling path as a physical gamepad.
const assert = require('node:assert/strict');
const {session} = require('./play');

session(async ({page, act, shot})=>{
  // Test all design branches and migration on an isolated ledger first.
  assert(await page.evaluate(()=>{
    for(const [stop,choices] of Object.entries(economy.keepsakeCosts)){
      for(const item of choices){
        const farm={village:economy.fresh(),gold:0,wood:0,ore:0};
        delete farm.village.keepsakes;
        if(!economy.valid(farm.village) || economy.command(farm,'keepsake',stop,item))return false;
        for(const gift of choices)economy.change(farm,gift,2);
        if(!economy.command(farm,'keepsake',stop,item) || economy.stock(farm,item)!==1)return false;
        const copy=JSON.stringify(farm);
        for(const gift of choices)if(economy.command(farm,'keepsake',stop,gift))return false;
        if(JSON.stringify(farm)!==copy || !economy.valid(farm.village))return false;
        farm.village.keepsakes[stop]='wine';
        if(economy.valid(farm.village))return false;
      }
    }
    return true;
  }));
  const key=k=>act(['key',k]);
  const click=s=>act(['click',s]);
  const zone=s=>click('[data-zone='+s+']');
  const scene=()=>page.evaluate(()=>journey.scene);
  const travel=async()=>{
    await key('v');
    await click('[data-page=travel]');
  };
  const board=stop=>click('[data-action=travel][data-key='+stop+']');
  await travel();
  await board('copper');
  await click('#visitStar');
  assert.match((await zone('lookout')).visitMessage,/first letter/);
  assert.equal(await scene(),'yard');
  await zone('house');
  assert.equal(await scene(),'house');
  assert(await page.isHidden('#visitGifts'));
  await act(['key','ArrowLeft',230]);
  assert(await page.evaluate(()=>journey.position[0]<150));
  await click('#visitTalk');
  assert(await page.isDisabled('[data-gift=honey]'));
  assert(await page.isHidden('#visitMake'));
  assert.equal((await click('#visitLater')).ore,2);
  assert(await page.isHidden('#visitGifts'));
  await click('#visitTalk');
  const given=await click('[data-gift=ore]');
  assert.equal(given.ore,1);
  assert.equal(given.village.keepsakes.copper,'ore');
  assert(await page.isHidden('#visitGifts'));
  await shot('forge');
  await click('#visitHome');
  await act(['reload']);
  await travel();
  assert.equal(await page.locator('[data-action=travel]').nth(1).getAttribute('data-key'),'copper');
  const back=await board('ticket');
  assert.equal(await scene(),'house');
  assert.match(back.visitMessage,/crystal/);
  await key('Escape');
  assert.equal(await scene(),'yard');
  assert.match((await act(['state'])).visitMessage,/star beacons/);
  await key('Escape');

  // An ordinary delivery opens the trails at both stops.
  await act(['camera','farm']);
  await act(['tool','seed_carrot']);
  await act(['hit','plot:20']);
  await key('3');
  await act(['hit','plot:20']);
  await act(['wait-ripe',20]);
  await key('4');
  await act(['hit','plot:20']);
  await key('v');
  await click('[data-person=mira]');
  const letter=await click('[data-action=story][data-key=mira]');
  assert.equal(letter.village.rep,1);
  await require('./npc-dialogue-helper').finishDeliveryDialogue(page,click);
  await click('[data-page=travel]');
  await board('copper');
  await zone('lookout');
  assert.equal(await scene(),'lookout');
  assert.match((await click('#visitTalk')).visitMessage,/crystal/);
  await shot('falls');
  await click('#visitOther');
  await click('#visitGather');
  await act(['resize',360,760]);
  const tap=async id=>{
    const point=await page.evaluate(id=>district.project(id),id);
    assert(point?.visible,JSON.stringify({id,point}));
    await page.touchscreen.tap(point.x,point.y);
    return act(['state']);
  };
  await tap('door');
  assert.equal(await scene(),'house');
  await shot('studio');
  await tap('talk');
  const b=await page.locator('[data-gift=popberry]').boundingBox();
  // Repeated taps must not gift the same item twice.
  for(let i=0;i<2;i++)await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
  const fruit=await act(['state']);
  assert.equal(fruit.visiting,'bramble');
  assert.equal(fruit.neighbourhood.scene,'house');
  assert.equal(fruit.village.bag.popberry,1);
  assert.equal(fruit.village.keepsakes.bramble,'popberry');
  await tap('exit');
  assert.equal(await scene(),'yard');
  await zone('lookout');
  assert.equal(await scene(),'lookout');
  assert.match((await click('#visitTalk')).visitMessage,/Monarchs/);
  assert(await page.evaluate(()=>byId('visitModal').scrollWidth<=innerWidth));
  await shot('ridge');
  await click('#visitHome');
  await click('#btnNextDay');
  await act(['reload']);
  await travel();
  // Simulate a standard controller only at the hardware boundary.
  await page.evaluate(()=>{
    window.testPad={mapping:'standard',connected:true,axes:[0,0],
      buttons:Array.from({length:17},()=>({pressed:false}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.testPad]});
  });
  const button=async i=>{
    await page.evaluate(async i=>{
      const wait=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      testPad.buttons[i].pressed=true;
      await wait();
      testPad.buttons[i].pressed=false;
      await wait();
    },i);
    return act(['state']);
  };
  const arrival=await button(0);
  assert.equal(arrival.visiting,'bramble');
  assert.equal(await scene(),'lookout');
  assert.deepEqual(arrival.village.keepsakes,{copper:'ore',bramble:'popberry'});
  await page.evaluate(()=>testPad.axes[0]=1);
  await page.waitForFunction(()=>journey.position[0]>100);
  await page.evaluate(()=>testPad.axes[0]=0);
  assert.match((await button(0)).visitMessage,/Monarchs/);
  await button(1);
  assert.equal(await scene(),'yard');
  await button(3);
  assert(await page.evaluate(()=>journey.favourite==='bramble'));
  assert.equal((await button(1)).visiting,null);
  console.log('Ferry tickets, two interior gifts, saved dialogue, trails, keyboard, touch and simulated gamepad OK');
},{hasTouch:true}).catch(e=>{console.error(e);process.exitCode=1;});
