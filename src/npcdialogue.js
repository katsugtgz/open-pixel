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
  let current=null, timeout, unlockTimer, modal, worldInputAfter=0;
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
    if(!current || current.phase!=='lines')return;
    before().textContent=current.lines[current.index];
    modal.dataset.typing='false';
  }
  function showLine(){
    const scene=current, line=scene.lines[scene.index], letters=Array.from(line);
    modal.dataset.line=String(scene.index);
    modal.dataset.typing=motion()?'true':'false';
    byId('npcDialogueAnnouncement').textContent=line;
    byId('npcDialogueCount').textContent=(scene.index+1)+' / '+scene.lines.length;
    next().textContent=scene.index===scene.lines.length-1?'Show choices':'Next';
    npcSpeech.play(scene.id);
    if(!motion()){
      before().textContent=line;
      npcSpeech.glyph(letters[0],true);npcSpeech.finish();
      return;
    }
    let index=1;
    before().textContent=letters[0];
    npcSpeech.glyph(letters[0]);
    const tick=()=>{
      if(current!==scene || scene.phase!=='lines')return;
      index++;
      before().textContent=letters.slice(0,index).join('');
      npcSpeech.glyph(letters[index-1]);
      if(index<letters.length)timeout=setTimeout(tick,26);
      else {modal.dataset.typing='false';npcSpeech.finish();}
    };
    timeout=setTimeout(tick,26);
  }
  function focusBack(scene){
    const el=scene.origin;
    if(el!==document.body && el!==document.documentElement && canFocusMenuItem(el))el.focus({preventScroll:true});
    else byId('webglCanvas').focus({preventScroll:true});
  }
  function restore(fromPointer=false){
    if(!current)return;
    const scene=current;
    current=null;disconnect();clearTimeout(unlockTimer);clearMovement();
    worldInputAfter=fromPointer ? performance.now()+175 : 0;
    byId('marketContent').inert=false;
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
  }
  function holdChoices(scene){
    clearTimeout(unlockTimer);
    scene.blockUntil=performance.now()+360;
    byId('marketContent').inert=true;
    unlockTimer=setTimeout(()=>{if(current===scene)byId('marketContent').inert=false;},360);
  }
  function showOptions(){
    const scene=current;
    scene.phase='options';
    disconnect();removeIntro();scene.onOptions();
    // A sequence of quick taps must settle before the new panel accepts transactions.
    holdChoices(scene);
  }
  function advance(){
    if(!current || current.phase!=='lines')return;
    if(modal.dataset.typing==='true'){showWhole();return;}
    if(current.index+1===current.lines.length){showOptions();return;}
    current.index++;showLine();
  }
  function begin(id,onOptions){
    const actor=villageActors.find(({node})=>node.villagerId===id);
    if(!actor || current || hasDialog())return;
    current={actor,id,onOptions,index:0,phase:'lines',camera:{...camState},
      markerVisible:actor.marker.visible,farmerVisible:farmerObj.group.visible,origin:document.activeElement,
      lines:words[id][Math.min(state.village.story[id]||0,3)]};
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
    modal.classList.remove('hidden');modal.showModal();next().focus({preventScroll:true});
    const pose=cut();
    if(motion())gsap.to(camState,{...pose,duration:.44,ease:'power2.inOut',onUpdate:updateCameraFromState});
    else{Object.assign(camState,pose);updateCameraFromState();}
    showLine();
  }
  function init(){
    modal=byId('npcDialogueModal');
    modal.addEventListener('click',e=>{
      if(e.target.closest('#npcDialogueClose'))restore(e.detail>0);
      else advance();
    });
    modal.addEventListener('cancel',e=>{e.preventDefault();restore();});
    modal.addEventListener('keydown',e=>{
      if(e.key==='Escape'){e.stopPropagation();e.preventDefault();restore();return;}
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
      if(current?.phase==='options'&&!allowsAction())holdChoices(current);
    },true);
    options.addEventListener('click',e=>{
      // Same-coordinate taps can fall outside the newly placed book, on its
      // backdrop or Close. The entire pointer surface waits for a fresh gesture.
      if(e.detail && current?.phase==='options'&&!allowsAction()){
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
  const allowsAction=()=>!current || current.phase!=='options' || performance.now()>=current.blockUntil;
  return {init,begin,restore,allowsAction};
})();
