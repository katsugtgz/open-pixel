// E and the touchscreen ★ use the same target selection. A working tool
// remains equipped; boarding isn't a crop or resource action.
const assert=require('node:assert/strict');
const {session}=require('./play');
const touch=process.env.FERRY_TOUCH==='1';
session(async({page,act,shot,snapshot})=>{
  const board=page.locator('#ferryBoard');
  const open=async()=>{
    await board.waitFor({state:'visible',timeout:3500});
    assert.equal((await snapshot()).visiting,null,'Opening the board is not boarding');
  };
  const idle=()=>page.waitForFunction(()=>!farmerObj.acting&&!farmerObj.walking&&!queuedWalk);
  await act(['camera','falls']);
  const start=await snapshot(),sign=start.targets['ferry:0']?.click;
  assert(sign,'Ferry sign visible from Falls & Ferry Pier');
  if(touch)await page.touchscreen.tap(...sign);else await page.mouse.click(...sign);
  await open();await idle();
  const atPier=(await snapshot()).player;
  assert(Math.hypot(atPier[0]+2.04,atPier[1]-6.25)<1,'Walked to dock');
  if(!touch)await page.keyboard.press('Escape');else await board.locator('[data-close]').tap();
  if(touch){
    await page.locator('#btnOpenGameMenu').tap();
    await page.locator('[data-menu-tab=settings]').tap();
    await page.locator('#togglePad').tap();
    await page.locator('#btnCloseGameMenu').tap();
  }else if((await snapshot()).controls!=='farmer')await act(['key','c']);
  for(const [tool,key] of [['pickaxe','z'],['axe','x']]){
    if(touch){
      const fold=page.locator('#foldBelt[aria-expanded=false]');
      if(await fold.isVisible())await fold.tap();
      await page.locator('[data-hotbar-cat=tools]').tap();
      await page.locator('[data-tool='+tool+']').tap();
      assert(await page.locator('#btnActionNear').isVisible(),'Nearby ★ exposed on mobile');
      await page.locator('#btnActionNear').tap();
    }else{
      await act(['key',key]);
      await page.keyboard.press('e');
    }
    assert.equal((await snapshot()).tool,tool,tool+' remained equipped');
    await open();await idle();
    await shot((touch?'touch-star-':'keyboard-e-')+tool);
    if(!touch)await page.keyboard.press('Escape');else await board.locator('[data-close]').tap();
    assert(!(await board.isVisible()));
    const after=await snapshot();
    assert.deepEqual([after.gold,after.wood,after.ore,after.village.energy],[start.gold,start.wood,start.ore,start.village.energy]);
  }
  console.log((touch?'Touch ★':'Keyboard E')+' at physical ferry with axe and pickaxe: both passed, no resource or cost changes.');
},{viewport:touch?{width:390,height:844}:undefined,hasTouch:touch}).catch(e=>{console.error(e);process.exitCode=1;});
