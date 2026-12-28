'use strict';
const assert=require('node:assert/strict');
const {session}=require('./play');

const width=Number(process.env.RESERVE_TOUCH_WIDTH)||390;
const height=844;
const selectors=['#reserveNav summary','#btnActionNear','[data-move=left]'];
session(async({page,snapshot,shot})=>{
  const tap=s=>page.locator(s).tap();
  const idle=()=>page.waitForFunction(()=>!farmerObj.walking&&!farmerObj.acting&&!queuedWalk&&!gsap.getTweensOf(camState).length&&byId('cloudrootLiftCurtain').hidden,null,{timeout:30000});
  const layout=labels=>page.evaluate(labels=>Object.fromEntries(labels.map(s=>{
    const el=document.querySelector(s),r=el.getBoundingClientRect(), p=[r.x+r.width/2,r.y+r.height/2];
    const hit=document.elementFromPoint(...p);
    const edges=[r.left+8,r.right-8].flatMap(x=>[r.top+8,r.bottom-8].map(y=>document.elementFromPoint(x,y)));
    return [s,{rect:[r.x,r.y,r.width,r.height],p,hit:hit?.id||hit?.outerHTML.slice(0,90),own:el.contains(hit),edges:edges.every(node=>el.contains(node))}];
  })),labels);
  const [summary,action,left]=selectors;
  const position=async()=>(await snapshot()).player;
  const pressAt=async pos=>page.touchscreen.tap(...pos);
  const frameTarget=async()=>{
    await tap('#btnToggleCamBar');
    await tap('[data-cam=trailhead]');
    await idle();
  }
  await frameTarget();
  const lift=(await snapshot()).targets['reserveGate:0']?.click;
  assert(lift,'Home lift has a tappable world target');
  // The narrow HUD has its own release-side fix. Use the real Escape input to
  // open Settings at widths where the older header can move Menu off-screen.
  await page.keyboard.press('Escape');
  await tap('[data-menu-tab=settings]');
  await tap('#togglePad');
  await tap('#btnCloseGameMenu');
  assert(await page.locator('#touchControls').isVisible(),'D-pad is on');
  const boardSelect="#boardCloudroot";
  const board=(await layout([boardSelect]))[boardSelect];
  console.log("BOARD",JSON.stringify(board));
  if(process.env.RESERVE_BOARD_TOUCH!=="0"){
    assert(board.own&&board.edges,"Trailhead board button remains hittable with D-pad enabled: "+board.hit);
    await pressAt(board.p);
  }else await pressAt(lift);
  await idle();
  assert((await position())[0]>49,'Real touch boards the lift');
  const closed=await layout(selectors);
  console.log('CLOSED',JSON.stringify(closed));
  await shot('01-map-closed-pad-enabled');
  // Send the same physical tap even if another control has stolen that pixel.
  await pressAt(closed[summary].p);
  assert(await page.locator('#reserveNav[open]').count(),'A tap in the actual map center opens the map; hit '+closed[summary].hit);
  const dock='[data-reserve-way=dock]';
  const open=await layout([...selectors,dock]);
  console.log('OPEN',JSON.stringify(open));
  await shot('02-map-open-pad-enabled');
  for(const s of [...selectors,dock]){
    const {rect:[x,y,w,h],own,edges}=open[s];
    assert(w>0&&h>0&&x>=0&&y>=0&&x+w<=width&&y+h<=height,s+' is inside the viewport');
    assert(own&&edges,s+' remains directly hittable with the map open: '+open[s].hit);
  }
  const before=await position();
  const client=await page.context().newCDPSession(page);
  const [x,y]=open[left].p;
  try {
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
    await page.waitForFunction(x=>farmerObj.x<x-.45,before[0],{timeout:5000});
  } finally {
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await client.detach();
  }
  await idle();
  const walked=await position();
  await page.waitForTimeout(220);
  assert.deepEqual(await position(),walked,'D-pad release stops locomotion');
  assert(await page.locator('#reserveNav[open]').count(),'D-pad movement does not close the map');
  const currentDock=(await layout([dock]))[dock];
  await pressAt(currentDock.p);
  await idle();
  assert.equal(await page.locator('#reserveNav[open]').count(),0,'Destination tap closes map');
  const reached=await position();
  assert(Math.hypot(reached[0]-50.8,reached[1]-4.25)<.15,'Destination makes the farmer walk to the dock');
  await tap(action);
  await idle();
  assert((await position())[0]<0,'Star touch still returns the farmer via lift');
  console.log('PASS',JSON.stringify({width,before,walked,reached,returned:await position()}));
},{hasTouch:true,viewport:{width,height}}).catch(e=>{console.error(e);process.exitCode=1});
