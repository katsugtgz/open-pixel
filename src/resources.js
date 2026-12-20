// Repeatable world materials use real elapsed time. Daily rewards and travel
// harvests remain on the calendar; partial hits do not reset or heal.
const resourceSpecs = {
  tree: { seconds: 75, tool: 'axe', icon: 'axe' },
  ore: { seconds: 90, tool: 'pickaxe', icon: 'pickaxe' },
  beehive: { seconds: 90, icon: 'honey' },
  mushroom: { seconds: 60, icon: 'mushroom' },
};
const depletedArt = {};
let resourceHover, resourceFocus, resourceFocusUntil = 0, resourceScanAt = 0;
const resourcePoint = new THREE.Vector3(), resourcePlayer = new THREE.Vector3();
let resourceBadgeSize={width:180,height:65};
const resourceBadgeResize=new ResizeObserver(entries=>{
  const box=entries[0]?.borderBoxSize?.[0];
  if(box?.inlineSize>0 && box.blockSize>0)resourceBadgeSize={width:box.inlineSize,height:box.blockSize};
});
resourceBadgeResize.observe(document.getElementById('resourceFocus'));
const resourceType = (target) => target.crownGroup ? 'tree' : target.maxHp === 2 ? 'ore' : target.type;
const isResource = (target) => !!target && Object.hasOwn(resourceSpecs, resourceType(target));
const resourceKey = (target) => [resourceType(target), ...(target.customId ? ['custom',target.customId] : [target.x,target.z])].join('/');
const resourceSpent = (target) => target.felled || target.mined || target.ready === false;
const resourceDuration = (target) => resourceSpecs[resourceType(target)].seconds * 1000;
const resourceSeconds = (target, now = Date.now()) => Math.max(0, Math.ceil((target.respawnAt - now) / 1000));

function* renewableResources() {
  yield* choppableTrees;
  yield* oreNodes;
  for (const node of worldNodes) if (isResource(node)) yield node;
}
function resourceDeadlines() {
  return Object.fromEntries(Array.from(renewableResources()).filter(target => resourceSpent(target) && target.respawnAt)
    .map(target => [resourceKey(target),target.respawnAt]));
}

// Flat pixel clusters distinguish bare stone and spent mushroom caps at a glance.
function spentResourceTexture(kind) {
  if (depletedArt[kind]) return depletedArt[kind];
  const art = document.createElement('canvas');
  art.width = art.height = 24;
  const ctx = art.getContext('2d');
  const marks = kind === 'ore'
    ? [[3,20,18,3,'#332d32'],[5,17,14,4,'#62584e'],[7,15,5,5,'#817767'],[12,16,5,4,'#a0927f'],
      [3,19,3,3,'#796b5a'],[18,18,3,3,'#786759'],[9,15,2,2,'#a39d8e'],[15,16,2,2,'#c5b7a0']]
    : [[3,20,17,3,'#3b3035'],[4,18,15,4,'#76524a'],[9,17,7,3,'#93614d'],
      [7,16,3,4,'#b9aa8d'],[13,16,2,3,'#d1bca1'],[11,20,3,2,'#523d3f']];
  for (const [x,y,w,h,paint] of marks) {
    ctx.fillStyle = paint;
    ctx.fillRect(x,y,w,h);
  }
  const texture = new THREE.CanvasTexture(art);
  texture.generateMipmaps = false;
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  return depletedArt[kind] = texture;
}

function setResourceHitbox(target, fraction) {
  if (!target.hitbox) return;
  const hit = target.hitbox;
  if (hit.userData.fullHeight === undefined) hit.userData.fullHeight = hit.position.y;
  hit.scale.y = fraction;
  hit.position.y = hit.userData.fullHeight * fraction;
}
function showResourceStage(target, {falling=false, animate=false} = {}) {
  const kind = resourceType(target), spent = resourceSpent(target);
  if (kind === 'tree') {
    const crown = target.crownGroup;
    target.stumpGroup.visible = spent;
    setResourceHitbox(target, spent ? .31 : 1);
    if (falling) return;
    gsap.killTweensOf(crown.rotation);
    gsap.killTweensOf(crown.scale);
    crown.visible = !spent;
    crown.rotation.z = 0;
    crown.userData.struck = false;
    crown.userData.lean = spent ? 0 : -(target.maxHp - target.hp) * .085;
    crown.scale.setScalar(1);
    if (animate) gsap.fromTo(crown.scale,{x:.35,y:.35,z:.35},{x:1,y:1,z:1,duration:.52,ease:'back.out(2)'});
  } else if (kind === 'ore' || kind === 'mushroom') {
    const sprite = target.sprite, mat = sprite.material;
    if (!target.resourceArt) target.resourceArt = { map:mat.map,x:sprite.scale.x,y:sprite.scale.y };
    const {map,x,y} = target.resourceArt;
    const chipped = kind === 'ore' && !spent && target.hp === 1;
    gsap.killTweensOf(sprite.scale);
    mat.map = spent ? spentResourceTexture(kind) : map;
    mat.rotation = chipped ? .14 : 0;
    sprite.scale.set(chipped ? 1.06 : x,chipped ? .98 : y,1);
    target.group.visible = true;
    setResourceHitbox(target, spent ? .46 : 1);
  } else if (target.badge) {
    target.badge.visible = !spent;
  }
}
function startResourceCooldown(target, opts) {
  const kind = resourceType(target);
  target.respawnAt = Date.now() + resourceDuration(target);
  if (kind === 'tree') target.felled = true;
  else if (kind === 'ore') target.mined = true;
  else target.ready = false;
  showResourceStage(target, opts);
  focusResource(target);
}
function restoreResourceDeadline(target, deadlines, now = Date.now()) {
  if (!resourceSpent(target)) {
    target.respawnAt = 0;
    showResourceStage(target);
    return;
  }
  const deadline = deadlines?.[resourceKey(target)];
  // v7 saves stored HP/ready alone: keep the depletion, start one full timer.
  target.respawnAt = Number.isSafeInteger(deadline) && deadline >= 0
    ? Math.min(deadline,now+resourceDuration(target)) : now+resourceDuration(target);
  if (target.respawnAt <= now) recoverResource(target,false);
  else showResourceStage(target);
}
function recoverResource(target, animate) {
  const kind = resourceType(target);
  target.respawnAt = 0;
  if (kind === 'tree') { target.felled = false; target.hp = target.maxHp; }
  else if (kind === 'ore') { target.mined = false; target.hp = target.maxHp; }
  else target.ready = true;
  showResourceStage(target,{animate});
}
function tickResourceTimers(t) {
  if (state.remotionOpen || t < resourceScanAt) return;
  resourceScanAt = t + .25;
  const now = Date.now();
  let changed = false;
  for (const target of renewableResources()) {
    if (!resourceSpent(target) || !target.respawnAt || target.respawnAt > now) continue;
    recoverResource(target,!cottageRoom.active && !journey.active);
    changed = true;
  }
  if (changed) updateHud();
}

function focusResource(target) {
  resourceFocus = target;
  resourceFocusUntil = performance.now() + 3400;
}
function setResourceHover(hit) {
  const target = hit?.tree || hit?.ore || hit?.node;
  resourceHover = isResource(target) ? target : null;
}
function resourceToolReady(target) {
  const {tool} = resourceSpecs[resourceType(target)];
  return !tool || state.selectedTool === 'auto' || state.selectedTool === tool;
}
function resourceCopy(target) {
  const kind = resourceType(target), spent = resourceSpent(target);
  const title = kind === 'tree' ? (target.pink ? 'Cherry ' : 'Oak ') + (spent ? 'stump' : 'tree')
    : kind === 'ore' ? (spent ? 'Spent crystal vein' : 'Sky Crystal vein') : target.label;
  if (spent) return [title, (kind === 'beehive' ? 'Honey in ' : 'Regrows in ') + resourceSeconds(target) + 's'];
  if (!resourceToolReady(target)) {
    const tool = kind === 'tree' ? 'Axe' : 'Pickaxe';
    return [title, 'Select ' + tool + ' · ' + target.hp + (target.hp === 1 ? ' hit left' : ' hits left')];
  }
  if (target.maxHp) return [title,target.hp + (target.hp === 1 ? ' hit left' : ' hits left') + ' · ' + (kind === 'tree' ? 'Chop' : 'Mine')];
  return [title,kind === 'beehive' ? 'Gather honey' : 'Pick mushroom'];
}
function drawResourceFeedback() {
  const gathering=handGather?.started!=null?handGather:null;
  const target = gathering?.node || resourceHover || (performance.now() < resourceFocusUntil ? resourceFocus : null);
  const progress=byId('resourceProgress');
  if(!gathering)progress.hidden=true;
  const panel = byId('resourceFocus');
  if (!target || !(target.root || target.group)?.parent ||
      state.pendingPlacement || state.engineOpen || state.remotionOpen || cottageRoom.active || journey.active ||
      hasDialog() || document.body.matches('.no-hints,.zen-hud')) {
    panel.hidden = true;
    return;
  }
  const kind = resourceType(target);
  const spent = resourceSpent(target);
  const height = (kind === 'tree' ? (spent ? .64 : 1.7) * target.scale : spent ? .52 : 1.15);
  resourcePoint.set(target.x, getTerrainHeight(target.x,target.z) + height + islandGroup.position.y, target.z).project(camera);
  if (resourcePoint.z < -1 || resourcePoint.z > 1 || Math.abs(resourcePoint.x) > 1 || Math.abs(resourcePoint.y) > 1) {
    panel.hidden = true;
    return;
  }
  const [name,normal] = resourceCopy(target);
  const detail=gathering?(gathering.kind==='honey'?'Gathering honey…':'Picking mushroom…'):normal;
  if(gathering){progress.hidden=false;progress.value=gathering.progress;}
  const label = byId('resourceName'), description = byId('resourceDetails'), pips = byId('resourcePips');
  if (label.textContent !== name) label.textContent = name;
  if (description.textContent !== detail) description.textContent = detail;
  const role = spent ? 'timer' : 'status';
  if (description.getAttribute('role') !== role) description.setAttribute('role',role);
  const fill = spent || !target.maxHp ? '' : '■'.repeat(target.hp) + '□'.repeat(target.maxHp - target.hp);
  if (pips.textContent !== fill) pips.textContent = fill;
  panel.classList.toggle('spent',!!spent);
  const edge=6, half=resourceBadgeSize.width/2, hh=resourceBadgeSize.height;
  const boundX=x=>Math.min(innerWidth-half-edge,Math.max(half+edge,x));
  let x=boundX((resourcePoint.x+1)*innerWidth*.5), y=Math.min(innerHeight-118,Math.max(86,(1-resourcePoint.y)*innerHeight*.5));
  // A screen-facing sprite's head is upright in *camera space*, even in top-down
  // view. Keep its full hat/face clear of the tooltip at every viewport size.
  farmerObj.sprite.getWorldPosition(resourcePlayer).applyMatrix4(camera.matrixWorldInverse);
  if(resourcePlayer.z<-.1){
    const pixels=innerHeight*camera.projectionMatrix.elements[5]/(-2*resourcePlayer.z);
    const fx=innerWidth*.5+resourcePlayer.x*pixels, fy=innerHeight*.5-resourcePlayer.y*pixels;
    const faceLeft=fx-.49*pixels-edge,faceRight=fx+.49*pixels+edge;
    const faceTop=fy-1.42*pixels-edge,faceBottom=fy-.55*pixels+edge;
    if(x+half>faceLeft && x-half<faceRight && y>faceTop && y-hh<faceBottom){
      if(faceTop>=hh+edge)y=faceTop-edge;
      else if(faceLeft>=2*half+edge)x=boundX(faceLeft-half-edge);
      else if(innerWidth-faceRight>=2*half+edge)x=boundX(faceRight+half+edge);
      else y=Math.min(innerHeight-edge,faceBottom+hh+edge);
    }
  }
  panel.style.left=x+'px';panel.style.top=y+'px';
  panel.hidden = false;
}
