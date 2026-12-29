const {session} = require('./play');
const assert = require('node:assert/strict');

session(async({act,page,dir})=>{
  const fs=require('node:fs');
  const rounds=Number(process.env.ROUNDS || 12);
  assert(Number.isInteger(rounds) && rounds>0);
  const reports=[];
  await act(['camera','farm']);
  await act(['key','h']);
  // Sweep all five rows back and forth with real pointer events. Keep the order
  // of pointer inputs in the replay and allow real animation time at each end.
  for(let round=0;round<rounds;round++){
    for(let row=0;row<5;row++){
      const left='plot:'+(5*row), right='plot:'+(5*row+4);
      const s=await act(['drag',...(round%2?[right,left]:[left,right])]);
      for(const p of s.field){
        assert(['untilled','tilled','planted','ripe'].includes(p.status));
        assert.equal(!!p.cropType,['planted','ripe'].includes(p.status));
        assert(p.stage>=0);
      }
    }
    if(round%3===2){
      await act(['key','h']);
      await act(['click','#btnNextDay']);
      await act(['key','h']);
    }
    const s=await act(['wait',900]);
    reports.push({round,harvested:s.harvested,...s.perf});
    console.log('Round',round+1,JSON.stringify(reports.at(-1)));
    if(round>=3){
      assert(s.perf.geometries<=reports[2].geometries+12,'Geometry growth');
      assert(s.perf.textures<=reports[2].textures+12,'Texture growth');
    }
  }
  if(rounds>=6) assert(reports.at(-1).harvested>reports[0].harvested);
  fs.writeFileSync(dir+'/stress.json',JSON.stringify(reports,null,2));
  console.log('Completed',rounds*25,'plot visits');
}).catch(e=>{console.error(e);process.exitCode=1});
