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
              <p>Use the same host and code on two devices or browser profiles. Garden visits require a separate invitation.</p>
              <button id="beaconConnect">Create or join room</button>
            </form>
            <div id="beaconLive" hidden>
              <p id="beaconRoster"></p>
              <label><input type="checkbox" id="shareField"> Allow garden invitations</label>
              <div id="peerInvites"></div>
              <div id="peerGardens"></div>
              <section id="peerView" hidden>
                <strong id="peerTitle"></strong>
                <div id="peerPlots"></div>
                <p id="peerHelp" role="status"></p>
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
    byId('shareField').onchange = () => {
      if (!session) return;
      if (!byId('shareField').checked) session.invites.clear();
      invitations(session, [...peers.values()].map(p=>p.target));
    };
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
    greet(farmerObj.sprite);
  }

  function greet(sprite) {
    const point = sprite.getWorldPosition(new THREE.Vector3());
    const axis = new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
    point.addScaledVector(axis,sprite.scale.y*.65);
    spawnPooledBurst(point.x,point.y,point.z,0xff719d,9);
    point.addScaledVector(axis,sprite.scale.y*.8);
    spawnFloatingWorldText('♥', point.x,point.y,point.z, '#ff86ac');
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
    session = {room, name, farmer, trees:state.treesChopped, rocks:state.oresMined,
      seq:0, invites:new Map(), beds:[], nextBed:0};
    byId('shareField').checked = false;
    byId('beaconJoin').hidden = true;
    byId('beaconLive').hidden = false;
    byId('beaconRoster').textContent = 'Room ' + room;
    byId('beaconStatus').textContent = 'Joining…';
    byId('beaconWave').disabled = true;
    poll(session);
  }

  function packet(s, leave = false) {
    const {x,z,facing,acting} = farmerObj;
    const sharing = !leave && s.invites.size > 0;
    return JSON.stringify({
      connection:s.connection, seq:++s.seq,
      invites:sharing ? [...s.invites.values()] : [],
      water:!leave ? s.water : null,
      dry:sharing ? plots.map(p=>bedId(s,p)) : null,
      room:s.room, name:s.name, farmer:s.farmer, x:+x.toFixed(2), z:+z.toFixed(2), facing, acting,
      field:sharing ? plots.map(p => p.hasSprinkler ? 'sprinkler' :
        p.cropType ? (p.status === 'ripe' ? '+' : p.watered ? '~' : '-') + p.cropType : p.status) : null,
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
    const waveSent = s.wave, watering = s.water;
    let data;
    try {
      const res = await fetch(api, {method:'POST', headers:{'Content-Type':'application/json'},
        body:packet(s), signal:s.controller.signal});
      data = await res.json();
      if (session !== s) return;
      if (data.replaced) {
        leave();
        byId('beaconStatus').textContent = 'This farmer joined in another tab.';
        return;
      }
      if (data.reset) {
        clearWorld();
        s.linked = false;
        s.summary = null;
        byId('beaconStatus').textContent = 'Rejoining… Invitations have ended.';
        s.timer = setTimeout(() => poll(s),300);
        return;
      }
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
    s.connection = data.connection;
    if (watering) {
      s.water = null;
      if (data.result === 'reserved' || data.result === 'changed') {
        showToast('That bed changed. Choose another dry crop.', 'watercan');
      }
    }
    for (const request of data.requests) applyWater(s, request, data.peers);
    if (waveSent) s.wave = false;
    display(s, data);
    // One request at a time, slow down when waiting alone or backgrounded.
    const delay = document.hidden ? 2500 : data.peers.length ? 220 : 900;
    s.timer = setTimeout(() => poll(s),delay);
  }

  // Local revisions distinguish yesterday's plant or a replacement of the
  // same species. Send only the revision number, never the owner's save.
  function bedId(s,p) {
    const key = p.status === 'planted' && !p.watered
      ? [state.day,p.cropType,p.stage,p.growAt].join('/') : '';
    const old = s.beds[p.index];
    if (old?.key !== key) s.beds[p.index] = {key, id:key ? ++s.nextBed : 0};
    return s.beds[p.index].id;
  }

  function applyWater(s, request, players) {
    const {guest, ticket, index, bed} = request;
    const grant = s.invites.get(guest);
    const player = players.find(p => p.id === guest);
    if (!grant || grant.ticket !== ticket || grant.ack || !player) return;
    const p = plots[index];
    if (!p || !bed || bedId(s,p) !== bed) {
      grant.ack = 'stale';
      return;
    }
    grant.ack = 'done';
    economy.water(p,Date.now());
    refreshPlotVisual(p,true);
    updateHud();
    spawnPooledBurst(p.x,.82,p.z,0x38bdf8,7);
    playSfx('water');
    showToast(player.name + ' watered your ' + CROPS[p.cropType].name + '!', 'watercan');
  }

  let guestId, lastList, lastField, lastInvites;
  function invitations(s, players) {
    for (const id of s.invites.keys()) {
      if (!players.some(p => p.id === id)) s.invites.delete(id);
    }
    const active = byId('shareField').checked;
    const signature = JSON.stringify([active, ...players.map(p => [p.id,p.name,s.invites.get(p.id)?.ticket])]);
    if (lastInvites === signature) return;
    lastInvites = signature;
    const list = byId('peerInvites');
    list.replaceChildren();
    if (!active) return;
    const tip = document.createElement('p');
    tip.textContent = players.length ? 'Only invited farmers see your 25 plots and may water one dry crop each. Revoke to end a visit.' : 'Invite someone once they join your room.';
    list.append(tip);
    for (const player of players) {
      const button = document.createElement('button');
      const invited = s.invites.has(player.id);
      button.textContent = (invited ? 'Revoke ' : 'Invite ') + player.name;
      button.setAttribute('aria-pressed', String(invited));
      button.onclick = () => {
        if (invited) s.invites.delete(player.id);
        else s.invites.set(player.id, {id:player.id, ticket:randomId().slice(0,16)});
        invitations(s,players);
      };
      list.append(button);
    }
  }

  function gardens(players) {
    const shared = players.filter(p => p.field);
    const list = JSON.stringify(shared.map(p => [p.id,p.name,p.ticket]));
    if(list !== lastList) {
      lastList = list;
      byId('peerGardens').replaceChildren(...shared.map(p => {
        const b = document.createElement('button');
        b.textContent = 'Visit ' + p.name;
        b.onclick = () => {
          guestId = guestId === p.id ? null : p.id;
          gardens([...peers.values()].map(e => e.target));
        };
        return b;
      }));
    }
    const owner = shared.find(p => p.id === guestId);
    byId('peerView').hidden = !owner;
    if(!owner){
      if (lastField) {
        byId('peerPlots').replaceChildren();
        byId('peerTitle').textContent = byId('peerHelp').textContent = '';
      }
      guestId = lastField = null;
      return;
    }
    const {id,ticket,dry,field} = owner;
    const status = session.water ? 'pending' : owner.status;
    const signature = JSON.stringify([id,ticket,status,field,dry]);
    if(lastField === signature)return;
    lastField = signature;
    byId('peerTitle').textContent = owner.name + ' · Live garden';
    const help = {
      pending:'Waiting for the farmer…',
      done:'Watered bed ' + (owner.index + 1) + ' · Thank you!',
      stale:'That crop changed. Ask for a new invitation.',
      open:dry.some(Boolean) ? 'Tap one blue bed to water a dry crop for free.' : 'No dry crops yet. Check back soon.'
    };
    byId('peerHelp').textContent = help[status];
    byId('peerPlots').replaceChildren(...field.map((code,index) => {
      const tile = document.createElement('button');
      const crop = code.slice(1);
      const occupied = Object.hasOwn(CROPS,crop);
      tile.className = code === 'untilled' ? 'grass' : code[0] === '~' ? 'wet' : '';
      tile.title = occupied ? CROPS[crop].name + (code[0] === '+' ? ' · ripe' : code[0] === '~' ? ' · watered' : ' · growing') : code;
      tile.disabled = status !== 'open' || !dry[index];
      tile.setAttribute('aria-label', (tile.disabled ? 'Bed ' : 'Water bed ') + (index+1) + ' · ' + tile.title);
      tile.onclick = () => {
        if (session.water || !session.linked) return;
        session.water = {id,ticket,index,bed:dry[index]};
        gardens(players);
      };
      const asset = occupied ? (code[0] === '+' ? crop : 'sprout') : code === 'sprinkler' ? code : null;
      if(asset){
        const img = new Image();
        img.src = ASSETS[asset]; img.alt = '';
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
      let collected = gifted || preference('beaconGift',false);
      if (ready && contributed && !collected && economy.creditWorld(state,{gold:60})) {
        gifted = collected = true;
        savePreference('beaconGift',true);
        updateHud();
        showToast('Twinflame beacon lit! +60G','lantern');
        playSfx('quest_claim');
      } else if (!ready && (tree || crystal)) {
        showToast((tree || crystal) + ' finished a beacon task!','lantern');
      }
      byId('beaconStatus').textContent = ready
        ? 'Beacon lit! ' + (!contributed ? 'Join a fresh room to contribute.'
          : collected ? '60G first-beacon reward collected.' : 'First-beacon reward not collected.')
        : contributed ? 'Your part is done. Another farmer can finish the beacon.'
        : 'Finish an open task while connected. Progress saves on the host.';
    }
    for (const [id,peer] of peers) if (!data.peers.some(p=>p.id===id)) removePeer(id,peer);
    for (const p of data.peers) {
      if (!peers.has(p.id)) addPeer(p);
      const peer = peers.get(p.id);
      if (p.ticket && peer.target?.ticket !== p.ticket)
        showToast(p.name + ' invited you to a garden · Village → Co-op', 'watercan');
      if (p.heart > 0 && p.heart !== peer.target?.heart && p.seen-p.heart < 2800) {
        greet(peer.sprite);
        showToast(p.name+' says hello!', 'heart');
      }
      peer.target = p;
    }
    invitations(s, data.peers);
    gardens(data.peers);
    if (ready && !lights) lightSky();
  }

  function addPeer(p) {
    const peer = makeFootBillboard('farmerIdle',1.36,1.36);
    peer.group.name = 'beaconFarmer';
    peer.mat.color.setHex(0x9cf6ff);
    peer.bounds = {};
    peer.offset = new THREE.Vector3();
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.font = 'bold 23px system-ui';
    const width = Math.ceil(Math.min(238,ctx.measureText(p.name).width + 28));
    peer.nameWidth = width / canvas.height;
    ctx.fillStyle = '#123f48';
    ctx.fillRect(120-width/2+5,2,width-10,42);
    ctx.fillRect(120-width/2,7,width,32);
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
    if (session) {
      session.invites.clear();
      session.water = null;
      session.connection = null;
    }
    byId('shareField').checked = false;
    byId('peerInvites').replaceChildren();
    lastInvites = null;
    gardens([]);
    peers.forEach((peer,id)=>removePeer(id,peer));
    if (!lights) return;
    islandGroup.remove(lights);
    const mat = lights.children[0].material;
    mat.map.dispose();
    mat.dispose();
    lights = null;
  }

  // Keep network positions on the roots. Only the artwork steps aside when
  // nearby farmers overlap in this camera. Use the same offset for the feet,
  // name and shadow, with the name lifted along the camera's vertical axis.
  const spots = [{x:0,z:0,r:0}];
  for (let r = .8; r <= 3.6; r += .4) {
    for (let i = 0; i < 24; i++) {
      const a = i * Math.PI / 12;
      spots.push({x:r*Math.cos(a),z:r*Math.sin(a),r});
    }
  }
  const view = new THREE.Vector3(), up = new THREE.Vector3();
  const boxes = [{}], trial = {};
  let landmarks;
  function projectLandmarks() {
    landmarks ??= islandGroup.children.flatMap(group => {
      const sprite = group.children[1];
      const map = sprite?.material?.map;
      if (map !== SPRITE_TEX.lantern && map !== SPRITE_TEX.trellis) return [];
      return [{group,sprite,box:{},width:map === SPRITE_TEX.lantern ? .15 : .4}];
    });
    for (const {group,sprite,box,width} of landmarks) {
      const {x,y,z} = group.position;
      projectBox(box,x,y,z);
      box.top = box.y + sprite.scale.y*box.unit;
      box.half = width*sprite.scale.x*box.unit;
    }
  }
  function projectBox(box,x,y,z,peer) {
    view.set(x,y+islandGroup.position.y,z).applyMatrix4(camera.matrixWorldInverse);
    const unit = innerHeight * .5 * camera.projectionMatrix.elements[5] / Math.max(.1,-view.z);
    const height = peer ? Math.min(1.36*unit,112,innerWidth*.2) : 1.36*unit;
    const name = peer && height > 20 ? Math.max(23,Math.min(30,height*.29)) : 0;
    box.unit = unit;
    box.height = height;
    box.name = name;
    box.x = view.x * unit;
    box.y = view.y * unit;
    box.half = Math.max(height*.34,peer ? peer.nameWidth*name*.5 : 0)+4;
    box.top = box.y + height + name + 5;
  }

  function arrange(peer,count,step) {
    const {group,bounds,sprite,offset,shadow,label} = peer;
    const pos = group.position;
    let best = Infinity;
    for (const spot of spots) {
      if (spot.r > best) break;
      const x = pos.x+spot.x, z = pos.z+spot.z;
      if (spot.r && (!isWalkable(x,z) || !isWalkable(x-spot.x*.5,z-spot.z*.5))) continue;
      const y = getTerrainHeight(x,z);
      projectBox(trial,x,y,z,peer);
      let score = spot.r;
      for (let i=0;i<count;i++) {
        const b = boxes[i];
        const w = b.half+trial.half-Math.abs(b.x-trial.x);
        const h = Math.min(b.top,trial.top)-Math.max(b.y,trial.y);
        if (w>0 && h>0) score += 10+Math.min(w,h);
      }
      // Keep the true position whenever clear. Prefer the previous slot to
      // prevent shuffling under camera bob or slight network corrections.
      if (!score) {
        offset.set(0,0,0);
        Object.assign(bounds,trial);
        break;
      }
      for (const {box} of landmarks) {
        if (box.unit > trial.unit && Math.abs(box.x-trial.x) < box.half+trial.half &&
            box.top > trial.y && box.y < trial.top) score += 18;
      }
      score += Math.max(0,Math.abs(trial.x)+trial.half-innerWidth*.5,trial.top-innerHeight*.5, -trial.y-innerHeight*.5);
      if (innerWidth > 600 && (!isWalkable(x+.3,z) || !isWalkable(x-.3,z) ||
          !isWalkable(x,z+.3) || !isWalkable(x,z-.3))) score += 2;
      score += .35*Math.hypot(spot.x-shadow.position.x,spot.z-shadow.position.z);
      if (score < best) {
        best = score;
        offset.set(spot.x,y-pos.y,spot.z);
        Object.assign(bounds,trial);
      }
    }
    boxes[count] = bounds;
    shadow.position.lerp(offset,step);
    shadow.position.y = getTerrainHeight(pos.x+shadow.position.x,pos.z+shadow.position.z)-pos.y+.02;
    sprite.position.copy(shadow.position);
    const height = bounds.height/bounds.unit;
    sprite.scale.set(height,height,1);
    shadow.scale.setScalar(height*.3);
    label.visible = bounds.name>0;
    const tag = bounds.name/bounds.unit;
    label.position.copy(sprite.position).addScaledVector(up,height+tag*.6);
    label.scale.set(tag*5,tag,1);
  }

  function tick(t,dt) {
    if (!session) return;
    const step = 1-Math.exp(-10*dt);
    let count = 1;
    if (peers.size) {
      camera.updateMatrixWorld();
      up.set(0,1,0).applyQuaternion(camera.quaternion);
      const p = farmerObj.group.position;
      projectBox(boxes[0],p.x,p.y,p.z);
      projectLandmarks();
    }
    for (const peer of peers.values()) {
      const {group,target,sprite,mat} = peer;
      const pos = group.position;
      const dx = target.x-pos.x, dz = target.z-pos.z;
      placeFootGroup(group,pos.x+step*dx,pos.z+step*dz);
      arrange(peer,count++,step);
      const moving = dx*dx + dz*dz > .002 || sprite.position.distanceToSquared(peer.offset) > .01;
      sprite.position.y += moving ? .12*Math.abs(Math.sin(11*t)) : .03*Math.sin(3*t);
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
