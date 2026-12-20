// The ferry districts share a tide line and timber details. The boardwalk,
// terrace and porch elevations line up with the visit controller at y = 0.
function buildWharf(kit, copper, lookout, gift, picked) {
  const {box,cyl,group,sprite,animate} = kit;
  const pi=Math.PI, oak=0x945437, beam=0x603843, pine=0xd88d49, cream=0xffedac;
  const rock=copper ? [0x54334b,0x834550,0xb96449] : [0x35425c,0x565978,0x977455];
  const turf=copper ? 0xdda74f : 0x86bc50;
  const moss=copper ? 0xbd6636 : 0x4c8c41;
  const path=copper ? [0xbc6440,0xd37b49,0xf5b45d] : [0xd79a56,0xeab766,0xffd584];
  const roof=copper ? [0x264058,0x32637a,0x4d8996] : [0x7d3241,0xb63d4a,0xe25a4d];
  const leaves=copper ? [0x8a3846,0xbf4b33,0xea7828,0xffba37] : [0x185346,0x308653,0x6caf3a,0x99d754];
  let seed=(copper?127:643)+(lookout?33:0);
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const turn=(mesh,angle)=>{mesh.rotation.y=angle;return mesh;};
  const tilt=(mesh,angle)=>{mesh.rotation.z=angle;return mesh;};
  function motion(object,fn){
    object.userData.dynamic=true;
    animate(t=>fn(object,t));
  }
  function shade(x,z,w,d,base=0,color=moss){
    const shadow=cyl(x,base+.005,z,1,1,.011,color,10);
    shadow.scale.set(w/2,1,d/2);
  }
  function flowers(x,z,r,count){
    for(let i=0;i<count;i++){
      const u=x+(rand()-.5)*r,v=z+(rand()-.5)*r*.62,h=.08+rand()*.17;
      const stalk=box(u,h/2,v,.062,h,.052,i%3?0x618733:0x457448);
      stalk.rotation.z=(rand()-.5)*.7;
      if(i%3===0)box(u,h,v,.12,.105,.12,[0xffdf45,0xfff5d0,0xee6076,0x995b9d][i%4]);
    }
  }
  function tree(x,z,size,conifer=false,base=0){
    const trunk=group(x,base,z);
    trunk.scale.setScalar(size);
    shade(x,z,size*1.7,size*1.3,base);
    cyl(0,.67,0,.13,.23,1.34,oak,7,trunk);
    cyl(0,.14,0,.24,.33,.28,beam,7,trunk);
    if(conifer){
      for(let i=0;i<3;i++){
        const crown=cyl(0,1.18+i*.56,0,.02,1.03-i*.17,1.47,[0x184c49,0x2b7060,0x4f9a63][i],7,trunk);
        turn(crown,i*.32);
      }
    }else{
      for(let j=0;j<6;j++){
        const a=j*2.4,r=j>3?.38:.54;
        const u=r*Math.cos(a),v=r*Math.sin(a);
        const y=1.41+.25*(j%3)+.34*Math.floor(j/3);
        turn(box(u,y,v,1.02,.75,.85,leaves[j%3],trunk),a*.3);
        turn(box(u,y+.38,v,.78,.26,.69,leaves[1+j%3],trunk),a*.3);
      }
      box(0,2.37,0,1.02,.51,1.04,leaves[2],trunk);
      box(.04,2.7,0,.74,.2,.68,leaves[3],trunk);
    }
  }
  function island(x,z,w,d){
    // Notched turf over stepped rock, with narrow dangling basalt clusters.
    const tier=(y,h,inset,color)=>{
      const width=w-2*inset,depth=d-2*inset;
      box(x,y,z,width,h,depth-1.07,color);
      for(const sign of [-1,1]){
        box(x,y,z+sign*(depth/2-.27),width-1.14,h,.54,color);
      }
    };
    tier(-.095,.19,0,turf);
    tier(-.31,.24,.06,moss);
    tier(-.8,.74,.16,rock[2]);
    tier(-1.55,.8,.52,rock[1]);
    tier(-2.35,.92,1.12,rock[0]);
    for(let i=0;i<w*2;i++){
      const u=x+(rand()-.5)*(w-1.7), h=.3+rand()*.96;
      const v=z+d/2;
      box(u,-.47-h/2,v-.32+rand()*.082,.41,h,.5,rock[i%3]);
      if(i%3===0)box(u,-.31,v-.043,.18,.39,.105,moss);
      box(u*.95,-2.6,v-1.85+rand()*.4,.76,1.6+rand()*2,.8,rock[i%2]);
    }
    for(let i=0;i<42;i++){
      const u=x+(rand()-.5)*(w-1),v=z+(rand()-.5)*(d-1);
      box(u,.003,v,.075+rand()*.22,.009,.086,i%2?moss:copper?0xeabe74:0x9aca5a);
    }
  }
  function trail(x,z,w,d){
    box(x,.009,z,w,.015,d,path[1]);
    for(let i=0;i<Math.ceil(w*d*2);i++){
      const u=x+(rand()-.5)*w,v=z+(rand()-.5)*d;
      turn(box(u,.018,v,.11+rand()*.23,.012,.08+rand()*.1,path[i%3]),rand()*.4);
    }
  }
  function fence(x,z,w,count){
    for(let i=0;i<=count;i++){
      const u=x+i*w/count;
      box(u,.27,z,.145,.54,.15,oak);
      box(u,.56,z,.17,.06,.17,pine);
      if(i!==count) for(const y of [.18,.4])box(u+w/count/2,y,z,w/count,.09,.07,pine);
    }
  }
  function lamp(x,z,height){
    box(x,height/2,z,.107,height,.107,beam);
    box(x,.13,z,.21,.26,.21,oak);
    box(x,height,z,.36,.08,.36,beam);
    box(x,height+.19,z,.245,.31,.245,0xffc951);
    box(x,height+.2,z+.127,.11,.23,.02,0xfff7b4);
    cyl(x,height+.42,z,.09,.28,.18,roof[0],6);
    cyl(x,height+.54,z,.035,.065,.1,pine,8);
  }
  function barrel(x,z,y=0){
    cyl(x,y+.29,z,.294,.26,.56,oak,10);
    for(const h of [.08,.43])cyl(x,y+h,z,.31,.31,.065,0x474354,10);
    cyl(x,y+.58,z,.292,.302,.05,pine,10);
    for(const d of [-.1,.09])box(x,y+.61,z+d,.49,.012,.016,oak);
  }
  function butterfly(x,z,range,id='monarch'){
    const insect=sprite(id,x,.7,z,.31);
    const phase=rand()*6.28;
    motion(insect,(s,t)=>{
      const a=phase+t*1.6;
      s.position.set(x+range*Math.cos(a),.95+.16*Math.cos(3*a),z+range*.52*Math.sin(a*2));
      s.scale.x=.31*(.24+Math.abs(Math.cos(t*11+phase))*.76);
    });
  }
  function memento(x,z){
    if(!gift)return;
    if(gift==='wood'){
      box(x,.47,z,.12,.94,.12,beam);
      box(x,1.07,z,.47,.52,.43,pine);
      cyl(x,1.43,z,.03,.49,.33,roof[1],4).rotation.y=pi/4;
      cyl(x,1.11,z+.222,.104,.104,.031,beam,8).rotation.x=pi/2;
      box(x,.97,z+.29,.08,.08,.19,cream);
      const bird=group(x,1.56,z);
      box(0,0,0,.2,.15,.15,0x2781ae,bird);
      box(.08,.1,0,.13,.145,.145,0x73d8f9,bird);
      box(.179,.078,0,.08,.045,.063,0xff9957,bird);
      motion(bird,(b,t)=>{b.position.y=1.69+.16*Math.max(0,Math.sin(t*3+x));});
    }else if(gift==='popberry'){
      for(const side of [-1,1]){
        sprite('berryBush',x+side*.21,.03,z,.65);
        butterfly(x+side*.21,z,.34);
      }
    }else if(gift==='ore'){
      box(x,.25,z,.5,.5,.5,rock[0]);
      box(x,.53,z,.57,.1,.57,pine);
      for(const side of [-1,0,1]){
        const angle=side*-.35,px=x+side*.157,h=side?.3:.53;
        tilt(cyl(px,.58+h*.5,z,.095,.054,h,0x45d7ef,5),angle);
        tilt(cyl(px+side*.07,.64+h,z,0,.097,.17,0xc7fdff,5),angle);
      }
    }else if(gift==='honey'){
      box(x,.19,z,.63,.38,.48,beam);
      box(x,.39,z,.72,.07,.56,pine);
      for(const side of [-1,0,1]){
        const u=x+side*.18,h=side?.26:.45;
        cyl(u,.42+h/2,z,.071,.089,h,0xffe396,8);
        const flame=cyl(u,.5+h,z,.005,.065,.16,0xff953f,7);
        motion(flame,(f,t)=>{f.scale.y=.98+.22*Math.cos(t*9+side);});
      }
    }
  }
  function cottage(){
    // A steep shingled roof with a projecting entrance and exposed timber.
    box(0,1,-4.05,3.73,2,3,0xffdf95);
    box(0,.18,-4.04,3.84,.36,3.13,rock[1]);
    for(const x of [-1.78,-.54,.54,1.78]){
      box(x,1,-2.5,.15,2,.16,beam);
      box(x,.22,-2.49,.2,.4,.23,oak);
    }
    for(const y of [.36,1.85])box(0,y,-2.48,3.78,.15,.18,oak);
    for(const x of [-1.13,1.13]){
      box(x,1.17,-2.46,.85,.87,.16,beam);
      for(const i of [-1,1]){
        box(x+i*.48,1.17,-2.42,.15,.84,.12,roof[1]);
        for(const j of [-1,1])box(x+i*.18,1.17+j*.18,-2.37,.308,.31,.075,j>0?cream:0xffb036);
      }
      box(x,.67,-2.29,1,.23,.43,oak);
      for(let i=-2;i<=2;i++){
        box(x+i*.16,.83,-2.27,.17,.2,.2,0x3c8850);
        box(x+i*.16,.95+rand()*.08,-2.26,.13,.12,.15,[0xff6073,0xff9b38,cream][(i+2)%3]);
      }
    }
    box(0,.79,-2.45,.9,1.58,.17,beam);
    for(let i=-2;i<=2;i++)box(i*.143,.735,-2.35,.133,1.47,.08,oak);
    for(const h of [.16,1.28])box(0,h,-2.3,.74,.1,.05,pine);
    box(.21,.69,-2.25,.085,.085,.085,0xffcf42);
    box(0,.05,-2.17,1.12,.1,.57,0xd8b984);
    if(!copper)box(0,.025,-1.69,1.20,.05,.52,0xb49469); // porch tread beneath the standing position
    for(let i=0;i<8;i++){
      const span=3.66-i*.43;
      box(0,2.02+i*.174,-4.05,3.66,.18,Math.max(.16,span-.88),0xd9914a);
      for(const sign of [-1,1]){
        const z=-4.05+sign*(1.76-i*.221);
        box(0,1.95+i*.174,z,4.36,.24,.47,roof[0]);
        for(let j=0;j<11;j++){
          box((j-5)*.389,2.045+i*.174,z,.379,.185,.436,roof[1+Number((i+j)%4!==0)]);
        }
      }
    }
    box(0,3.38,-4.05,4.4,.16,.33,roof[1]);
    box(1.27,3.14,-4.52,.49,1.54,.51,rock[1]);
    box(1.27,3.91,-4.52,.62,.15,.62,rock[0]);
    for(let i=0;i<3;i++){
      const puff=box(1.27,4,-4.52,.19,.19,.19,0xffefd9);
      motion(puff,(p,t)=>{
        const u=(t*.35+i/3)%1;
        p.position.set(1.27+u*u,4+u*1.3,-4.52);
        p.rotation.z=u*3;
        p.scale.setScalar(Math.sin(pi*u)*.26);
      });
    }
    for(const sign of [-1,1]){
      tilt(box(sign*.33,2.14,-2.13,.94,.155,.99,roof[0]),-sign*.59);
      tilt(box(sign*.33,2.22,-2.13,.94,.115,1,roof[1]),-sign*.59);
    }
    box(0,1.87,-2.16,1.25,.105,.73,oak);
    sprite(copper?'honey':'birdhouse',0,1.91,-1.62,.43);
  }
  function yard(){
    island(0,-1.9,12.95,8.08);
    trail(0,.09,10.6,1.1);
    trail(0,-.15,1.33,4.39);
    for(const side of [-1,1]){
      tree(side*5.65,-4.73,1.48);
      tree(side*4,-5.29,1.12,!copper);
      tree(side*2.71,-4.65,.84);
      // Leave the sightline to the berry gardener's face open from the pier.
      if(!copper && side<0)tree(-6.22,-4.08,.74);
      else tree(side*5.83,-2.84,.91);
      fence(side<0?-5.77:1.35,1.68,4.42,5);
      for(let i=0;i<4;i++)flowers(side*(1.64+i*1.15),1.22,1.05,11);
      lamp(side*.96,1.78,1.01);
      memento(side*3.94,1.86);
      flowers(side*1.62,-1.55,1.34,16);
    }
    // The landing projects out past the bluff. Broad mooring piles mark home.
    for(let i=0;i<10;i++){
      const z=1.82+.289*i;
      box(0,-.058,z,1.74,.14,.278,i%3?pine:0xb66b39);
      for(const side of [-1,1])box(.67*side,.016,z,.048,.018,.048,beam);
    }
    for(const x of [-.87,.87]){
      box(x,-.18,3.17,.12,.24,2.94,beam);
      for(const z of [2.12,3.18,4.41]){
        cyl(x,-.22,z,.107,.146,1.31,beam,8);
        cyl(x,.35,z,.14,.14,.135,cream,8);
        cyl(x,.437,z,.113,.113,.04,pine,8);
      }
    }
    cottage();
    for(let i=0;i<3;i++){
      const x=-4.59+i*.96;
      if(copper){
        box(x,.09,-2.4,.71,.18,.7,beam);
        for(let j=0;j<4;j++){
          const w=.63-j*.049;
          box(x,.26+j*.166,-2.4,w,.152,w,j%2?0xffc243:0xed942f);
        }
        box(x,.34,-2.074,.29,.073,.035,beam);
        for(const sign of [-1,1])tilt(box(x+sign*.175,.96,-2.4,.47,.103,.79,roof[1]),-sign*.52);
        if(!picked)sprite('honey',x,1.12,-2.42,.48);
      }else{
        const column=i;
        for(const i of [column,3+column]){
          const [bx,bz]=brambleGarden.pos(i),bed=brambleGarden.beds[i],g=group(bx,0,bz);
          g.userData.dynamic=true;
          box(0,.045,0,.95,.09,.98,0xb79160,g);
          box(0,.105,0,.87,.07,.89,0x925b40,g);
          const wet=box(0,.115,0,.85,.065,.87,0x5e4238,g);
          const plant=sprite('seedling',0,.15,0,.52,g);
          const focus=box(0,.12,.47,.36,.06,.06,0xf8d37a,g);
          kit.target('bed:'+i,bx,.16,bz,.94,.32,.99);
          let last='';
          animate((t,dt,pulse,action)=>{
            const k=bed.status+':'+bed.stage+':'+bed.cropType+':'+bed.watered;
            if(last!==k){
              last=k;plant.visible=bed.status!=='tilled';wet.visible=bed.watered;
              plant.material.map=SPRITE_TEX[bed.status==='ripe'?(bed.cropType==='popberry'?'berryBush':bed.cropType):bed.stage?'sprout':'seedling'];
            }
            focus.visible=!!action && action.endsWith(':'+i) && pulse>0;
            const bounce=focus.visible?.14*Math.sin(Math.PI*(1.25-pulse)/1.25):0;
            const size=bed.status==='ripe'?.88:bed.stage?.64:.47;
            plant.scale.set(size*(1-bounce),size*(1+bounce),1);
          });
        }
      }
    }
    if(!copper){
      box(-5.58,.21,-.95,.64,.40,.54,oak);
      sprite(picked?'basket':'berryBush',-5.58,.4,-.95,.61);
    }
    if(!copper)for(let i=0;i<3;i++)butterfly(-4.1+i*.64,-2.42,.67);
    else for(let i=0;i<4;i++){
      const bee=box(-4,1,-2,.126,.11,.17,0xffd42e);
      motion(bee,(b,t)=>b.position.set(-3.66+Math.sin(t*2+i)*1.25,.97+.13*Math.sin(t*6+i),-2+.43*Math.cos(t*2+i)));
    }
    // Market canopy and host's counter, behind their interaction point.
    for(const x of [2.63,4.35])box(x,.92,-3.39,.13,1.84,.14,beam);
    for(let i=0;i<7;i++){
      const x=2.38+i*.37,c=i%2?cream:copper?0xe16c32:0xbf3c64;
      box(x,1.9,-3.43,.369,.11,1.49,c).rotation.x=.18;
      box(x,1.66,-2.73,.367,.24,.085,c);
    }
    box(3.5,.37,-3.04,1.97,.74,.82,oak);
    box(3.5,.75,-3.04,2.12,.09,.92,pine);
    for(let i=0;i<4;i++)sprite(copper?'honey':'popberry',2.83+i*.44,.81,-2.86,.46);
    barrel(2.32,-2.45);
    barrel(4.82,-3.1);
    // Arrow to the upper trail.
    box(5.02,.49,-1.42,.13,.98,.14,beam);
    box(5.02,.82,-1.42,1,.37,.16,oak);
    box(5,.82,-1.325,.55,.07,.04,cream);
    for(const sign of [-1,1])tilt(box(5.19,.82+.05*sign,-1.32,.223,.067,.042,cream),-sign*.55);
    flowers(5.23,-1.7,1.04,9);
  }
  function windmill(){
    const x=-4.08,z=-2.88;
    shade(x,z,3.2,2.8);
    cyl(x,1.31,z,.95,1.27,2.62,0xffe8ad,12);
    for(const h of [.19,1.46,2.44]){
      const r=1.37-h*.12;
      cyl(x,h,z,r,r,.15,oak,12);
    }
    for(let i=0;i<12;i++){
      const a=i*pi/6;
      turn(box(x+Math.sin(a)*1.178,.8,z+Math.cos(a)*1.178,.095,1.18,.13,beam),a);
    }
    for(let i=0;i<4;i++)cyl(x,2.81+i*.24,z,.96-i*.255,1.36-i*.255,.32,roof[1+i%2],12);
    cyl(x,3.8,z,.025,.17,.34,pine,8);
    box(x,.54,z+1.26,.73,1.08,.11,beam);
    box(x,.52,z+1.34,.59,1.04,.08,oak);
    box(x+.16,.46,z+1.4,.085,.085,.085,cream);
    const axle=group(x,2.64,z+1.56);
    cyl(0,0,-.21,.2,.19,1.19,beam,10,axle).rotation.x=pi/2;
    cyl(0,0,.396,.155,.155,.14,pine,8,axle).rotation.x=pi/2;
    for(let i=0;i<4;i++){
      const sail=group(0,0,0,axle);sail.rotation.z=i*pi/2;
      box(0,1.11,.075,.094,2.22,.1,beam,sail);
      box(.225,1.55,0,.43,1.29,.074,cream,sail);
      box(.405,1.55,.045,.066,1.3,.04,oak,sail);
      for(let j=0;j<5;j++)box(.23,.909+j*.319,.051,.45,.057,.045,pine,sail);
    }
    motion(axle,(a,t)=>{a.rotation.z=-.56-t*.57;});
    for(let i=0;i<38;i++){
      const u=2.48+rand()*2.52,v=-2.4-rand()*1.39,h=.36+rand()*.53;
      box(u,h/2,v,.055,h,.055,0xb28337);
      tilt(box(u,h,v,.13,.27,.13,rand()>.5?0xffe87d:0xffad32),rand()*.42-.21);
    }
    fence(2.48,-2.15,2.57,4);
  }
  function cascade(){
    // A spring winds down a staircase of basalt into the gorge below.
    for(let i=0;i<5;i++) {
      const x=-4.17+i*.091,z=-4.11+i*.418,h=3.46-i*.69,w=3.67-i*.176;
      box(x,h/2,z,w,h,1.4,rock[i%2]);
      box(x,h+.033,z,w+.08,.075,1.43,moss);
      box(x,h+.094,z,1.46,.074,1.54,0x48b9cd);
      box(x,h-.268,z+.767,1.46,.79,.17,0x61cbe0);
      for(const side of [-1,1]){
        box(x+side*.7,h-.274,z+.785,.085,.8,.18,0xa8ebeb);
        box(x+side*1.094,h+.12,z+.2,.43,.25,.67,rock[2]);
      }
      for(let j=0;j<3;j++){
        const streak=box(x-.43+j*.39,h,z+.862,.06,.22,.026,0xc4f9f3);
        motion(streak,(s,t)=>{s.position.y=h-.588*((t*2+i*.34+j*.21)%1);});
      }
    }
    box(-3.38,.027,-1.53,2.22,.054,.9,0x40adc6);
    box(-2.13,.034,-1.37,1.35,.068,.59,0x45b4c1);
    box(-1.51,-5.1,-1.37,.14,10.31,.59,0x59cce1);
    for(let i=0;i<7;i++){
      const line=box(-1.5,-1.74,-1.064,.074,.41,.019,0xbfefed);
      motion(line,(s,t)=>{s.position.y=-.17-8.93*((t*.48+i/7)%1);});
    }
    for(let i=0;i<19;i++){
      const foam=box(-4.29+rand()*1.71,.1,-1.51+rand()*.34,.18,.163,.18,0xd8f8fc);
      motion(foam,(f,t)=>{f.position.y=.07+Math.abs(Math.sin(4*t+i))*.19;});
    }
  }
  function ridge(){
    for(const sign of [-1,1]){
      island(sign*4.42,-1.18,4.7,7.13);
      tree(sign*5.94,-2.62,1.12,true);
      tree(sign*5.57,-4.28,1.44);
      if(sign===1)tree(3.49,-4.25,1.26,true);
      trail(sign*3.96,.47,3.77,1.21);
      fence(sign<0?-6:2.73,1.98,3.27,5);
      for(let j=0;j<4;j++)flowers(sign*(2.72+j),1.69,.97,10);
      for(const dx of [2.96,5.29])memento(sign*dx,1.81);
    }
    if(copper)cascade();else windmill();
    // Timber bridge with steel rivets and low rope rails.
    for(const z of [-.53,1.46]){
      box(0,-.24,z,4.88,.26,.175,beam);
      for(let i=-2;i<=2;i++){
        const x=i*1.095;
        box(x,.085,z,.139,.85,.14,oak);
        box(x,.493,z,.163,.092,.16,pine);
        if(i<2)for(const sign of [-1,1]){
          tilt(box(x+.55+sign*.272,.34,z,.573,.052,.048,cream),sign*.24);
        }
      }
    }
    for(let i=-8;i<=8;i++){
      box(i*.263,-.078,.465,.248,.147,2.017,i%3?pine:oak);
      for(const z of [-.35,1.26])box(i*.263,.002,z,.055,.022,.059,beam);
    }
    // Wooden belfry, visible from both bridgeheads.
    for(const x of [3.32,4.52]){
      box(x,.84,-1.08,.18,1.68,.18,beam);
      box(x,.137,-1.08,.32,.28,.38,rock[1]);
    }
    box(3.92,1.7,-1.08,1.59,.16,.27,oak);
    for(const sign of [-1,1])tilt(box(3.92+sign*.435,2.014,-1.08,1.04,.16,.91,roof[1]),-sign*.54);
    const bell=group(3.92,1.63,-1.047);
    cyl(0,-.12,0,.065,.064,.28,beam,8,bell);
    cyl(0,-.415,0,.16,.289,.43,0xffae38,12,bell);
    cyl(0,-.654,0,.299,.347,.089,0xffd158,12,bell);
    cyl(0,-.72,0,.084,.08,.16,oak,8,bell);
    bell.userData.dynamic=true;
    animate((t,dt,pulse=0)=>{bell.rotation.z=.39*pulse*Math.sin((1.25-pulse)*17);});
    // A left-pointing wayfinder marks the end of the return path.
    box(-5.64,.38,-.42,.103,.76,.103,beam);
    box(-5.64,.65,-.42,.92,.34,.15,oak);
    box(-5.62,.65,-.337,.52,.071,.029,cream);
    for(const sign of [-1,1])tilt(box(-5.81,.65+.05*sign,-.33,.223,.067,.042,cream),sign*.55);
    flowers(4.92,-.97,.96,11);flowers(2.99,-.95,.82,9);
    if(copper){lamp(2.65,-2.46,1.64);lamp(5.03,-2.78,1.98);tree(4.23,-3.39,1.06);}
    else {butterfly(3.1,-1.64,.71);butterfly(-2.64,-.7,.43);}
  }
  if(lookout)ridge();else yard();
  // A distant ridgeline is visible in the gap under the rope bridge.
  if(lookout){
    for(const [x,z,h,r] of [[-4,-9,-3.1,2.5],[-1,-9,-4.2,2.4],[.2,-10,-3.55,1.6],[2.6,-12,-4.28,2.3],[6,-9,-4.2,3.2]]){
      const col=copper?[0x915775,0xc9736f,0xffaf7a]:[0x57849b,0x71aec3,0xceeff4];
      cyl(x,h-2.1,z,r*.21,r*1.33,4.2,col[0],7);
      cyl(x,h-8.18,z,r*1.33,r*1.41,7.97,col[0],7);
      cyl(x,h+.18,z,r*.135,r*.26,.53,col[1],7);
      cyl(x,h+.54,z,.034,r*.153,.26,col[2],7);
    }
    for(const [x,y,z] of [[-2,-4.1,-12],[1.55,-3.58,-11.3],[5,-5.2,-11],[-4,-4.7,-10.3]]){
      for(let i=0;i<5;i++)box(x+i*.67,y+rand()*.39,z+rand()*.32,1.1+rand(),.21+rand()*.31,.79,copper?0xffdec3:0xeefcfc);
    }
  }
  // Small floating satellites behind the main island give the camera parallax.
  for(const [x,z,h,r] of [[-9,-9,1,1.3],[8.5,-8,.6,1.35],[-4,-14,.68,1.66],[6,-15,.3,1.2]]){
    cyl(x,h-1,z,r,r*.4,1.81,rock[1],8);
    cyl(x,h-.11,z,r*1.04,r,.22,turf,8);
    tree(x,z,.7,true,h);
  }
}
