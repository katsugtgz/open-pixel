// A room shares live farmers and one permanent sky beacon. Crops, tools and
// inventory stay on each farm. Solo play never polls the host.
const beacon = (() => {
  const api = '/api/v1/beacon';
  const localServer = !!document.querySelector('meta[name="skyhaven-coop"]');
  const peers = new Map();
  let session = null;
  let lights = null;
  let gifted = false;

  function randomId() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2,'0')).join('');
  }

  function init() {
    document.body.insertAdjacentHTML('beforeend', `
      <div id="coopModal" class="hidden" role="dialog" aria-modal="true" aria-labelledby="beaconTitle">
        <section class="pixel-card">
          <header>
            <img src="${ASSETS.lantern}" alt="">
            <div><small>SKYHAVEN &nbsp; / &nbsp; LOCAL CO-OP</small><h2 id="beaconTitle">Twinflame beacon</h2></div>
            <button id="beaconClose" aria-label="Close co-op">×</button>
          </header>
          <div class="beaconContent">
            <p>Fell a tree and mine a crystal with two different farmers to light the sky. Keep your loot. Each helper earns 60G on their first beacon.</p>
            <div id="beaconTasks">
              <div><img src="${ASSETS.axe}" alt=""><b>Fell a tree</b><span id="beaconTree">Open</span></div>
              <div><img src="${ASSETS.pickaxe}" alt=""><b>Mine a crystal</b><span id="beaconCrystal">Open</span></div>
            </div>
            <div id="beaconOffline" hidden>Solo edition. For co-op, run <code>npm start</code> from the project folder and open the host’s http://LAN-IP:3000 address on both devices. Each address has its own save.</div>
            <form id="beaconJoin" hidden>
              <label>Farmer name<input id="beaconName" maxlength="14" required autocomplete="off" spellcheck="false"></label>
              <label>Room code<input id="beaconCode" minlength="4" maxlength="8" required autocomplete="off" spellcheck="false"></label>
              <p>Use the same host and code on two devices or browser profiles. Share movement and beacon progress only.</p>
              <button id="beaconConnect">Create or join room</button>
            </form>
            <div id="beaconLive" hidden>
              <p id="beaconRoster"></p>
              <label><input type="checkbox" id="shareField"> Let room members see my 25 plots while online</label>
              <div id="peerGardens"></div>
              <section id="peerView" hidden>
                <strong id="peerTitle"></strong>
                <div id="peerPlots"></div>
                <small>Live view · Only the owner can farm here</small>
              </section>
              <div><button id="beaconLeave">Leave</button><button id="beaconWave" title="Send a heart (U)">♥ Hi (U)</button><button id="beaconReturn">Back to farm</button></div>
            </div>
            <div id="beaconStatus" role="status"></div>
          </div>
        </section>
      </div>`);
    byId('coopButton').onclick = open;
    byId('beaconJoin').hidden = !localServer;
    byId('beaconOffline').hidden = localServer;
    byId('beaconClose').onclick = byId('beaconReturn').onclick = () => closeModal('coopModal');
    window.addEventListener('keydown', event => {
      if (event.code === 'Escape' && !byId('coopModal').classList.contains('hidden')) {
        event.stopImmediatePropagation();
        closeModal('coopModal');
      }
    }, true);
    if (!localServer) return;
    byId('beaconCode').value = preference('beaconCode', randomId().slice(0,6).toUpperCase());
    byId('beaconName').value = preference('beaconName', 'Farmer ' + randomId().slice(0,3).toUpperCase());
    byId('beaconJoin').onsubmit = join;
    byId('beaconLeave').onclick = leave;
    byId('beaconWave').onclick = wave;
    window.addEventListener('keydown', event => {
      if (event.code === 'KeyU' && !event.repeat && !event.metaKey && !event.altKey && !event.ctrlKey && !hasDialog()) wave();
    });
    window.addEventListener('pagehide', leave);
  }

  function wave() {
    if (!session?.linked || !peers.size || session.sentAt > performance.now()-3000) return;
    session.wave = true;
    session.sentAt = performance.now();
    closeModal('coopModal');
    greet(farmerObj.group);
  }

  function greet(group) {
    const {x,y,z} = group.position;
    spawnFloatingWorldText('♥', x, y+2, z, '#ff86ac');
    spawnPooledBurst(x,y+1,z,0xff719d,9);
    playSfx('pet');
  }

  function open() {
    closeModal('villageModal');
    openModal('coopModal');
    byId('beaconClose').focus();
  }

  function join(e) {
    e.preventDefault();
    if (session) return;
    const room = byId('beaconCode').value.trim().toUpperCase();
    const name = byId('beaconName').value.trim();
    if (!/^[A-Z0-9]{4,8}$/.test(room) || !/^[a-zA-Z0-9 _-]{1,14}$/.test(name)) {
      byId('beaconStatus').textContent = 'Use letters and numbers. Room codes need 4–8 characters.';
      return;
    }
    const farmer = preference('beaconFarmer',randomId());
    savePreference('beaconFarmer',farmer);
    savePreference('beaconName',name);
    savePreference('beaconCode',room);
    session = {room, name, farmer, trees:state.treesChopped, rocks:state.oresMined};
    byId('beaconJoin').hidden = true;
    byId('beaconLive').hidden = false;
    byId('beaconRoster').textContent = 'Room ' + room;
    byId('beaconStatus').textContent = 'Joining…';
    byId('beaconWave').disabled = true;
    poll(session);
  }

  function packet(s, leave = false) {
    const {x,z,facing,acting} = farmerObj;
    return JSON.stringify({
      room:s.room, name:s.name, farmer:s.farmer, x:+x.toFixed(2), z:+z.toFixed(2), facing, acting,
      field:!leave && byId('shareField').checked ? plots.map(p => p.hasSprinkler ? 'sprinkler' :
        p.cropType ? (p.status === 'ripe' ? '+' : '-') + p.cropType : p.status) : null,
      tree:state.treesChopped > s.trees, crystal:state.oresMined > s.rocks, leave, wave:!!s.wave
    });
  }

  function leave() {
    const s = session;
    if (!s) return;
    session = null;
    clearTimeout(s.timer);
    s.controller?.abort();
    if (s.linked) navigator.sendBeacon(api, new Blob([packet(s,true)],{type:'application/json'}));
    clearWorld();
    byId('shareField').checked = false;
    byId('beaconJoin').hidden = false;
    byId('beaconLive').hidden = true;
    byId('beaconStatus').textContent = '';
    byId('beaconTree').textContent = byId('beaconCrystal').textContent = 'Open';
    byId('coopButton').textContent = 'Co-op';
  }

  async function poll(s) {
    s.controller = new AbortController();
    const timeout = setTimeout(() => s.controller.abort(), 6000);
    const waveSent = s.wave;
    let data;
    try {
      const res = await fetch(api, {method:'POST', headers:{'Content-Type':'application/json'},
        body:packet(s), signal:s.controller.signal});
      data = await res.json();
      if (session !== s) return;
      if (!res.ok) {
        leave();
        byId('beaconStatus').textContent = data.error;
        return;
      }
    } catch {
      if (session !== s) return;
      if (s.linked) showToast('Co-op disconnected. Reconnecting…','lantern');
      clearWorld();
      s.linked = false;
      s.summary = null;
      byId('beaconWave').disabled = true;
      byId('beaconStatus').textContent = 'Cannot reach host. Retrying…';
      byId('coopButton').textContent = 'Reconnecting';
      s.timer = setTimeout(() => poll(s),3000);
      return;
    } finally { clearTimeout(timeout); }
    s.linked = true;
    if (waveSent) s.wave = false;
    display(s, data);
    // One request at a time, slow down when waiting alone or backgrounded.
    const delay = document.hidden ? 2500 : data.peers.length ? 220 : 900;
    s.timer = setTimeout(() => poll(s),delay);
  }

  // Only crop names and growth states cross the wire. A visitor never mounts
  // someone else's save or sends gameplay commands to their island.
  let guestId, lastList, lastField;
  function gardens(players) {
    const shared = players.filter(p => p.field);
    const list = JSON.stringify(shared.map(p => [p.id,p.name]));
    if(list !== lastList) {
      lastList = list;
      byId('peerGardens').replaceChildren(...shared.map(p => {
        const b = document.createElement('button');
        b.textContent = 'Visit ' + p.name;
        b.onclick = () => { guestId = guestId === p.id ? null : p.id; gardens([...peers.values()].map(e => e.target)); };
        return b;
      }));
    }
    const owner = shared.find(p => p.id === guestId);
    byId('peerView').hidden = !owner;
    if(!owner){guestId = lastField = null;return;}
    const signature = owner.id + ':' + owner.field.join(',');
    if(lastField === signature)return;
    lastField = signature;
    byId('peerTitle').textContent = owner.name + ' · Live garden';
    byId('peerPlots').replaceChildren(...owner.field.map(code => {
      const tile = document.createElement('span');
      const crop = code.slice(1);
      const occupied = Object.hasOwn(CROPS,crop);
      tile.className = code === 'untilled' ? 'grass' : '';
      tile.title = occupied ? CROPS[crop].name + (code[0] === '+' ? ' · ripe' : ' · growing') : code;
      const asset = occupied ? (code[0] === '+' ? crop : 'sprout') : code === 'sprinkler' ? code : null;
      if(asset){
        const img = new Image();
        img.src = ASSETS[asset]; img.alt = tile.title;
        tile.append(img);
      }
      return tile;
    }));
  }

  function display(s, data) {
    const {tree, crystal, contributed} = data;
    const ready = !!(tree && crystal);
    const roster = [s.name + ' (you)',...data.peers.map(p => p.name)];
    const summary = JSON.stringify([tree,crystal,roster,contributed]);
    if (s.summary !== summary) {
      s.summary = summary;
      byId('beaconWave').disabled = !data.peers.length;
      byId('coopButton').textContent = 'Co-op · ' + roster.length;
      byId('beaconTree').textContent = tree || 'Open';
      byId('beaconCrystal').textContent = crystal || 'Open';
      byId('beaconRoster').textContent = 'Room ' + s.room + ' · ' + roster.join(' / ');
      if (ready && contributed && !gifted && !preference('beaconGift',false)) {
        gifted = true;
        savePreference('beaconGift',true);
        state.gold += 60;
        updateHud();
        showToast('Twinflame beacon lit! +60G','lantern');
        playSfx('quest_claim');
      } else if (!ready && (tree || crystal)) {
        showToast((tree || crystal) + ' finished a beacon task!','lantern');
      }
      byId('beaconStatus').textContent = ready
        ? 'Beacon lit! ' + (contributed ? '60G first-beacon reward collected.' : 'Join a fresh room to contribute.')
        : contributed ? 'Your part is done. Another farmer can finish the beacon.'
        : 'Finish an open task while connected. Progress saves on the host.';
    }
    for (const [id,peer] of peers) if (!data.peers.some(p=>p.id===id)) removePeer(id,peer);
    for (const p of data.peers) {
      if (!peers.has(p.id)) addPeer(p);
      const peer = peers.get(p.id);
      if (p.heart > 0 && p.heart !== peer.target?.heart && p.seen-p.heart < 2800) {
        greet(peer.group);
        showToast(p.name+' says hello!', 'heart');
      }
      peer.target = p;
    }
    gardens(data.peers);
    if (ready && !lights) lightSky();
  }

  function addPeer(p) {
    const peer = makeFootBillboard('farmerIdle',1.36,1.36);
    peer.group.name = 'beaconFarmer';
    peer.mat.color.setHex(0x9cf6ff);
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 23px system-ui';
    const width = Math.min(238,ctx.measureText(p.name).width + 28);
    ctx.fillStyle = '#123f48';
    ctx.fillRect(120-width/2,2,width,42);
    ctx.fillStyle = '#a4fff5';
    ctx.textAlign = 'center';
    ctx.fillText(p.name,120,32,210);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({
      map:new THREE.CanvasTexture(canvas), transparent:true, depthWrite:false, depthTest:false
    }));
    label.scale.set(2.5,.5,1);
    label.position.y = 1.62;
    label.renderOrder = 20;
    peer.group.add(label);
    peer.label = label;
    placeFootGroup(peer.group,p.x,p.z);
    islandGroup.add(peer.group);
    peers.set(p.id,peer);
    showToast(p.name+' joined your farm','farmerHappy');
  }

  function removePeer(id,peer) {
    islandGroup.remove(peer.group);
    peer.mat.dispose();
    peer.label.material.map.dispose();
    peer.label.material.dispose();
    peers.delete(id);
  }

  function lightSky() {
    // One pixel-art texture and one material for the entire lantern flight.
    const map = makePixelTexture(c => {
      const r = (color,x,y,w,h) => { c.fillStyle=color; c.fillRect(x,y,w,h); };
      const glow = c.createRadialGradient(16,14,2,16,14,15);
      glow.addColorStop(0,'#ffdf6ec9');
      glow.addColorStop(1,'#ffa64100');
      r(glow,0,0,32,32);
      r('#702e45',11,5,10,18); r('#702e45',9,8,14,12);
      r('#ff7449',12,6,8,16); r('#ff7449',10,9,12,10);
      r('#ffcb56',12,9,8,10); r('#fffab9',14,9,4,10);
      r('#a8443b',10,8,12,1); r('#a8443b',10,19,12,1);
      r('#ffda61',13,21,6,1); r('#ffa341',15,23,2,4);
      r('#f68139',14,26,4,3);
    },32);
    lights = new THREE.Group();
    lights.name = 'twinflame';
    const mat = new THREE.SpriteMaterial({map, transparent:true, depthWrite:false});
    for(let i=0; i<10; i++) lights.add(new THREE.Sprite(mat));
    islandGroup.add(lights);
    spawnPooledBurst(farmerObj.x,farmerObj.group.position.y+1.1,farmerObj.z,0xffd465,16);
  }

  function clearWorld() {
    gardens([]);
    peers.forEach((peer,id)=>removePeer(id,peer));
    if (!lights) return;
    islandGroup.remove(lights);
    const mat = lights.children[0].material;
    mat.map.dispose();
    mat.dispose();
    lights = null;
  }

  function tick(t,dt) {
    if (!session) return;
    for (const {group,target,sprite,mat} of peers.values()) {
      const pos = group.position;
      const dx = target.x-pos.x, dz = target.z-pos.z;
      const moving = dx*dx + dz*dz > .002;
      const step = 1-Math.exp(-10*dt);
      placeFootGroup(group,pos.x+step*dx,pos.z+step*dz);
      const overlap = Math.hypot(farmerObj.x-pos.x,farmerObj.z-pos.z) < .55;
      sprite.position.x = overlap ? .65 : 0;
      sprite.position.y = .02 + (moving ? .12*Math.abs(Math.sin(11*t)) : .03*Math.sin(3*t));
      mat.rotation = target.acting ? Math.sin(t*16)*.22 : 0;
      mat.map = orientedArt(target.acting ? 'farmerHappy' : moving ? 'farmerWalk' : 'farmerIdle',target.facing<0);
    }
    if (lights) lights.children.forEach((sprite,i)=>{
      const phase = (t*(.047+.006*(i%3))+i*.1)%1;
      const side = i%2 ? -1 : 1;
      sprite.position.set(side*(.65+phase*(4+i*.4))+Math.sin(i*2+t*.81)*.6,1.45+phase*8,-.2-3*phase+Math.cos(i)*1.9);
      sprite.scale.setScalar(Math.min(1,phase*10,(1-phase)*10)*1.12);
      sprite.material.rotation = .08*Math.cos(t);
    });
  }

  return {init,open,tick};
})();
function initCoop() { beacon.init(); }
function openCoop() { beacon.open(); }
function tickCoop(t,dt) { beacon.tick(t,dt); }
