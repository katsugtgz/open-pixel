// Full-size cutaways. The walkable aisle is open from the threshold to
// the work surfaces. Tools, lighting and work in progress belong to the room.
function buildInterior(kit,kind,gift) {
  const {box,cyl,sprite,group,root,animate,target}=kit;
  const forge=kind==='forge', cottage=kind==='cottage', studio=kind==='studio';
  const oak=0x80432d,edge=0x4b2831,brass=0xe8983f,cream=0xffdf94,iron=0x303349;
  const wall=forge?0x794344:studio?0x358076:0xbc7144;
  const cloth=forge?0x882e44:studio?0x18877a:0x315980;
  const trim=forge?0xf5a449:studio?0xffcb78:0xf78857;
  const gold=0xffcf68;
  const lamp=(x,y,z,color,power,reach)=>{
    const light=new THREE.PointLight(color,power,reach,2);
    light.position.set(x,y,z);root.add(light);return light;
  };
  const moving=o=>{o.userData.dynamic=true;return o;};
  const lit=(x,y,z,w,h,d,c)=>{
    const o=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:c}));
    o.position.set(x,y,z);root.add(o);return o;
  };
  function pendant(x,z,y){
    const hook=group(x,y,z);
    cyl(0,.28,0,.026,.026,.56,edge,6,hook);
    cyl(0,0,0,.115,.36,.18,iron,8,hook);
    cyl(0,-.13,0,.32,.3,.07,brass,8,hook);
    cyl(0,-.35,0,.24,.19,.42,0xffcc5a,8,hook);
    cyl(0,-.61,0,.26,.12,.12,edge,8,hook);
    for(const s of [-1,1]) box(.21*s,-.32,0,.04,.5,.045,edge,hook);
    lit(x,y-.34,z+.208,.19,.29,.045,0xfff4b1);
    lamp(x,y-.52,z+.25,0xffbd5a,.95,2.7);
  }
  function shelf(x,y,z,w){
    box(x,y,z,w,.14,.65,edge);
    box(x,y+.058,z,w+.05,.095,.69,brass);
    for(const side of [-1,1])box(x+side*w*.36,y-.17,z,.12,.4,.15,oak).rotation.x=-.81;
  }
  function table(x,z,w) {
    for(const i of [-1,1])for(const j of [-1,1])box(x+i*(w/2-.13),.39,z+.37*j,.17,.78,.18,edge);
    box(x,.56,z,w-.15,.41,.94,oak);
    const n=Math.round(w/.84);
    for(let i=0;i<n;i++){
      const dx=x-w/2+w/n*(i+.5);
      box(dx,.57,z+.47,w/n-.13,.28,.08,0xb46839);
      box(dx,.57,z+.535,.14,.08,.07,gold);
    }
    box(x,.815,z,w+.15,.15,1.12,edge);
    box(x,.91,z,w+.21,.095,1.16,0xe39b5b);
    box(x,.97,z+.17,w+.11,.025,.018,oak);
  }
  // Plank grain and tile borders are baked once with the timber frame.
  box(0,-.39,0,12.9,.65,7.55,edge);
  box(0,-.41,0,12.96,.08,7.6,brass);
  for(let r=0;r<16;r++){
    const z=(r-7.5)*.46;
    for(let i=-1;i<6;i++){
      const x0=Math.max(-6.34,-6.34+(i+.5*(r%2))*2.54);
      const x1=Math.min(6.34,-6.34+(i+1+.5*(r%2))*2.54);
      if(x1<=x0)continue;
      const color=(forge?[0x99533f,0xa45d41,0xb36949]:[0xc48151,0xd99459,0xe7a665])[(i+1+r*7)%3];
      box((x0+x1)*.5,-.046,z,x1-x0-.018,.092,.447,color);
      box(x0+.14,.003,z-.06,.045,.009,.045,oak);
      box(x1-.63,.002,z+.108,.75,.006,.02,forge?0x824237:0xb97744);
    }
  }
  const rug=(x,z,w,d)=>{
    for(const [i,c] of [edge,trim,cloth,cream,cloth].entries())
      box(x,.009+i*.005,z,w-i*.145,.006,d-i*.145,c);
    for(let j=-2;j<=2;j++){
      const dx=x+j*w*.15;
      box(dx,.036,z,.395,.008,.395,trim).rotation.y=.785;
      box(dx,.042,z,.238,.008,.238,cloth).rotation.y=.785;
      box(dx,.047,z,.12,.008,.12,gold);
    }
    for(const side of [-1,1])for(let i=-6;i<=6;i++)
      box(x+side*(w/2+.059),.018,z+i*d/14,.18,.025,.063,cream);
  };
  rug(0,1,5.15,2.26);
  // Cutaway walls, lintels and actual recessed windows.
  box(0,1.86,-3.83,12.95,3.76,.2,edge);
  for(let i=0;i<30;i++){
    const x=(i-14.5)*.42;
    box(x,1.84,-3.67,.406,3.63,.16,wall);
    box(x-.16,1.8,-3.58,.021,3.6,.025,forge?0x91524a:studio?0x449789:0xd5894e);
  }
  for(const y of [.15,1.18,3.68])box(0,y,-3.49,12.9,.2,.32,edge);
  for(const x of [-6.29,-2.02,2.02,6.29]){
    box(x,1.93,-3.41,.31,3.95,.44,edge);
    box(x-.054,1.94,-3.18,.09,3.89,.026,oak);
    for(const y of [.38,3.34])box(x,y,-3.4,.36,.12,.5,brass);
  }
  for(const s of [-1,1]){
    for(let i=0;i<8;i++){
      const h=[3.5,3.14,2.78,1.44,1.05,.85,.69,.5][i],z=-3.09+i*.89;
      box(6.32*s,h/2,z,.2,h,.89,wall);
      box(6.32*s,h,z,.31,.12,.92,oak);
    }
    for(const z of [-1,1.79,3.54]){
      const h=z<0?2.04:1.07;
      box(6.25*s,h/2,z,.38,h,.38,edge);
      box(6.25*s,h,z,.47,.14,.46,brass);
    }
    box(s*3.65,.2,3.52,5.23,.44,.24,edge);
    box(s*3.65,.45,3.52,5.33,.09,.29,oak);
    pendant(2.04*s,-2.98,3.54);
    sprite('ivyBasket',5.72*s,1.8,-2.74,studio?1.67:1.26);
  }
  box(0,.009,3.13,1.84,.02,1.1,cloth);
  for(let i=0;i<3;i++)box(0,-.09-i*.15,3.73+i*.23,2.05,.18,.32,oak);
  for(const s of [-1,1])box(s*.16,.052,3.15,.46,.042,.125,gold).rotation.y=s*.62;
  target('exit',0,.14,3.13,2,.38,1.23);
  function windowPane(x,w) {
    box(x,2.16,-3.38,w+.27,2.4,.19,edge);
    const sky=forge?[0xff987b,0xffd576,0xc26871,0x7f4969]:[0x75ceed,0xfff7c2,0x69b3ac,0x338876];
    lit(x,2.15,-3.254,w,2.11,.09,sky[0]);
    lit(x+w*.23,2.62,-3.192,.46,.46,.07,sky[1]);
    for(let i=0;i<19;i++){
      const h=.5+.33*Math.sin(i*.45)+Math.abs(i-10)*.049;
      box(x+(i-9)*w/19,1.12+h*.5,-3.16,w/19+.007,h,.06,sky[2]);
      const front=.38+.11*Math.cos(i*1.31);
      box(x+(i-9)*w/19,1.12+front*.5,-3.10,w/19+.007,front,.075,sky[3]);
    }
    for(const i of [-1,0,1])box(x+i*w*.34,2.18,-3.04,.073,2.18,.09,oak);
    box(x,2.17,-3.04,w,.075,.09,oak);
    shelf(x,1.14,-3.09,w+.24);
  }
  windowPane(0,3.12);
  if(studio)windowPane(-4.17,2.9);
  if (!cottage) {
    // A copper inlay or a pair of bird carvings changes after the commission.
    for(const side of [-1,1]){
      if(gift)sprite(({ore:'starLantern',honey:'beeswax',wood:'roost',popberry:'monarch'})[gift],side*1.1,1.25,-2.68,.8);
      else sprite(forge?'copperKettle':'daisyJug',side*1.19,1.25,-2.7,.59);
    }
  } else {
    table(0,-2.33,3.35);
    for(const [id,x] of [['loaves',-1],['daisyJug',0],['pumpkin',1.04]]) sprite(id,x,.975,-2.32,.84);
  }
  function hearth(x){
    const stone=[0x50374a,0x654553,0x815652,0x996357];
    box(x,1.09,-2.85,2.57,2.15,1.09,iron);
    for(let j=0;j<9;j++){
      const count=j>6?2:4;
      for(let k=0;k<count;k++){
        if(j>0 && j<5 && (k===1||k===2))continue;
        box(x+(k-(count-1)*.5)*.65,.19+j*.373,-2.72,.63,.357,1.35,stone[(k+j*3)%4]);
      }
    }
    box(x,2.21,-2.64,2.98,.15,1.69,edge);
    box(x,2.32,-2.64,2.99,.08,1.69,brass);
    box(x,.31,-2.16,2.1,.15,1.23,iron);
    box(x,.41,-2.01,1.45,.13,.79,0x9f4034);
    const embers=sprite('coals',x,.42,-1.79,1.45);
    animate((t,dt,pulse)=>{
      embers.scale.y=1.36+.078*Math.sin(t*9)+.042*Math.sin(t*15)+.16*pulse;
    });
    for(let j=-3;j<=3;j++)box(x+j*.195,.57,-1.62,.055,.41,.065,iron);
    for(const side of [-1,1]){
      for(let j=0;j<5;j++)box(x+side*1.09,.2+j*.39,-2.01,.27,.24,.1,stone[(j+2)%4]);
      box(x+side*1.17,2.56,-2.07,.11,.48,.13,iron);
      box(x+side*1.17,2.69,-2,.09,.09,.05,gold);
    }
    cyl(x,2.89,-2.73,.68,1.06,.88,0x944e32,8);
    cyl(x,3.39,-2.73,.68,.68,.15,brass,8);
    cyl(x,3.64,-2.73,.56,.56,.44,iron,8);
    box(x,.56,-1.59,1.35,.073,.068,iron);
    const heat=lamp(x,1.06,-1.32,0xff7126,2.3,4.5);
    animate((t,dt,pulse)=>heat.intensity=2.15+.19*Math.sin(t*10)+pulse);
    sprite(forge?'smithTools':'copperKettle',x+1.01,2.37,-1.81,.65);
    if(cottage){
      cyl(x,1.33,-2.04,.58,.39,.49,iron);
      cyl(x,1.6,-2.04,.61,.59,.1,0x6b6161);
      cyl(x,1.66,-2.04,.49,.49,.04,0xda6230);
    }
  }
  if(!studio)hearth(-4.04);
  function rack(){
    const stock=cottage?[['wine','wine','reserve'],['honey','jam','jam','honey'],['loaves','daisyJug']]:
      forge?[['copperKettle','smithTools'],['beeswax','starLantern','beeswax'],['starLantern','starLantern']]:
      [['carpentry','roost'],['roost','swallow','roost'],['daisyJug','roost']];
    stock.forEach((row,i)=>{
      const y=.83+i*.97;
      shelf(4.09,y,-3.09,3.31);
      row.forEach((id,j)=>sprite(id,4.09+(j-(row.length-1)/2)*3/row.length,y+.11,-2.9,row.length>3?.59:.79));
    });
  }
  rack();
  if(forge){
    // Anvil with heel, horn and a hot workpiece. Tap to see Sol strike it.
    const x=-1.33,z=-1.49;
    box(x,.19,z,1.05,.38,.72,oak);
    box(x,.39,z,1.14,.12,.8,iron);
    box(x,.61,z,.57,.43,.56,iron);
    box(x,.87,z,1.22,.23,.68,0x535771);
    box(x,.99,z,1.25,.063,.71,0xaca0a3);
    cyl(x-.85,.89,z,.025,.22,.51,0x777889,7).rotation.z=Math.PI/2;
    lit(x+.17,1.08,z,.71,.11,.22,0xff9841);
    let struck=false;
    animate((t,dt,pulse,action)=>{
      if(action!=='anvil' || pulse>.88){struck=false;return;}
      if(!struck && pulse>0){playSfx('anvil');struck=true;}
    });
    for(let i=0;i<12;i++){
      const spark=lit(x,1.12,z,.044,.065,.046,i%2?0xffbd45:0xfff7b6);
      animate((t,dt,pulse,action)=>{
        const p=action==='anvil'?(.88-pulse)*1.75:0;
        spark.visible=p>0&&p<1;
        if(spark.visible)spark.position.set(x+.32+p*Math.cos(i*5)*1.4,1.12+p*(3.2+i%4*.37)-3.4*p*p,z+p*Math.sin(i*5));
      });
    }
    table(3.88,-1.92,3.8);
    sprite('smithTools',2.64,.975,-1.99,.9);
    sprite(gift==='honey'?'beeswax':'starLantern',3.9,.98,-1.89,1.14);
    sprite('beeswax',5.12,.98,-1.95,.7);
    target('anvil',-1.43,.69,-1.43,1.53,1.42,.98);
  } else if(cottage){
    for(let i=0;i<3;i++){
      const x=2.84+1.16*i,z=-1.94+(i%2)*.32;
      cyl(x,.63,z,.47,.5,1.22,oak,12);
      cyl(x,.61,z,.52,.52,.69,0xad5e33,12);
      for(const y of [.24,.95,1.22])cyl(x,y,z,.52,.52,.094,iron,12);
      cyl(x,1.28,z,.44,.44,.05,0xdf9753,12);
      cyl(x,.56,z+.55,.083,.083,.16,brass,8).rotation.x=Math.PI/2;
    }
    sprite('wine',5.15,1.3,-1.81,.65);
    for(const key of ['kitchen','cellar']){
      const x=key==='cellar'?4:-4;
      const ready=sprite('wine',x,1.95,-1.56,.82);
      const steam=Array.from({length:4},()=>moving(box(x,2,-1.7,.11,.14,.12,cream)));
      animate(t=>{
        const job=state.village.jobs.find(j=>key==='cellar'?['reserve','wine'].includes(j.key):economy.recipes[j.key].skill==='cook' && !['reserve','wine'].includes(j.key));
        ready.visible=!!job && job.end<=Date.now();
        if(ready.visible){ready.material.map=SPRITE_TEX[economy.items[job.key].icon];ready.position.y=2+.1*Math.sin(3*t);}
        steam.forEach((o,i)=>{
          o.visible=!!job && !ready.visible;
          const a=(t+i*.39)%1.56;
          o.position.set(x+.19*Math.sin(a*4+i),1.67+a*.79,-1.69);
        });
      });
    }
  }else{
    table(-4,-2.03,3.36);table(4,-1.95,3.22);
    sprite('carpentry',-5,.97,-2.12,.97);
    for(const x of [-3.74,3.23,4.8]){
      sprite('roost',x,.97,-2.05,1.12);
      const bird=sprite('swallow',x,1.96,-2,.55);
      animate((t,dt,pulse)=>{
        const f=Math.max(0,Math.sin(pulse/1.25*Math.PI));
        bird.position.set(x+.23*Math.sin(t*2)-Math.sign(x)*f*1.5,1.94+f+.12*Math.abs(Math.sin(3*t)), -2+f*.76);
      });
    }
    for(let j=0;j<3;j++)box(-2.72,.98+.089*j,-1.96,.62,.08,.35,oak).rotation.y=.15*j;
  }
  const left=cottage?'kitchen':'left',right=cottage?'cellar':'right';
  target(left,-4,1.21,-2.35,3.25,2.7,1.84);
  target(right,4,1.21,-2.28,3.58,2.7,1.95);
}
