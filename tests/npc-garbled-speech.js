'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {session}=require('./play');
const characters=[['mira','farm','villager:0'],['pip','orchard','villager:1'],['flint','quarry','villager:2']];
const baseline=process.env.VOICE_BASELINE==='1';
function wav(samples,rate){
  const out=Buffer.alloc(44+samples.length*2);
  out.write('RIFF');out.writeUInt32LE(out.length-8,4);out.write('WAVEfmt ',8);
  out.writeUInt32LE(16,16);out.writeUInt16LE(1,20);out.writeUInt16LE(1,22);
  out.writeUInt32LE(rate,24);out.writeUInt32LE(rate*2,28);out.writeUInt16LE(2,32);out.writeUInt16LE(16,34);
  out.write('data',36);out.writeUInt32LE(samples.length*2,40);
  for(let i=0;i<samples.length;i++)out.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,samples[i]))),44+i*2);
  return out;
}
session(async({page,act,snapshot,dir})=>{
  await page.evaluate(()=>{
    const A=window.__npcPCM={events:[],blocks:[],attempts:[],visibility:[],record:false};
    const connect=AudioNode.prototype.connect, create=AudioContext.prototype.createOscillator;
    let onVoice=false;
    for(const name of ['play','glyph']){
      if(typeof npcSpeech[name]!=='function')continue;
      const fn=npcSpeech[name];
      npcSpeech[name]=function(...args){
        onVoice=true;
        if(name==='play')A.attempts.push({char:args[0],time:performance.now()});
        try{return fn.apply(this,args);}finally{onVoice=false;}
      };
    }
    AudioContext.prototype.createOscillator=function(...args){
      const osc=create.apply(this,args);
      if(onVoice){
        const start=osc.start;
        osc.start=function(time){
          const modal=byId('npcDialogueModal');
          A.events.push({speaker:modal.dataset.speaker,time:performance.now(),audioTime:time,
            ahead:(time-this.context.currentTime),line:modal.dataset.line,glyphs:byId('npcDialogueLine').textContent.length,
            type:this.type});
          return start.call(this,time);
        };
      }
      return osc;
    };
    AudioNode.prototype.connect=function(destination,...args){
      const ret=connect.call(this,destination,...args);
      if(!onVoice || destination!==foleyMaster || !(this instanceof GainNode))return ret;
      if(!A.tap){
        const ctx=this.context, mixer=ctx.createGain(), proc=ctx.createScriptProcessor(512,1,1), zero=ctx.createGain();
        zero.gain.value=0;connect.call(mixer,proc);connect.call(proc,zero);connect.call(zero,ctx.destination);
        proc.onaudioprocess=e=>{
          if(A.record)A.blocks.push({t:e.playbackTime,data:Array.from(e.inputBuffer.getChannelData(0))});
        };
        A.tap=mixer;A.rate=ctx.sampleRate;
      }
      connect.call(this,A.tap);
      return ret;
    };
    document.addEventListener('visibilitychange',e=>A.visibility.push({hidden:document.hidden,trusted:e.isTrusted}));
  });
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const count=()=>page.evaluate(()=>window.__npcPCM.events.length);
  const record=()=>page.evaluate(()=>{window.__npcPCM.blocks=[];window.__npcPCM.record=true;});
  const finished=()=>page.locator('#npcDialogueModal[data-typing=false]').waitFor({state:'visible',timeout:12000});
  const open=async ([id,view,entity],fresh=false)=>{
    const direct=fresh&&(await snapshot()).targets[entity]?.click;
    if(!direct)await act(['camera',view]);
    await act(['hit',entity]);
    await page.locator('#npcDialogueModal[data-speaker='+id+']').waitFor({state:'visible',timeout:30000});
    return !!direct;
  };
  const cases=[];
  for(const [index,c] of characters.entries()){
    const old=await count();
    await record();
    const firstPhysicalGesture=await open(c,index===0);
    await finished();await page.waitForTimeout(180);
    const result=await page.evaluate(old=>{
      const A=window.__npcPCM;A.record=false;
      const values=A.blocks.flatMap(x=>x.data);
      const events=A.events.slice(old), text=byId('npcDialogueLine').textContent;
      return {events,text,values,rate:A.rate,typing:byId('npcDialogueModal').dataset.typing,context:foleyCtx?.state};
    },old);
    const {values,...meta}=result;
    assert(values.length>2400 && Number.isFinite(meta.rate),'browser generated real NPC-only PCM frames');
    const first=values.findIndex(x=>Math.abs(x)>.002);
    const last=values.findLastIndex(x=>Math.abs(x)>.002);
    assert(first>=0,'audible NPC-only PCM');
    const trimmed=values.slice(Math.max(0,first-1600),Math.min(values.length,last+5400));
    const peak=trimmed.reduce((p,n)=>Math.max(p,Math.abs(n)),0);
    const rms=Math.sqrt(trimmed.reduce((sum,n)=>sum+n*n,0)/trimmed.length);
    fs.writeFileSync(path.join(dir,c[0]+'.wav'),wav(trimmed,meta.rate));
    const recordInfo={id:c[0],duration:(last-first)/meta.rate,peak,rms,firstPhysicalGesture,
      syllables:meta.events.length,uniqueGlyphs:new Set(meta.events.map(x=>x.glyphs)).size,
      maxLookahead:Math.max(0,...meta.events.map(event=>event.ahead)),text:meta.text,events:meta.events};
    console.log(JSON.stringify({kind:'real-audio',...recordInfo,events:undefined}));
    cases.push(recordInfo);
    await page.keyboard.press('Escape');await frame();
  }
  fs.writeFileSync(path.join(dir,'voices.json'),JSON.stringify(cases,null,2));
  for(const c of cases){
    assert(c.syllables>=7&&c.duration>.48&&c.uniqueGlyphs>=7,c.id+' speech follows displayed glyphs beyond a short greeting');
    assert(c.peak>.02&&c.peak<.4&&c.rms>.005,c.id+' native measured voice present with headroom');
    assert(c.maxLookahead<=.024,c.id+' has no pre-scheduled phrase burst');
  }

  await open(characters[0]);await page.waitForFunction(()=>byId('npcDialogueModal').dataset.typing==='true'&&byId('npcDialogueLine').textContent.length>=4);
  await page.locator('#npcDialogueNext').dblclick({delay:30});
  await page.locator('#npcDialogueModal[data-line="1"][data-typing=true]').waitFor({state:'visible'});
  await page.locator('#npcDialogueNext').click();await finished();
  const skipped=await count();
  await record();await page.waitForTimeout(240);
  const skipPeak=await page.evaluate(()=>{
    const A=window.__npcPCM;A.record=false;
    return A.blocks.slice(-9).flatMap(x=>x.data).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
  });
  assert.equal(await count(),skipped,'Skip must not queue remaining letters');
  assert(skipPeak<.00015,'Skip releases real speech output');
  await page.locator('#npcDialogueNext').click();
  await page.waitForFunction(()=>byId('npcDialogueModal').dataset.line==='2');
  await page.keyboard.press('Escape');
  const closed=await count();await page.waitForTimeout(235);
  assert.equal(await count(),closed,'Escape must silence unfinished line and prevent stale syllables');
  await page.locator('#btnToggleAudio').click();await open(characters[0]);
  const muted=await count();await finished();
  assert.equal(await count(),muted,'muted dialogue cannot schedule voice');
  await page.keyboard.press('Escape');await page.locator('#btnToggleAudio').click();
  await page.waitForTimeout(250);assert.equal(await count(),muted,'Unmute does not replay words');

  await page.emulateMedia({reducedMotion:'reduce'});
  await record();await open(characters[0]);await finished();await page.waitForTimeout(200);
  assert((await count())-muted===1,'instant text gives one expressive voice accent, not a queued phrase');
  const accentPeak=await page.evaluate(()=>{
    const A=window.__npcPCM;A.record=false;
    return A.blocks.flatMap(x=>x.data).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
  });
  assert(accentPeak>.01,'reduced motion retains actual audible NPC texture');
  await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'no-preference'});
  await open(characters[0]);await page.waitForFunction(()=>byId('npcDialogueLine').textContent.length>=4);
  const front=await page.context().newPage();
  try{
    await front.goto('about:blank');await front.bringToFront();
    const hidden=()=>page.waitForFunction(()=>document.hidden&&window.__npcPCM.visibility.some(e=>e.hidden&&e.trusted),null,{timeout:2000}).then(()=>true,()=>false);
    let native=await hidden();
    const session=await page.context().newCDPSession(page);
    const window=await session.send('Browser.getWindowForTarget').catch(()=>null);
    if(!native&&window){
      await session.send('Browser.setWindowBounds',{windowId:window.windowId,bounds:{windowState:'minimized'}}).catch(()=>{});
      native=await hidden();
    }
    if(native){
      const hiddenCount=await count();await page.waitForTimeout(500);
      assert.equal(await count(),hiddenCount,'hidden tab schedules no subsequent voice');
      if(window)await session.send('Browser.setWindowBounds',{windowId:window.windowId,bounds:{windowState:'normal'}}).catch(()=>{});
      await page.bringToFront();await page.waitForFunction(()=>!document.hidden);
      const resumeCount=await count();await page.waitForTimeout(240);
      assert.equal(await count(),resumeCount,'natural visibility resume does not replay the canceled line');
    }
    if(window)await session.send('Browser.setWindowBounds',{windowId:window.windowId,bounds:{windowState:'normal'}}).catch(()=>{});
    await session.detach();
    console.log(JSON.stringify({kind:'cancellation',skipPeak,accentPeak,nativeHiddenTabVerified:native}));
  }finally{await front.close();}
  // This separate test exercises the real event handler through a clearly
  // simulated visibility event. It is not proof of the OS/tab delivery seam.
  await page.bringToFront();
  await page.keyboard.press('Escape');
  await open(characters[0]);
  await page.waitForFunction(()=>byId('npcDialogueLine').textContent.length>=4);
  await page.evaluate(()=>{
    const simulated=(hidden)=>{
      if(hidden)Object.defineProperty(document,'hidden',{configurable:true,value:true});
      else Reflect.deleteProperty(document,'hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    };
    window.__npcPCM.simulateVisibility=simulated;
    simulated(true);
  });
  const cutoff=await count();
  await record();await page.waitForTimeout(235);
  assert.equal(await count(),cutoff,'visibility handler stops text-driven voices while hidden');
  const invisiblePeak=await page.evaluate(()=>{
    const A=window.__npcPCM;A.record=false;
    const peak=A.blocks.slice(-10).flatMap(x=>x.data).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
    A.simulateVisibility(false);
    return peak;
  });
  await page.waitForTimeout(235);
  assert.equal(await count(),cutoff,'showing the same simulated hidden line does not replay stale voice');
  assert(invisiblePeak<.00015,'simulated hide silences native speech PCM');
  console.log(JSON.stringify({kind:'synthetic-only-visibility-handler',invisiblePeak}));
  console.log('PASS actual glyph-paced NPC PCM, skip, Escape, mute, unmute and synthetic handler cancellation.');
},{multiPage:true,bundle:process.env.VOICE_BUNDLE}).catch(e=>{console.error(e);process.exitCode=1});
