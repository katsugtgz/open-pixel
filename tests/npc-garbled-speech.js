'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {session}=require('./play');
const characters=[['mira','farm','villager:0'],['pip','orchard','villager:1'],['flint','quarry','villager:2']];
const baseline=process.env.VOICE_BASELINE==='1';
const nativeRequested=process.env.NPC_NATIVE_TAB==='1';
const headed=nativeRequested && process.env.NPC_NATIVE_HEADLESS!=='1';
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
  await page.evaluate(nativeProof=>{
    const A=window.__npcPCM={events:[],blocks:[],mix:[],attempts:[],visibility:[],record:false,nativeProof};
    document.addEventListener('visibilitychange', e=>{
      const index=A.visibility.length;
      A.visibility.push({hidden:document.hidden,trusted:e.isTrusted,wall:Date.now(),
        audio:foleyCtx?.currentTime ?? null, typing:byId('npcDialogueModal').dataset.typing==='true',
        line:byId('npcDialogueModal').dataset.line,eventCount:A.events.length,
        index});
    },{capture:true});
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
        const start=osc.start, stop=osc.stop;
        let event;
        osc.start=function(time){
          const modal=byId('npcDialogueModal');
          event={speaker:modal.dataset.speaker,time:performance.now(),audioTime:time,
            ahead:(time-this.context.currentTime),line:modal.dataset.line,glyphs:byId('npcDialogueLine').textContent.length,
            type:this.type};
          A.events.push(event);
          return start.call(this,time);
        };
        osc.stop=function(time){
          if(event && event.plannedEnd===undefined)event.plannedEnd=time;
          return stop.call(this,time);
        };
      }
      return osc;
    };
    AudioNode.prototype.connect=function(destination,...args){
      const ret=connect.call(this,destination,...args);
      if(A.nativeProof && destination===this.context.destination && !A.mixTap){
        const ctx=this.context, proc=ctx.createScriptProcessor(512,1,1), zero=ctx.createGain();
        zero.gain.value=0;connect.call(this,proc);connect.call(proc,zero);connect.call(zero,ctx.destination);
        proc.onaudioprocess=e=>{
          if(!A.record)return;
          let peak=0;
          for(const x of e.inputBuffer.getChannelData(0))peak=Math.max(peak,Math.abs(x));
          A.mix.push({t:e.playbackTime,dataLength:e.inputBuffer.length,peak});
        };
        A.mixTap=proc;
      }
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
  }, nativeRequested);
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
  // Observe actual timer deliveries without replacing product time or state.
  // 26ms is the normal interval; a larger value deliberately delivers late.
  const observeGlyphTimers=interval=>page.evaluate(interval=>{
    const realSetTimeout=window.setTimeout,A=window.__npcPCM;
    const timing=A.glyphTiming={callbacks:[],start:null,elapsed:null};
    timing.restore=()=>{window.setTimeout=realSetTimeout;};
    window.setTimeout=function(fn,ms,...args){
      if(fn?.name!=='tick'||ms!==26||byId('npcDialogueModal').dataset.typing!=='true')
        return realSetTimeout.call(this,fn,ms,...args);
      const scheduled=performance.now();timing.start??=scheduled;
      return realSetTimeout.call(this,()=>{
        const events=A.events.length,delivered=performance.now();
        fn(...args);
        timing.callbacks.push({wait:delivered-scheduled,syllables:A.events.length-events,
          glyphs:Array.from(byId('npcDialogueLine').textContent).length});
        if(byId('npcDialogueModal').dataset.typing==='false')timing.elapsed=performance.now()-timing.start;
      },interval);
    };
  },interval);
  const stopGlyphTimers=()=>page.evaluate(()=>{
    const {restore,callbacks,elapsed}=window.__npcPCM.glyphTiming;
    restore();return {callbacks,elapsed};
  });
  let naturalMira;
  const cases=[];
  for(const [index,c] of characters.entries()){
    const old=await count();
    await record();
    let firstPhysicalGesture;
    if(index===0)await observeGlyphTimers(26);
    try{
      firstPhysicalGesture=await open(c,index===0);
      await finished();
    }finally{if(index===0)naturalMira=await stopGlyphTimers();}
    await page.waitForTimeout(180);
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

  // The natural line above still has its original 12s gate. Here the extra
  // requested delay is itself synthetic: measure progress per real delivered
  // callback, with a finite watchdog based on the observed natural scheduler.
  const deliberateDelay=210, glyphCount=Array.from(cases[0].text).length;
  const callbackLimit=Math.ceil((glyphCount-1)/2);
  assert(naturalMira.callbacks.length>0,'natural Mira timer delivery measured');
  const naturalWorst=Math.max(...naturalMira.callbacks.map(c=>c.wait));
  assert(Number.isFinite(naturalWorst)&&naturalWorst>0,'natural scheduler latency measured');
  // Budget each deliberate delay plus the worst actual natural delivery,
  // and one additional observed delivery for the browser poll.
  const watchdog=Math.ceil(callbackLimit*(deliberateDelay+naturalWorst)+naturalWorst);
  const priorDelayed=await count();
  await record();await observeGlyphTimers(deliberateDelay);
  let delayedTiming;
  try{
    await open(characters[0]);
    await page.waitForFunction(limit=>window.__npcPCM.glyphTiming.callbacks.length>=limit ||
      byId('npcDialogueModal').dataset.typing==='false',callbackLimit,{timeout:watchdog,polling:30});
    await page.waitForTimeout(180);
  }catch(error){
    const receipt=await page.evaluate(old=>{
      const A=window.__npcPCM;
      return {callbacks:A.glyphTiming.callbacks,elapsed:A.glyphTiming.elapsed,
        glyphs:Array.from(byId('npcDialogueLine').textContent).length,
        typing:byId('npcDialogueModal').dataset.typing,syllables:A.events.length-old};
    },priorDelayed).catch(observation=>({observationError:observation.message}));
    console.error(JSON.stringify({kind:'late-glyph-timer-failure',callbackLimit,naturalWorst,watchdog,...receipt}));
    throw error;
  }finally{delayedTiming=await stopGlyphTimers();}
  const delayed=await page.evaluate(old=>{
    const A=window.__npcPCM;A.record=false;
    const samples=A.blocks.flatMap(x=>x.data), events=A.events.slice(old);
    return {text:byId('npcDialogueLine').textContent,typing:byId('npcDialogueModal').dataset.typing,
      syllables:events.length,uniqueGlyphs:new Set(events.map(x=>x.glyphs)).size,
      maxLookahead:Math.max(0,...events.map(e=>e.ahead)),frames:samples.length,
      peak:samples.reduce((p,x)=>Math.max(p,Math.abs(x)),0)};
  },priorDelayed);
  const {callbacks,elapsed}=delayedTiming;
  console.log(JSON.stringify({kind:'late-glyph-timer',...delayed,callbacks:callbacks.length,
    elapsed,callbackLimit,naturalWorst,watchdog,observedGlyphs:Array.from(delayed.text).length}));
  try{
    assert(callbacks.length>=10&&callbacks.every(c=>c.wait>=200),'delayed timer seam actually exercised');
    assert.equal(callbacks.length,callbackLimit,'late typing completes within the exact two-glyph callback budget');
    assert(callbacks.every((c,index)=>c.glyphs===Math.min(glyphCount,1+2*(index+1))),
      'each delayed callback reveals two glyphs, except the final remainder');
    assert(Number.isFinite(elapsed)&&delayed.typing==='false','late callback budget completes the line');
    assert.equal(delayed.text,cases[0].text,'delay must not drop letters');
    assert(callbacks.every(c=>c.syllables<=1)&&delayed.syllables>=7&&delayed.uniqueGlyphs>=7&&delayed.maxLookahead<=.024,
      'late callbacks preserve glyph-paced speech without phrase bursts');
    assert(delayed.frames>2400&&delayed.peak>.02&&delayed.peak<.4,'delayed text has measured NPC-only PCM with headroom');
  }catch(error){
    console.error(JSON.stringify({kind:'late-glyph-timer-failure',...delayed,callbacks,elapsed,callbackLimit,naturalWorst,watchdog}));
    throw error;
  }
  await page.keyboard.press('Escape');await frame();

  await open(characters[0]);await page.waitForFunction(()=>byId('npcDialogueModal').dataset.typing==='true'&&byId('npcDialogueLine').textContent.length>=4);
  await page.locator('#npcDialogueNext').dblclick({delay:30});
  await page.locator('#npcDialogueModal[data-line="1"][data-typing=true]').waitFor({state:'visible'});
  await page.locator('#npcDialogueNext').click();await finished();
  const skipped=await count();
  await record();await page.waitForTimeout(240);
  const skip=await page.evaluate(()=>{
    const A=window.__npcPCM;A.record=false;
    const samples=A.blocks.slice(-9).flatMap(x=>x.data);
    return {frames:samples.length,peak:samples.reduce((p,x)=>Math.max(p,Math.abs(x)),0)};
  });
  assert.equal(await count(),skipped,'Skip must not queue remaining letters');
  assert(skip.frames>=3*512&&skip.peak<.00015,'Skip has measured silent speech PCM');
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
  await record();
  // A 145ms accent can fit entirely inside a slow render. Main-thread
  // ScriptProcessor callbacks can lose that whole buffer; observe the
  // existing NPC-only PCM tap on the audio render thread instead.
  await page.evaluate(async()=>{
    const A=window.__npcPCM,ctx=foleyCtx;
    const source=`class NpcAccentObserver extends AudioWorkletProcessor {
      constructor(){super();this.blocks=null;this.port.onmessage=({data})=>{
        if(data==='start'){this.blocks=[];this.port.postMessage({started:true});}
        else if(data==='finish'){this.port.postMessage({blocks:this.blocks,rate:sampleRate});this.blocks=null;}
      };}
      process(inputs){
        const samples=inputs[0]?.[0];
        if(this.blocks && samples){
          let peak=0;for(const x of samples)peak=Math.max(peak,Math.abs(x));
          this.blocks.push({frame:currentFrame,frames:samples.length,peak});
        }
        return true;
      }
    }
    registerProcessor('npc-accent-observer',NpcAccentObserver);`;
    await ctx.audioWorklet.addModule('data:text/javascript,'+encodeURIComponent(source));
    const node=new AudioWorkletNode(ctx,'npc-accent-observer',{outputChannelCount:[1],channelCount:1,channelCountMode:'explicit'});
    const zero=ctx.createGain();zero.gain.value=0;
    A.tap.connect(node);node.connect(zero);zero.connect(ctx.destination);
    const request=command=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('NPC accent observer did not respond')),12000);
      node.port.onmessage=({data})=>{clearTimeout(timer);resolve(data);};
      node.port.postMessage(command);
    });
    A.accentObserver={request,dispose:()=>{A.tap.disconnect(node);node.disconnect();zero.disconnect();node.port.close();}};
    await request('start');
  });
  await open(characters[0]);await finished();await page.waitForTimeout(200);
  assert((await count())-muted===1,'instant text gives one expressive voice accent, not a queued phrase');
  const accent=await page.evaluate(async old=>{
    const A=window.__npcPCM;A.record=false;
    const event=A.events[old];
    const legacyPeak=A.blocks.flatMap(x=>x.data).reduce((p,x)=>Math.max(p,Math.abs(x)),0);
    const {blocks,rate}=await A.accentObserver.request('finish');A.accentObserver.dispose();
    // Measure only complete audio quanta inside this accent's scheduled window.
    const inside=blocks.filter(b=>b.frame/rate>=event.audioTime &&
      (b.frame+b.frames)/rate<=event.plannedEnd);
    return {event,legacyPeak,peak:inside.reduce((p,b)=>Math.max(p,b.peak),0),
      frames:inside.reduce((n,b)=>n+b.frames,0),rate};
  },muted);
  console.log(JSON.stringify({kind:'reduced-motion-accent',...accent}));
  assert(accent.frames>2400,'reduced motion has measured NPC-only audio render frames');
  assert(accent.peak>.01,'reduced motion retains actual audible NPC texture');
  await page.keyboard.press('Escape');await page.emulateMedia({reducedMotion:'no-preference'});
  const nativeReport={kind:'native-hidden-tab',status:'UNREACHED',headed,attempts:[]};
  if(!nativeRequested)nativeReport.reason='Opt in with NPC_NATIVE_TAB=1; no OS/browser visibility claim.';
  if(nativeRequested){
    const context=page.context();
    let gameCdp, info, front, targetId, w, frontWindow;
    const activate=id=>gameCdp.send('Target.activateTarget',{targetId:id});
    const trustedHidden=(after)=>page.waitForFunction(after=>window.__npcPCM.visibility
      .find(e=>e.index>=after && e.hidden && e.trusted),after,{timeout:2000,polling:30})
      .then(h=>h.jsonValue(),()=>null);
    const peak=async(from,to=null)=>page.evaluate(({from,to})=>{
      const A=window.__npcPCM, inside=b=>b.t>=from&&(to===null||b.t<=to);
      const voice=A.blocks.filter(inside), mix=A.mix.filter(inside);
      return {
        voiceFrames:voice.reduce((n,b)=>n+b.data.length,0),
        voicePeak:voice.reduce((p,b)=>b.data.reduce((q,x)=>Math.max(q,Math.abs(x)),p),0),
        mixFrames:mix.reduce((n,b)=>n+b.dataLength,0),
        mixPeak:mix.reduce((p,b)=>Math.max(p,b.peak),0)
      };
    },{from,to});
    try{
      try{
        gameCdp=await context.newCDPSession(page);
        await gameCdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
        info=(await gameCdp.send('Target.getTargetInfo')).targetInfo;
        w=await gameCdp.send('Browser.getWindowForTarget',{targetId:info.targetId});
        const pageCreated=context.waitForEvent('page',{timeout:3000});
        // Attach a rejection handler immediately in case target creation fails.
        pageCreated.catch(()=>{});
        ({targetId}=await gameCdp.send('Target.createTarget',{url:'about:blank',
          browserContextId:info.browserContextId,background:true,newWindow:false}));
        front=await pageCreated;
        const frontCdp=await context.newCDPSession(front);
        await frontCdp.send('Emulation.setFocusEmulationEnabled',{enabled:false});
        frontWindow=await gameCdp.send('Browser.getWindowForTarget',{targetId});
        await frontCdp.detach();
      }catch(e){nativeReport.reason='Native tab setup unavailable: '+e.message;}
      if(!nativeReport.reason && frontWindow.windowId!==w.windowId)
        nativeReport.reason='Other tab not created in the same native window';
      for(let i=0;front && w?.windowId===frontWindow?.windowId && i<3 && nativeReport.status!=='PASS';i++){
        const a={attempt:i+1};nativeReport.attempts.push(a);
        await activate(info.targetId);
        const foreground=await page.waitForFunction(()=>!document.hidden&&document.hasFocus(),null,{timeout:2000,polling:30}).then(()=>true,()=>false);
        if(!foreground){nativeReport.reason='Game never received real foreground focus';break;}
        if(await page.locator('#npcDialogueModal').isVisible())await page.keyboard.press('Escape');
        const before=await page.evaluate(()=>{
          const A=window.__npcPCM;A.blocks=[];A.mix=[];A.record=true;
          return {vis:A.visibility.length,eventCount:A.events.length};
        });
        await open(characters[0]);
        await page.waitForFunction(before=>{
          const A=window.__npcPCM, audio=foleyCtx?.currentTime;
          return byId('npcDialogueModal').dataset.typing==='true' &&
            A.events.slice(before.eventCount).some(e=>e.audioTime<=audio&&e.plannedEnd>audio+.022) &&
            A.blocks.some(b=>b.data.some(x=>Math.abs(x)>.003));
        },before,{timeout:3500,polling:7});
        await activate(targetId);
        const hidden=await trustedHidden(before.vis);
        a.hidden=hidden;
        if(!hidden){nativeReport.reason='No trusted hidden event after activating the other tab';break;}
        const hadActiveSpeech=await page.evaluate(({before,hidden})=>window.__npcPCM.events
          .slice(before.eventCount,hidden.eventCount).some(e=>e.line===hidden.line &&
            e.audioTime<=hidden.audio&&e.plannedEnd>hidden.audio),{before,hidden});
        a.before=await peak(hidden.audio-.11,hidden.audio);
        if(!(hidden.typing&&hadActiveSpeech&&a.before.voicePeak>.003&&a.before.mixPeak>.003)){
          nativeReport.reason='Trusted hide did not interrupt measured, scheduled speech';continue;
        }
        await front.waitForTimeout(650);
        const during=await page.evaluate(()=>({hidden:document.hidden,eventCount:window.__npcPCM.events.length,
          measuredTime:foleyCtx.currentTime,rate:foleyCtx.sampleRate}));
        if(!during.hidden){nativeReport.reason='Background interval ended before measurement';continue;}
        a.hiddenPCM=await peak(hidden.audio+.16,during.measuredTime-.05);
        if(a.hiddenPCM.voiceFrames<during.rate*.20||a.hiddenPCM.mixFrames<during.rate*.20){
          nativeReport.reason='Background PCM sampling stalled; silence cannot be proven';continue;
        }
        assert.equal(during.eventCount,hidden.eventCount,'trusted hidden tab must schedule no NPC speech');
        assert(a.hiddenPCM.voicePeak<.00015&&a.hiddenPCM.mixPeak<.00015,'actual voice and destination mix silence while hidden');

        await activate(info.targetId);
        const h=await page.waitForFunction(i=>window.__npcPCM.visibility.find(e=>e.index>i && !e.hidden && e.trusted),
          hidden.index,{timeout:2500,polling:30}).then(x=>x.jsonValue(),()=>null);
        a.shown=h;
        if(!h){nativeReport.reason='No trusted foreground return event';continue;}
        await page.waitForTimeout(450);
        a.resumedPCM=await peak(h.audio+.04);
        if(a.resumedPCM.voiceFrames<during.rate*.20){nativeReport.reason='Foreground PCM sampling stalled';continue;}
        assert.equal(await count(),hidden.eventCount,'trusted return must not schedule stale speech');
        assert(a.resumedPCM.voicePeak<.00015,'trusted return must not replay stale speech PCM');
        await finished();
        const nextAt=await page.evaluate(()=>foleyCtx.currentTime);
        await page.locator('#npcDialogueNext').click();
        await page.waitForFunction(nextAt=>{
          const A=window.__npcPCM;
          return byId('npcDialogueModal').dataset.line==='1' &&
            A.blocks.some(b=>b.t>nextAt && b.data.some(x=>Math.abs(x)>.003)) &&
            A.mix.some(b=>b.t>nextAt && b.peak>.003);
        },nextAt,{timeout:2500,polling:20});
        a.nextPCM=await peak(nextAt);
        assert(a.nextPCM.voicePeak>.003&&a.nextPCM.mixPeak>.003,'fresh Next action reaches the destination mix');
        nativeReport.status='PASS';delete nativeReport.reason;
      }
    }catch(e){
      nativeReport.status='FAIL';nativeReport.reason=e.message;
      throw e;
    }finally{
      if(info)await activate(info.targetId).catch(()=>{});
      await front?.close().catch(()=>{});
      await gameCdp?.detach().catch(()=>{});
      fs.writeFileSync(path.join(dir,'native-hidden-tab.json'),JSON.stringify(nativeReport,null,2)+'\n');
      console.log(JSON.stringify(nativeReport));
    }
    if(nativeReport.status!=='PASS')throw Error('Native audio gate '+nativeReport.status+': '+nativeReport.reason);
  }else console.log(JSON.stringify(nativeReport));
  // This separate test exercises the real event handler through a clearly
  // simulated visibility event. It is not proof of the OS/tab delivery seam.
  await page.bringToFront();
  if(await page.locator('#npcDialogueModal').isVisible())await page.keyboard.press('Escape');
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
  const invisible=await page.evaluate(()=>{
    const A=window.__npcPCM;A.record=false;
    const samples=A.blocks.slice(-10).flatMap(x=>x.data);
    A.simulateVisibility(false);
    return {frames:samples.length,peak:samples.reduce((p,x)=>Math.max(p,Math.abs(x)),0)};
  });
  await page.waitForTimeout(235);
  assert.equal(await count(),cutoff,'showing the same simulated hidden line does not replay stale voice');
  assert(invisible.frames>=3*512&&invisible.peak<.00015,'simulated hide has measured silent speech PCM');
  console.log(JSON.stringify({kind:'synthetic-only-visibility-handler',...invisible}));
  console.log('PASS actual glyph-paced NPC PCM, skip, Escape, mute, unmute and synthetic handler cancellation.');
},{multiPage:true,bundle:process.env.VOICE_BUNDLE,launch:nativeRequested ? {
  headless:!headed,
  ignoreDefaultArgs:['--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--disable-background-timer-throttling'],
} : undefined}).catch(e=>{console.error(e);process.exitCode=1});
