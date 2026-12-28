// Observe the actual quarry camera, then measure the NPC silhouette against the
// same pose with only the actor being drawn. Toggle reward scenery independently
// to tell a flower basket from the forge, a particle, or an animation frame.
const assert=require('node:assert/strict');
const {session}=require('./play');
session(async({page,act,shot})=>{
  await act(['camera','quarry']);
  const rows=await page.evaluate(()=>{
    const n=villageActors.find(a=>a.node.villagerId==='flint').node;
    const before=renderer.getRenderTarget(),oldColor=n.mat.color.clone(),oldCam={...camState},layers=camera.layers.mask,layer=n.sprite.layers.mask;
    const upgrades=marketUpgrades.map(u=>u.group.visible);
    const w=720,h=480,target=new THREE.WebGLRenderTarget(w,h);
    function render(){const p=new Uint8Array(4*w*h);renderer.render(scene,camera);renderer.readRenderTargetPixels(target,0,0,w,h,p);return p}
    function mask(solo){
      if(solo){camera.layers.set(30);n.sprite.layers.enable(30)}
      n.mat.color.setHex(0x000000);const a=render();n.mat.color.setHex(0xffffff);const b=render();
      camera.layers.mask=layers;n.sprite.layers.mask=layer;
      const m=[];for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>14)m.push(i/4);
      return m;
    }
    const rows=[];let rear;
    try{
      renderer.setRenderTarget(target);
      for(const [pose,yaw,pol,dist] of [['quarry',oldCam.azimuth,oldCam.polar,oldCam.distance],['closer',.29,.89,7],['slight-left',-.18,.96,8],['slight-right',.44,1,8],['overhead',.18,.57,7]]){
        Object.assign(camState,oldCam);
        if(pose!=='quarry')Object.assign(camState,{targetX:n.x,targetY:n.group.position.y+.8,targetZ:n.z,azimuth:yaw,polar:pol,distance:dist});
        updateCameraFromState();camera.updateMatrixWorld(true);
        const ref=mask(true),ys=ref.map(i=>Math.floor(i/w));const y0=Math.min(...ys),y1=Math.max(...ys);
        const face=ref.filter(i=>Math.floor(i/w)>y0+(y1-y0)*.43 && Math.floor(i/w)<y0+(y1-y0)*.82);
        for(const rep of [0,1,3]){
          marketUpgrades.forEach(u=>u.group.visible=rep>=u.rep);
          const visible=new Set(mask(false));rows.push({pose,rep,full:ref.length,visible:ref.filter(i=>visible.has(i)).length/ref.length,
            face:face.filter(i=>visible.has(i)).length/face.length});
        }
      }
      // Negative control: a genuinely nearer object must still cover the smith.
      // This catches disabling depthTest, forcing the actor on top, or turning off depth writes.
      const screen=new THREE.Mesh(new THREE.PlaneGeometry(5,5),new THREE.MeshBasicMaterial({color:0x24334a,side:THREE.DoubleSide}));
      try{
        const aim=n.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0,.8,0));
        screen.position.copy(camera.position).lerp(aim,.65);screen.quaternion.copy(camera.quaternion);scene.add(screen);
        const ref=mask(true);rear=mask(false).length/ref.length;
      }finally{scene.remove(screen);screen.geometry.dispose();screen.material.dispose();}
    }finally{
      n.mat.color.copy(oldColor);marketUpgrades.forEach((u,i)=>u.group.visible=upgrades[i]);camera.layers.mask=layers;n.sprite.layers.mask=layer;Object.assign(camState,oldCam);updateCameraFromState();renderer.setRenderTarget(before);target.dispose();
    }
    return {rows,rear};
  });
  console.table(rows.rows);assert(rows.rear<.05,'Near obstacle must still cover the smith');await shot('quarry');
  for(const row of rows.rows){
    assert(row.full>=28,'Smith sprite visible in test frame '+row.pose);
    assert(row.face>.94,'Smith face/torso hidden at '+row.pose+' after '+row.rep+' letters: '+row.face);
  }
}).catch(e=>{console.error(e);process.exitCode=1});
