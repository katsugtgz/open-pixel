// World conversations are deliberately separate from the transactional market.
// One gesture reveals or advances one line; only an explicit last gesture opens choices.
const npcDialogue=(()=>{
  const words={
    mira:[
      ["Hey, I'm Mira. The Skywhale carried our mail before the fog rolled in.",
       "If we get the market going again, maybe she'll find her way home.",
       "Could you grow a Honey Carrot for my first stall?"],
      ["Did you hear that gust? It sent half my stock straight into the falls.",
       "A sturdier crate would keep everything here, where it belongs.",
       "Two oak planks should do it. Can you make them at the workshop?"],
      ["I've almost got the mail packed. It's going a long way.",
       "A little jar of jam makes a long journey feel a bit more like home.",
       "Do you have some Orchard jam I could tuck in?"],
      ["The market feels like itself again.", "Thanks for helping me get every letter sent.", "Come see what I've got on the stall today."]
    ],
    pip:[
      ["Hello! I'm Pip. It's been quiet since the other cooks left.",
       "I could use a little help getting breakfast started.",
       "Press two Honey Carrots into a Sunrise juice. I'll trade you my best soup recipe."],
      ["Brr. It gets cold up at the lookout.",
       "A Sky trout from the pier and a moon cap make a proper warm meal.",
       "Bring Fisher's stew and nobody has to stand watch on an empty stomach."],
      ["We used to watch for the Skywhale's shadow while the loaves cooled.",
       "I think it's time to set out a picnic again.",
       "A Cloud loaf and Comet cordial would be just right."],
      ["All the mail is ready, and so is the kitchen.", "Thanks for coming back to see me.", "Would you like to cook something?"]
    ],
    flint:[
      ["Flint. Mind the hot side of the forge.",
       "The lighthouse needs a new lens before anyone can see through the fog.",
       "Mine a crystal vein, then polish two crystals into a Prism lens."],
      ["Good lens. Now it needs a steady frame.",
       "Oak and crystal together can hold a light through the thickest fog.",
       "Make a Star lantern and we'll guide our pilot in."],
      ["Hear that rattle? It's the landing rail.",
       "We need solid timber there; cut the wood, not corners.",
       "Bring two oak planks and three crystals and I'll finish the rail."],
      ["The light is steady and the rail has stopped rattling.", "All my letters are sent. Good work.", "Need the forge again? It's yours to use."]
    ]
  };
  // Read the completed letter index, not the freshly incremented quest stage.
  const thanks={
    mira:[
      ["Look at that color. You grew this here? Thank you.",
       "I'll put it right at the front of the stall."],
      ["That crate's not going anywhere, even in a gale.",
       "Now I can pack the mail without losing it to the falls."],
      ["A little taste of home, ready to travel.",
       "Thanks for helping me send every letter."]
    ],
    pip:[
      ["That's a bright start to the day. Thank you!",
       "Here, take my stew recipe. Don't skimp on the moon cap."],
      ["That'll keep the lookout warm. It smells wonderful.",
       "One bowl for the watch and one for the road."],
      ["The bread's still warm. That's a proper picnic.",
       "Thanks for bringing the kitchen back to life."]
    ],
    flint:[
      ["Clear as a bell. That lens will cut right through the fog.",
       "Good work. I'll fit it before the light fades."],
      ["The lantern stands steady. That's what matters.",
       "I'll raise it where the pilot can see."],
      ["Solid timber. The landing rail won't rattle again.",
       "That's my last letter. You've earned a rest."]
    ]
  };
  let current=null, timeout, unlockTimer, modal, worldInputAfter=0, choicesAfter=0;
  const speaks=()=>current?.phase==='lines'||current?.phase==='delivery';
  const motion=()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const before=()=>byId('npcDialogueLine');
  const next=()=>byId('npcDialogueNext');
  const disconnect=()=>{clearTimeout(timeout);npcSpeech.stop();};
  function cut(){
    if(!current)return;
    const p=current.actor.node.group.getWorldPosition(new THREE.Vector3());
    return {targetX:p.x,targetY:p.y+.87,targetZ:p.z,
      azimuth:{mira:-.45,pip:-.16,flint:-.08}[current.id],polar:1.39,
      distance:innerWidth<600?3.72:3.25};
  }
  function showWhole(){
    clearTimeout(timeout);
    npcSpeech.stop();
    if(!speaks())return;
    before().textContent=current.lines[current.index];
    modal.dataset.typing='false';
  }
  function showLine(){
    const scene=current, line=scene.lines[scene.index], letters=Array.from(line);
    modal.dataset.line=String(scene.index);
    modal.dataset.typing=motion()?'true':'false';
    byId('npcDialogueAnnouncement').textContent=line;
    byId('npcDialogueCount').textContent=(scene.index+1)+' / '+scene.lines.length;
    next().textContent=scene.index===scene.lines.length-1?(scene.phase==='delivery'?'Done':'Show choices'):'Next';
    npcSpeech.play(scene.id);
    if(!motion()){
      before().textContent=line;
      npcSpeech.glyph(letters[0],true);npcSpeech.finish();
      return;
    }
    const interval=26;
    let index=1, lastTick=performance.now();
    before().textContent=letters[0];
    npcSpeech.glyph(letters[0]);
    const tick=()=>{
      if(current!==scene || !speaks())return;
      // A busy renderer can delay the timer by several glyph intervals.
      // Recover up to one additional glyph per tick, not the whole backlog.
      // Each configured voice has a cadence of at least two glyphs, so
      // this keeps at most one syllable per callback without phrase bursts.
      const now=performance.now();
      const count=Math.min(2,Math.max(1,Math.floor((now-lastTick)/interval)));
      lastTick=now;
      const end=Math.min(index+count,letters.length);
      while(index<end){
        index++;
        before().textContent=letters.slice(0,index).join('');
        npcSpeech.glyph(letters[index-1]);
      }
      if(index<letters.length)timeout=setTimeout(tick,interval);
      else {modal.dataset.typing='false';npcSpeech.finish();}
    };
    timeout=setTimeout(tick,interval);
  }
  function focusBack(scene){
    const el=scene.origin;
    if(el!==document.body && el!==document.documentElement && canFocusMenuItem(el))el.focus({preventScroll:true});
    else byId('webglCanvas').focus({preventScroll:true});
  }
  function restore(fromPointer=false){
    if(!current)return;
    const scene=current;
    current=null;disconnect();releaseChoices();clearMovement();
    worldInputAfter=fromPointer ? performance.now()+175 : 0;
    removeIntro();
    delete document.body.dataset.npcCinematic;
    scene.actor.marker.visible=scene.markerVisible;
    farmerObj.group.visible=scene.farmerVisible;
    gsap.killTweensOf(camState);
    Object.assign(camState,scene.camera);updateCameraFromState();
    focusBack(scene);
  }
  function removeIntro(){
    if(modal.open)modal.close();
    modal.classList.add('hidden');
    delete modal.dataset.speaker;
    delete modal.dataset.mode;
  }
  function releaseChoices(){
    clearTimeout(unlockTimer);
    choicesAfter=0;
    byId('marketContent').inert=false;
  }
  function holdChoices(){
    clearTimeout(unlockTimer);
    choicesAfter=performance.now()+360;
    byId('marketContent').inert=true;
    unlockTimer=setTimeout(releaseChoices,360);
  }
  function showOptions(){
    const scene=current;
    scene.phase='options';
    disconnect();removeIntro();scene.onOptions();
    // A sequence of quick taps must settle before the new panel accepts transactions.
    holdChoices();
  }
  function finishDelivery(fromPointer){
    const scene=current;
    disconnect();removeIntro();
    if(scene.delivery.resumeLocal){
      scene.phase='options';
      scene.delivery=null;
    }else restore(fromPointer);
    holdChoices();
    byId('closeMarket').focus({preventScroll:true});
    const done=scene.deliveryDone;
    scene.deliveryDone=null;
    done?.();
    if(fromPointer)worldInputAfter=performance.now()+175;
  }
  function dismiss(fromPointer=false){
    if(current?.phase==='delivery')finishDelivery(fromPointer);
    else restore(fromPointer);
  }
  function advance(fromPointer=false){
    if(!speaks())return;
    if(modal.dataset.typing==='true'){showWhole();return;}
    if(current.index+1===current.lines.length){
      if(current.phase==='delivery')finishDelivery(fromPointer);
      else showOptions();
      return;
    }
    current.index++;showLine();
  }
  function begin(id,onOptions,delivery=null){
    const actor=villageActors.find(({node})=>node.villagerId===id);
    if(!actor || current || (!delivery&&hasDialog()))return false;
    current={actor,id,onOptions,index:0,phase:delivery?'delivery':'lines',camera:{...camState},delivery,
      deliveryDone:delivery?.done,
      markerVisible:actor.marker.visible,farmerVisible:farmerObj.group.visible,origin:document.activeElement,
      lines:delivery?.lines||words[id][Math.min(state.village.story[id]||0,3)]};
    gsap.killTweensOf(camState);clearMovement();pendingPlots.length=0;queuedWalk=null;targetHint(null);
    if(selectionRing)selectionRing.visible=false;
    actor.marker.visible=false;
    // The farmer is standing in front of the shot, not moving or disappearing from the world.
    farmerObj.group.visible=false;
    document.body.dataset.npcCinematic=id;
    modal.dataset.speaker=id;
    byId('npcDialogueName').textContent=economy.people[id].name;
    byId('npcDialogueRole').textContent=economy.people[id].role;
    byId('npcDialoguePortrait').src=villagerPortrait(id);
    openIntro();
    const pose=cut();
    if(motion())gsap.to(camState,{...pose,duration:.44,ease:'power2.inOut',onUpdate:updateCameraFromState});
    else{Object.assign(camState,pose);updateCameraFromState();}
    return true;
  }
  function openIntro(){
    modal.dataset.speaker=current.id;
    modal.dataset.mode=current.phase==='delivery'?'delivery':'intro';
    if(current.phase==='delivery')byId('marketContent').inert=true;
    modal.classList.remove('hidden');modal.showModal();next().focus({preventScroll:true});
    showLine();
  }
  function thank(id,ref,done){
    const lines=thanks[id]?.[ref];
    if(!lines)return false;
    if(!current)return begin(id,null,{lines,done,resumeLocal:false});
    if(current.id!==id||current.phase!=='options')return false;
    clearTimeout(unlockTimer);
    Object.assign(current,{index:0,phase:'delivery',lines,delivery:{resumeLocal:true},deliveryDone:done});
    openIntro();
    return true;
  }
  function init(){
    modal=byId('npcDialogueModal');
    modal.addEventListener('click',e=>{
      if(e.target.closest('#npcDialogueClose'))dismiss(e.detail>0);
      else advance(e.detail>0);
    });
    modal.addEventListener('cancel',e=>{e.preventDefault();dismiss();});
    modal.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.stopPropagation();e.preventDefault();dismiss();return;}
      if(e.key==='Tab'){
        const close=byId('npcDialogueClose'),active=document.activeElement;
        if(e.shiftKey?active===close:active===next()){
          e.preventDefault();(e.shiftKey?next():close).focus({preventScroll:true});
        }
        return;
      }
      if((e.key==='Enter'||e.key===' ')&&!e.altKey&&!e.metaKey&&!e.ctrlKey){
        if(e.repeat){e.preventDefault();e.stopPropagation();return;}
        if(e.target===byId('npcDialogueClose'))return;
        e.stopPropagation();e.preventDefault();advance();
      }
    });
    const options=byId('villageModal');
    options.addEventListener('pointerdown',()=>{
      if((!current||current.phase==='options')&&performance.now()<choicesAfter)holdChoices();
    },true);
    options.addEventListener('click',e=>{
      // Same-coordinate taps can fall outside the newly placed book, on its
      // backdrop or Close. The entire pointer surface waits for a fresh gesture.
      if(e.detail && !allowsAction()){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    window.addEventListener('pointerdown',e=>{
      if(e.target===byId('webglCanvas') && performance.now()<worldInputAfter){
        e.preventDefault();e.stopImmediatePropagation();
      }
    },true);
    window.addEventListener('resize',()=>{
      if(!current)return;
      gsap.killTweensOf(camState);
      Object.assign(camState,cut());updateCameraFromState();
    });
  }
  const allowsAction=()=>(!current||current.phase==='options')&&performance.now()>=choicesAfter;
  return {init,begin,thank,restore,allowsAction};
})();
