'use strict';
const {chromium}=require('playwright'),{PNG}=require('pngjs');
const fs=require('node:fs'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const dir='android-evidence';fs.mkdirSync(dir,{recursive:true});
const adb=(...args)=>execFileSync('adb',args,{maxBuffer:32*1024*1024,timeout:60000});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const url='http://127.0.0.1:8765/index.html', endpoint='http://127.0.0.1:9222';
const source=fs.readFileSync('tests/play.js','utf8');
const observe=eval('('+source.slice(source.indexOf('function observe('),source.indexOf('\nasync function session('))+')');
let page,stage='chrome-bootstrap';const evidence=[];
const shot=name=>fs.writeFileSync(dir+'/'+name+'.png',adb('exec-out','screencap','-p'));
function open(){adb('shell','am','start','-a','android.intent.action.VIEW','-d',url,'-p','com.android.chrome')}
async function connect({first=false}={}){
  for(let i=0;i<35;i++){
    const list=await fetch(endpoint+'/json/list').then(r=>r.json()).catch(()=>[]);
    if(Array.isArray(list)&&list.some(t=>t.type==='page'&&t.url===url)){
      const b=await chromium.connectOverCDP(endpoint);
      page=b.contexts().flatMap(c=>c.pages()).find(p=>p.url()===url);
      assert(page,'Game tab unavailable');return;
    }
    if(first&&i%4===0){
      adb('shell','uiautomator','dump','/sdcard/skyqa-window.xml');
      const xml=adb('shell','cat','/sdcard/skyqa-window.xml').toString();
      fs.writeFileSync(dir+'/chrome-bootstrap.xml',xml);
      const node=xml.match(/<node [^>]*text="(?:Use without an account|Continue without an account|No thanks|Not now|Got it)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"[^>]*>/i);
      if(node){
        const [a,b,c,d]=node.slice(1).map(Number);
        adb('shell','input','tap',String(Math.round((a+c)/2)),String(Math.round((b+d)/2)));
      }else if(i%8===0)open();
    }
    await sleep(2500);
  }
  throw Error('Chrome/game target unavailable; inspect bootstrap UI, no test pass');
}
async function ready(){
  await page.waitForFunction(()=>document.body.dataset.ready&&renderer.info.render.calls>0&&!renderer.getContext().isContextLost(),null,{timeout:60000});
  assert.match(await page.evaluate(()=>navigator.userAgent),/Android.*Chrome/i);
}
const snap=()=>page.evaluate(observe);
const idle=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!pendingPlots.length&&!journey.walking&&!cottageRoom.walking&&!gsap.getTweensOf(camState).length&&(byId('cloudrootLiftCurtain')?.hidden??true),null,{timeout:60000});
async function installWitness(){
  await page.evaluate(()=>{window.__androidTouches=[];document.addEventListener('pointerdown',e=>window.__androidTouches.push({trusted:e.isTrusted,type:e.pointerType,id:e.target.id,x:e.clientX,y:e.clientY}),true)});
}
async function nativePoint([x,y]){
  // Locate actual content in the Android screenshot to account for Chrome's toolbar and OS bars.
  const web=PNG.sync.read(await page.screenshot({scale:'device'}));
  const screen=PNG.sync.read(adb('exec-out','screencap','-p'));
  const {w,h}=await page.evaluate(()=>({w:innerWidth,h:innerHeight}));
  assert.equal(web.width,screen.width,'Chrome screenshot does not occupy full Android width');
  assert(screen.height>=web.height);
  assert(Math.abs(web.width/w-web.height/h)<.02,'Screenshot scale differs by axis; cannot map safely');
  let best=[Infinity,-1];
  for(let dy=0;dy<=screen.height-web.height;dy++){
    let err=0,n=0;
    for(let i=8;i<web.width;i+=29)for(let j=8;j<web.height;j+=31){
      const a=4*(j*web.width+i),b=4*((j+dy)*screen.width+i);
      for(let c=0;c<3;c++){err+=Math.abs(web.data[a+c]-screen.data[b+c]);n++;}
    }
    err/=n;if(err<best[0])best=[err,dy];
  }
  assert(best[0]<35,'Could not locate Chrome content: '+JSON.stringify(best));
  return [Math.round(x*web.width/w),Math.round(best[1]+y*web.height/h)];
}
async function tapXY([cx,cy],hold=0){
  const count=await page.evaluate(()=>window.__androidTouches.length);
  const [x,y]=await nativePoint([cx,cy]);
  if(hold)adb('shell','input','swipe',String(x),String(y),String(x),String(y),String(hold));
  else adb('shell','input','tap',String(x),String(y));
  await page.waitForFunction(n=>window.__androidTouches.length>n,count,{timeout:10000});
  const witness=await page.evaluate(n=>window.__androidTouches.slice(n),count);
  assert(witness.some(e=>e.trusted&&e.type==='touch'&&Math.hypot(e.x-cx,e.y-cy)<6),'ADB touch missed intended point: '+JSON.stringify(witness));
  evidence.push({stage,css:[cx,cy],android:[x,y],hold,witness});await idle();
}
async function tap(s,hold=0){
  const p=await page.locator(s).evaluate(el=>{
    const r=el.getBoundingClientRect(),p=[r.x+r.width/2,r.y+r.height/2];
    if(!el.contains(document.elementFromPoint(...p)))throw Error('Blocked '+el.id);
    return p;
  });await tapXY(p,hold);
}
async function cam(name){
  if(!await page.locator('#camBarPanel').isVisible())await tap('#btnToggleCamBar');
  await tap('[data-cam='+name+']');
}
const at=(s,x,z,r=.22)=>Math.hypot(s.player[0]-x,s.player[1]-z)<r;
const save=()=>page.evaluate(()=>{const raw=localStorage.getItem('skyhaven_save_v2');return {url:location.href,document:performance.timeOrigin,raw:raw&&JSON.parse(raw)}});
const persisted=(s,i)=>[s.day,s.gold,s.wood,s.ore,s.field[i].cropType];
(async()=>{
  open();await connect({first:true});stage='game-ready';await ready();await installWitness();shot('01-ready');
  stage='plant-carrot';await cam('farm');
  const initial=await snap();
  const empty=initial.field.findIndex((p,i)=>!p.cropType&&!p.hasSprinkler&&initial.targets['plot:'+i]?.click);
  assert(empty>=0,'No visible empty plot');
  if(await page.locator('#foldBelt[aria-expanded=false]').isVisible())await tap('#foldBelt');
  await tap('[data-hotbar-cat=seeds]');await tap('[data-tool=seed_carrot]');
  if(!(await snap()).targets['plot:'+empty]?.click)throw Error('Chosen plot no longer visible');
  await tapXY((await snap()).targets['plot:'+empty].click);
  const planted=await snap();assert.equal(planted.field[empty].cropType,'carrot');assert.equal(planted.gold,initial.gold-6);
  shot('02-planted');
  stage='enable-dpad';await tap('#btnOpenGameMenu');await tap('[data-menu-tab=settings]');
  await tap('#togglePad'); // Fresh Android profile has the authored default pad off.
  await tap('#btnCloseGameMenu');assert(await page.locator('#touchControls').isVisible());
  stage='cloudroot-lift';await cam('trailhead');const home=await snap();await tap('#boardCloudroot');
  const landed=await snap();assert(at(landed,50.8,4.45));assert.deepEqual([landed.gold,landed.wood,landed.ore],[home.gold,home.wood,home.ore]);shot('03-cloudroot');
  stage='native-dpad';await tap('#reserveNav summary');assert(await page.locator('#reserveNav[open]').count());
  await tap('[data-move=left]',1100);
  const walked=await snap();assert(walked.player[0]<landed.player[0]-.45,'D-pad did not move left');
  await sleep(300);assert.deepEqual((await snap()).player,walked.player,'D-pad release did not stop');
  assert(await page.locator('#reserveNav[open]').count(),'D-pad closed map');
  shot('04-dpad');
  stage='return-home';await tap('[data-reserve-way=dock]');await tap('#btnActionNear');
  const returned=await snap();assert(at(returned,-9.61,3.58));shot('05-returned');
  stage='save-before-restart';const before=await save();
  const expected=persisted(returned,empty);
  assert(before.raw,'No local save');assert.deepEqual(persisted(before.raw,empty),expected);
  adb('shell','am','force-stop','com.android.chrome');await sleep(1500);
  stage='reopen-chrome';open();await connect();await ready();await idle();
  const after=await save(), restored=await snap();
  assert.equal(after.url,before.url);assert.notEqual(after.document,before.document);
  assert(after.raw);assert.deepEqual(persisted(after.raw,empty),expected);assert.deepEqual(persisted(restored,empty),expected);
  shot('06-restored');fs.writeFileSync(dir+'/result.json',JSON.stringify({status:'PASS',stage,kind:'Android emulator, native ADB touches, not physical device',userAgent:await page.evaluate(()=>navigator.userAgent),before:{document:before.document,fields:expected},after:{document:after.document,fields:persisted(restored,empty)},landed:landed.player,walked:walked.player,returned:returned.player,evidence},null,2));console.log('PASS Android Chrome native input + save reopen');process.exit(0);
})().catch(error=>{try{shot('failure')}catch{};fs.writeFileSync(dir+'/result.json',JSON.stringify({status:'NOT_PASS',stage,error:String(error.stack||error),evidence},null,2));console.error(error);process.exit(1)});

