// Six personal raised beds. Not LAN helper slots: the homestead keeps its 25 IDs.
const brambleGarden=(()=>{
  const count=6;
  const blank=()=>({status:'tilled',cropType:null,stage:0,watered:false,growAt:0});
  const fresh=()=>Array.from({length:count},blank);
  let beds=fresh();
  function valid(list){
    return Array.isArray(list)&&list.length===count&&list.every(p=>{
      if(!p||!['tilled','planted','ripe'].includes(p.status)||typeof p.watered!=='boolean'||
        !Number.isSafeInteger(p.stage)||!Number.isSafeInteger(p.growAt)||p.growAt<0)return false;
      if(p.status==='tilled')return p.cropType===null&&p.stage===0&&p.growAt===0;
      if(!Object.hasOwn(CROPS,p.cropType))return false;
      return p.status==='ripe'?p.stage===CROPS[p.cropType].stages&&p.growAt===0:
        p.stage>=0&&p.stage<CROPS[p.cropType].stages&&p.growAt>0;
    });
  }
  function intent(i,tool,seed){
    const p=beds[i];if(!p)return null;
    if(tool==='auto')tool=p.status==='ripe'?'harvest':p.status==='planted'?'water':'seed';
    if(tool==='seed'&&p.status==='tilled'&&Object.hasOwn(CROPS,seed))return 'seed:'+seed;
    if(tool==='water'&&p.status==='planted'&&economy.canWater(p))return 'water';
    if(tool==='harvest'&&p.status==='ripe')return 'harvest';
    return null;
  }
  function perform(i,action,now){
    const p=beds[i];if(!p||!action)return '';
    if(action.startsWith('seed:')){
      const seed=action.slice(5),c=CROPS[seed];
      if(!c||p.status!=='tilled')return '';
      if(!state.village.seeds?.[seed]&&state.gold<c.cost)return 'Not enough gold or packed seeds.';
      if(!work(2,'farm',2))return 'Not enough energy to plant.';
      economy.command(state,'sow',seed,state.day);
      Object.assign(p,{status:'planted',cropType:seed,stage:0,watered:['rain','sunshower'].includes(state.weather)});
      economy.schedule(p,now);playSfx('seed');addCozyXp(10);
      return 'Planted '+c.name+'.';
    }
    if(action==='water'&&p.status==='planted'&&economy.canWater(p)){
      if(!work(1,'farm',1))return 'Not enough energy to water.';
      economy.water(p,now);playSfx('water');addCozyXp(8);return 'Watered.';
    }
    if(action==='harvest'&&p.status==='ripe'){
      if(!work(1,'farm',6))return 'Not enough energy to harvest.';
      const c=CROPS[p.cropType],qty=storeCrop({...p,row:Math.floor(i/3)});
      state.harvested++;state.gold+=registerCombo();
      if(c.regrows)Object.assign(p,{status:'planted',stage:1,watered:false,growAt:0});else Object.assign(p,blank());
      economy.schedule(p,now);playSfx('harvest');addCozyXp(18);return '+'+qty+' '+c.name+'.';
    }
    return '';
  }
  function advance(now){
    let changed=false;for(const p of beds)if(economy.grow(p,now))changed=true;return changed;
  }
  function dawn(now){
    for(const p of beds)if(p.status==='planted'){
      p.stage=Math.min(CROPS[p.cropType].stages,p.stage+(p.watered||['rain','sunshower'].includes(state.weather)?2:1));
      if(p.stage===CROPS[p.cropType].stages)p.status='ripe';
      p.watered=false;economy.schedule(p,now);
    }
  }
  const pos=i=>[-4.77+(i%3)*1.02,-3.12+Math.floor(i/3)*1.05];
  function label(i){
    const p=beds[i],c=CROPS[p.cropType],prefix='Bed '+(i+1)+' · ';
    return prefix+(p.status==='tilled'?'Ready to plant':c.name+' · '+(p.status==='ripe'?'Ready to harvest':
      (p.watered?'Watered':'Dry')+' · '+Math.max(0,Math.ceil((economy.ripensAt(p)-Date.now())/1000))+'s'));
  }
  return {get beds(){return beds},count,pos,valid,intent,perform,advance,dawn,label,
    restore(v){beds=valid(v)?v.map(p=>({status:p.status,cropType:p.cropType,stage:p.stage,watered:p.watered,growAt:p.growAt})):fresh()}};
})();
