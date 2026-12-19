// The rod, line and float share island coordinates so the line stays attached
// even when the player orbits the camera during a cast. Reuse one rig per game.
let fishingRig, activeCast;
const reelButton = document.getElementById('reelIn');
reelButton.addEventListener('click', () => reelIn());
const biteWindow = 1.45;

function buildFishingRig() {
  const group = new THREE.Group();
  islandGroup.add(group);
  function mesh(shape, color) {
    const m = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({color}));
    group.add(m);
    return m;
  }
  const handle = mesh(new THREE.CylinderGeometry(.034, .056, 1, 6), 0x65352a);
  const tip = mesh(new THREE.CylinderGeometry(.019, .036, 1, 6), 0xf6b548);
  const reel = mesh(new THREE.OctahedronGeometry(.13), 0x334354);
  const float = mesh(new THREE.SphereGeometry(.14, 8, 6), 0xff4130);
  const band = mesh(new THREE.CylinderGeometry(.135,.135,.08,8), 0xfffbe4);
  float.add(band);
  band.position.y = -.045;
  const ring = mesh(new THREE.RingGeometry(.88, 1, 20), 0xdaffff);
  ring.rotation.x = -Math.PI/2;
  ring.material.transparent = true;
  ring.material.depthWrite = false;
  const points = new THREE.BufferAttribute(new Float32Array(13 * 3), 3);
  const line = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', points),
    new THREE.LineBasicMaterial({color:0xfff8d5}));
  line.frustumCulled = false;
  const fish = new THREE.Sprite(new THREE.SpriteMaterial({map: SPRITE_TEX.trout, depthWrite:false}));
  fish.scale.setScalar(.86);
  group.add(line, fish);
  const up = new THREE.Vector3(0,1,0), axis = new THREE.Vector3();
  function segment(part, start, end) {
    axis.subVectors(end, start);
    part.position.lerpVectors(start, end, .5);
    part.scale.y = axis.length();
    part.quaternion.setFromUnitVectors(up, axis.normalize());
  }
  return {group, handle, tip, reel, float, ring, fish, points, segment,
    hand:new THREE.Vector3(), joint:new THREE.Vector3(), end:new THREE.Vector3()};
}

function approachPier(node) {
  if (activeCast) { reelIn(); return; }
  // Stand on the planks and cast into the river above the falls or the lagoon.
  const water = node.lagoon ? new THREE.Vector3(22.95,.68,20.16) : new THREE.Vector3(.33,.4,4.94);
  walkFarmerSmart(node.x, node.z + (node.lagoon ? .85 : -.55), 'farmerIdle', () => {
    if (!work(4, 'farm', 3)) return;
    if (!fishingRig) fishingRig = buildFishingRig();
    const f = farmerObj;
    const forward = new THREE.Vector3(water.x-f.x, 0, water.z-f.z).normalize();
    f.facing = forward.x * Math.cos(camState.azimuth) - forward.z * Math.sin(camState.azimuth) >= 0 ? 1 : -1;
    f.acting = true;
    const arm = toolArm(f);
    if (arm) {
      arm.visible = true;
      arm.scale.set(.14,.42,1);
      f.spriteMat.map = orientedArt('farmerTorso', f.facing < 0);
    }
    node.sprite.visible = false;
    activeCast = {node, water, forward, time:0, bite:1.55+Math.random()*.7, phase:'cast'};
    fishingRig.group.visible = true;
    reelButton.hidden = false;
    reelButton.disabled = true;
    reelButton.textContent = 'Casting…';
    tickFishing(0);
    marketHud();
  });
}

function tapFloat(event) {
  if (event.button !== 0 || !fishingRig.float.visible) return false;
  const point = fishingRig.float.getWorldPosition(new THREE.Vector3()).project(camera);
  if (point.z > 1) return false;
  const dx = event.clientX - (1+point.x)*innerWidth/2;
  const dy = event.clientY - (1-point.y)*innerHeight/2;
  if (Math.hypot(dx,dy) > 32) return false;
  reelIn();
  return true;
}

function reelIn(manual = true) {
  if (activeCast?.phase !== 'bite') return;
  const c = activeCast;
  c.phase = 'reel';
  c.bonus = manual;
  c.reelTime = c.time;
  reelButton.disabled = true;
  reelButton.textContent = c.bonus ? 'Perfect hook! +8 XP' : 'Reeling in…';
  playSfx('reel');
  spawnPooledBurst(c.water.x, c.water.y, c.water.z, 0xb6f5ff, 12);
}

function tickFishing(dt) {
  const c = activeCast, r = fishingRig, f = farmerObj;
  c.time += dt;
  const t = c.time;
  const {water, forward} = c;
  if (c.phase === 'cast' && t >= .2) {
    c.phase = 'flight';
    playSfx('cast');
  } else if (c.phase === 'flight' && t >= .8) {
    c.phase = 'wait';
    playSfx('bobber');
    spawnPooledBurst(water.x, water.y, water.z, 0xb6f5ff, 6);
    reelButton.textContent = 'Watch the float for a bite…';
  } else if (c.phase === 'wait' && t >= c.bite) {
    c.phase = 'bite';
    playSfx('bite');
    spawnFloatingWorldText('!', water.x, water.y+.55, water.z, '#ffdc6a');
    reelButton.disabled = false;
    reelButton.textContent = 'Bite! Tap or Space for +8 XP';
  }
  if (c.phase === 'bite') {
    const left = 1 - (t-c.bite)/biteWindow;
    reelButton.style.setProperty('--time-left', Math.max(0,left));
    if (left <= 0) reelIn(false);
  }

  const clamp = n => Math.min(1, Math.max(0, n));
  const wind = Math.sin(Math.PI * clamp(t/.44));
  const flight = clamp((t-.28)/.52);
  const reeling = c.phase === 'reel';
  const pull = reeling ? clamp((t-c.reelTime)/.78) : 0;
  const lift = Math.sin(Math.PI*pull);
  const tug = c.phase === 'bite' ? Math.sin(20*(t-c.bite)) : 0;
  const dir = f.facing;
  const turn = dir * (1.52 + 1.27*wind + .62*lift - .14*tug + .045*Math.sin(t*5));
  f.spriteMat.rotation = dir*(.16*wind + .18*lift - .05*tug);
  const {hand,joint,end} = r;
  hand.set(.19*dir-.58*f.spriteMat.rotation,.6,.055).applyQuaternion(camera.quaternion);
  if (f.arm) {
    f.arm.position.copy(hand);
    f.arm.material.rotation = turn;
  }
  hand.add(joint.set(.36*Math.sin(turn),-.36*Math.cos(turn),0).applyQuaternion(camera.quaternion));
  hand.add(f.group.position);
  const angle = .44 + 1.63*wind + lift - .1*tug;
  joint.copy(hand).addScaledVector(forward,.74*Math.cos(angle));
  joint.y += .74*Math.sin(angle);
  const bend = angle - .15 - .48*lift - .09*tug;
  end.copy(joint).addScaledVector(forward,.88*Math.cos(bend));
  end.y += .88*Math.sin(bend);
  r.segment(r.handle,hand,joint);
  r.segment(r.tip,joint,end);
  r.reel.position.lerpVectors(hand,joint,.24);
  r.reel.position.y -= .08;

  const bob = r.float.position;
  bob.lerpVectors(end,water,flight);
  bob.y += 4*flight*(1-flight) - .44*(1-flight);
  bob.y += .066+.032*Math.sin(t*8) - .12*Math.abs(tug);
  r.float.visible = !reeling;
  r.ring.visible = flight === 1 && !reeling;
  r.ring.position.copy(water);
  const wave = ((t-.8)*(c.phase === 'bite' ? 2.8 : 1.35)) % 1;
  r.ring.scale.setScalar(.17+.42*wave);
  r.ring.material.opacity = 1-wave;
  r.fish.visible = reeling;
  if (reeling) {
    bob.lerp(hand,pull);
    bob.y += 1.35*lift + .72*pull;
    r.fish.position.copy(bob);
    r.fish.material.rotation = .41*Math.sin(pull*16);
  }
  const sag = reeling ? .025 : .32;
  for (let i=0;i<r.points.count;i++) {
    const a = i/(r.points.count-1);
    r.points.setXYZ(i,end.x+(bob.x-end.x)*a,end.y+(bob.y-end.y)*a-sag*4*a*(1-a),end.z+(bob.z-end.z)*a);
  }
  r.points.needsUpdate = true;

  if (pull < 1) return;
  activeCast = null;
  r.group.visible = false;
  reelButton.hidden = true;
  c.node.sprite.visible = true;
  const destination = economy.change(state,'trout',1);
  state.harvested++;
  spawnFloatingWorldText('+1 Sky trout', bob.x,bob.y,bob.z,'#7dd3fc');
  bob.add(islandGroup.position).project(camera);
  spawnFlyingHudIcon(ASSETS.trout, (1+bob.x)*innerWidth/2, (1-bob.y)*innerHeight/2, 'harvestHudBox');
  showToast('Sky trout added to your '+destination,'trout');
  addCozyXp(c.bonus ? 24 : 16);
  finishFarmerAction();
}
