// A neighbour visit is a small, separate 2D scene. The homestead and its WebGL
// buffers stay resident, but rendering pauses until the farmer returns.
const journey = (() => {
  const stops = {
    bramble: { name: 'Bramblebank', host: 'Mira', crop: 'popberry', qty: 2, verb: 'Pick berries', other: 'copper' },
    copper: { name: 'Copperwick', host: 'Pip', crop: 'honey', qty: 1, verb: 'Gather honey', other: 'bramble' }
  };
  let key, g, ground, time, x, y, goal, lastStep, note;
  const images = {};
  const modal = document.createElement('div');
  modal.id = 'visitModal';
  modal.className = 'hidden';
  modal.setAttribute('role','dialog');
  modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-labelledby','visitName');
  modal.innerHTML = `
    <section>
      <header><h2 id="visitName"></h2><span id="visitStats"></span><button id="visitHome">Home</button></header>
      <div id="visitScene"><canvas width="320" height="192" aria-label="Walk by clicking the meadow"></canvas>
        <button id="visitGather"></button><button id="visitTalk"></button>
      </div>
      <div id="visitLine" role="status"></div>
      <footer><div id="visitBag"></div><button id="visitOther"></button><button id="visitMake">Workshop</button></footer>
    </section>`;
  document.body.append(modal);
  const canvas = modal.querySelector('canvas');
  const done = id => !!state.village.visits?.[id];

  function page(v) {
    return marketHeading('Neighbour farms', 'Visit by mail ferry. Each host shares one harvest per day.') +
      Object.entries(stops).map(([id,s]) =>
        '<div class="marketRow">' + itemIcon(s.crop) + '<div class="rowCopy"><b>' + s.name +
        '</b><small>' + s.host + ' · ' + (done(id) ? 'Picked today' : s.verb + ' · 2 energy') +
        '</small></div>' + actionButton('travel',id,'Visit') + '</div>').join('') +
      '<div class="marketRow">' + itemIcon('wine') + '<div class="rowCopy"><b>The first vintage</b>' +
      '<small>Ferment two Pop Berries and honey in Make. Take one bottle to Pip in Copperwick for 165G and a new recipe.</small>' +
      '<div class="needs">' + ingredients({wine:1}) + '</div></div>' +
      (state.claimedQuests.q_cellar ? '' : trackButton('q_cellar')) +
      actionButton('tab','make','Make') + '</div>' +
      '<p>' + (done('cellar') ? 'Cellar closed until dawn.' : 'One delivery per day.') +
      ' · ' + (v.vintages || 0) + ' bottles delivered</p>';
  }
  function rect(x,y,w,h,c) {
    g.fillStyle = '#' + c;
    g.fillRect(x,y,w,h);
  }
  function sprite(id,x,y,w) {
    const img = images[id];
    if (img?.naturalWidth) g.drawImage(img,Math.round(x-w/2),Math.round(y-w),w,w);
  }
  // Pre-render terrain once per crossing. All positions are logical pixels.
  function paint() {
    const autumn = key === 'copper';
    ground = document.createElement('canvas');
    ground.width = 320; ground.height = 192;
    g = ground.getContext('2d');
    g.imageSmoothingEnabled = false;
    let seed = autumn ? 46 : 15;
    const rand = n => (seed = (seed * 16807) % 2147483647) % n;
    rect(0,0,320,192,autumn?'efad66':'95ca65');
    for(let i=0;i<1300;i++){
      const x=rand(320),y=rand(192);
      rect(x,y,2+rand(4),1+rand(2),autumn?['ffce71','dd9059'][i%2]:['acda72','78b956'][i%2]);
      if(i%28===0) {
        rect(x,y,1,4,'427843'); rect(x-1,y,3,2,i%3?'fff5bd':'f45678');
      }
    }
    const path = autumn?'d37c53':'efbf77';
    for(let j=0;j<192;j+=3){
      rect(145-rand(5),j,31+rand(8),3,path);
      if(j>105 && j<141) rect(45-rand(6),j,230+rand(7),3,path);
    }
    for(let i=0;i<300;i++){
      const x=rand(320),y=rand(192);
      if(Math.abs(x-160)<14 || (x>46 && x<274 && Math.abs(y-124)<14))rect(x,y,3,2,'fddb91');
    }
    // Layered foliage, tree trunks and split-rail fencing.
    const tree=(tx,ty)=>{
      rect(tx-12,ty,26,3,'648543'); rect(tx-3,ty-12,7,14,'6f4036'); rect(tx-2,ty-11,2,10,'a75b3c');
      for(const [dx,dy,r] of [[0,-20,19],[-9,-18,12],[9,-20,11],[0,-30,13]]){
        const colors=autumn?['934145','ce5341','f6873b','ffd258']:['24574b','277a54','54a449','94ce52'];
        for(let j=0;j<4;j++){
          const a=r-j*2;
          rect(tx+dx-a,ty+dy-a-j*3+5,a*2,a*2-10,colors[j]);
          rect(tx+dx-a+5,ty+dy-a-j*3,a*2-10,a*2,colors[j]);
        }
      }
    };
    for(let i=0;i<13;i++)tree(i*27,32+rand(10));
    for(const x of [6,314]) for(const y of [70,96,172,196])tree(x,y);
    for(const x of [17,197]){
      rect(x,159,108,4,'844536');rect(x,158,108,2,'ffe395');
      for(let i=x;i<=x+108;i+=18){rect(i,153,5,15,'754333');rect(i+1,154,3,10,'db8743');rect(i,153,5,3,'ffdc81');}
    }
    // Cottage with lit windows, chimney and alternating shingle rows.
    rect(118,37,84,46,'683541');rect(122,40,76,39,'ffe29c');
    rect(176,10,10,24,'934846');rect(174,9,14,4,'653346');
    for(let j=0;j<9;j++){
      const x=126-j*2,y=16+j*4,w=320-2*x;
      rect(x-2,y,w+4,7,'522e42');rect(x,y,w,5,autumn?'375169':'a63c51');
      for(let i=x+j%2*4;i<x+w-5;i+=8)rect(i,y,6,3,autumn?'528697':'ed624a');
    }
    rect(151,56,18,27,'673342');rect(154,59,12,24,'a76343');rect(163,69,2,2,'ffd064');
    for(const x of [128,175]){
      rect(x,57,17,16,'6d3844');
      for(const dx of [2,9])for(const dy of [2,8])rect(x+dx,57+dy,5,5,'ffb93d');
      sprite('flowerbox',x+8,86,23);
    }
    g=canvas.getContext('2d');g.imageSmoothingEnabled=false;
  }
  function refresh(){
    const stop=stops[key];
    byId('visitStats').textContent=state.gold+'G · '+state.village.energy+' energy';
    byId('visitBag').innerHTML=['popberry','honey','wine'].map(k =>
      '<span title="'+economy.items[k].name+'">'+itemIcon(k)+owned(k)+'</span>').join('');
    byId('visitLine').textContent=note;
    byId('visitGather').disabled=done(key);
    byId('visitGather').textContent=done(key)?'Picked today':stop.verb+' · 2⚡';
    byId('visitTalk').textContent=key==='copper' && owned('wine') && !done('cellar')?'Give wine · 165G':'Talk to '+stop.host;
  }
  function start(id){
    if(!Object.hasOwn(stops,id))return;
    if(farmerObj.walking || farmerObj.acting || queuedWalk || activeCast || mailFlight){
      byId('marketNote').textContent='Finish your current action before boarding.';
      return;
    }
    closeModal('villageModal');
    openModal('visitModal');
    key=id;
    x=160; y=172; time=lastStep=0; goal=null;
    const s=stops[key];
    note=id==='bramble'?'Mira · “Help yourself to a basket. Pip keeps bees across the water.”':
      'Pip · “I’ll pay 165G for one bottle of Pop Berry Wine each day.”';
    byId('visitName').textContent=s.name;
    byId('visitOther').textContent='To '+stops[s.other].name;
    if (!images.farmerIdle) {
      for(const k of ['farmerIdle','farmerWalk','popberry','honey','beehive','barrel','flowerbox','monarch','catSit','chicken','sprout','lantern']){
        images[k]=new Image();
        images[k].src=ASSETS[k];
      }
      for(const k of ['mira','pip']){
        images[k]=new Image();images[k].src=drawNeighbour(k,0).toDataURL();
      }
    }
    paint();refresh();
    byId('visitHome').focus({preventScroll:true});
    playSfx('chest');
  }
  function home(tab){
    key=null;goal=null;
    closeModal('visitModal');
    if(tab)openVillage(tab);
    else byId('villageButton').focus({preventScroll:true});
  }
  function walk(tx,ty,action) {
    // Both action buttons and mouse walks finish on the open part of the path.
    goal={tx,ty,action};
  }
  function arrive(action){
    if(!action)return;
    let result;
    if(action==='gather'){
      result=economy.command(state,'visitFarm',key,state.day);
      note=result || 'Eat from your bag or rest at home to recover energy.';
    }else if(action==='deliver'){
      result=economy.command(state,'vintage','wine',state.day);
      note=result || 'Pip · “I can only take one bottle per day.”';
    }else note=key==='bramble'?'Mira · “Plant Pop Berry seeds at home. Water twice, harvest, then water again.”':
      done('cellar')?'Pip · “The cellar is full. See you tomorrow!”':
      'Pip · “Open Workshop and ferment two Pop Berries with one honey. Bring me the bottle.”';
    if(result)updateHud();
    playSfx(result?(action==='gather'?'harvest':'trade'):'ui');
    refresh();
  }
  function tick(dt){
    const prev=time;
    time+=dt;
    if(goal){
      const dx=goal.tx-x,dy=goal.ty-y,d=Math.hypot(dx,dy),step=dt*115;
      if(d<=step){
        x=goal.tx;y=goal.ty;
        const action=goal.action;goal=null;arrive(action);
      }else {
        x+=dx*step/d;y+=dy*step/d;
        if(time-lastStep>.27){lastStep=time;playSfx('footstep');}
      }
    }
    if(Math.floor(time)!==Math.floor(prev))byId('visitStats').textContent=state.gold+'G · '+state.village.energy+' energy';
    g.drawImage(ground,0,0);
    const copper=key==='copper';
    for(const dx of [44,66,88]){
      if(copper)sprite('beehive',dx,96,28);
      else for(const dy of [82,100]){
        rect(dx-10,dy-7,21,9,'834437');
        sprite(done(key)?'sprout':'popberry',dx,dy,19);
      }
    }
    sprite(copper?'barrel':'chicken',219,101,25);
    sprite(copper?'barrel':'catSit',278,98,26);
    sprite(copper?'pip':'mira',248,105+Math.sin(time*3),37);
    for(const dx of [128,192])sprite('lantern',dx,105,21);
    for(let i=0;i<4;i++)sprite('monarch',66+Math.cos(time+i*2)*30,72+Math.sin(time*2+i)*10,9);
    rect(Math.round(x)-8,Math.round(y)-1,16,3,'935836');
    sprite(goal?'farmerWalk':'farmerIdle',x,y-(goal?Math.abs(Math.sin(time*12))*3:Math.sin(time*3)),37);
  }
  byId('visitHome').onclick=()=>home();
  byId('visitMake').onclick=()=>home('make');
  byId('visitOther').onclick=()=>start(stops[key].other);
  byId('visitGather').onclick=()=>walk(70,128,'gather');
  byId('visitTalk').onclick=()=>walk(247,128,key==='copper' && owned('wine') && !done('cellar')?'deliver':'talk');
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect();
    const tx=(e.clientX-r.left)*320/r.width,ty=(e.clientY-r.top)*192/r.height;
    if(ty<108 && tx<108)byId('visitGather').click();
    else if(ty<108 && tx>200)byId('visitTalk').click();
    else walk(Math.max(32,Math.min(288,tx)),Math.max(114,Math.min(151,ty)));
  };
  window.addEventListener('keydown',e=>{
    if(!key)return;
    e.stopImmediatePropagation();
    if(e.key==='Escape')home();
    else if(e.key==='Tab'){
      const all=[...modal.querySelectorAll('button:enabled')];
      all[(all.indexOf(document.activeElement)+(e.shiftKey?-1:1)+all.length)%all.length].focus();
      e.preventDefault();
    }else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      e.preventDefault();
      walk(Math.min(288,Math.max(32,x+({ArrowLeft:-18,ArrowRight:18}[e.key]||0))),
        Math.min(151,Math.max(114,y+({ArrowUp:-14,ArrowDown:14}[e.key]||0))));
    }
  },true);
  return {page,start,tick,get active(){return key;},get walking(){return !!goal;}};
})();
