// The optional playtest URL has independent progress, UI preferences and crest
// slots. Nothing is transmitted. Capture a small state summary only on request.
const trialMode = new URLSearchParams(location.search).has('playtest');
const localKey = key => trialMode ? 'trial.' + key : key;

if (trialMode) {
  const trigger = document.createElement('button');
  trigger.id = 'noteMoment';
  trigger.title = 'Playtest · F8';
  const panel = document.createElement('dialog');
  panel.id = 'momentModal';
  panel.className = 'hidden';
  panel.setAttribute('aria-labelledby','momentTitle');
  panel.innerHTML = `
    <form method="dialog">
      <header><h2 id="momentTitle">Catatan main</h2><button value="cancel" aria-label="Tutup">×</button></header>
      <p id="momentContext"></p>
      <select id="momentTopic" aria-label="Pilih momen">
        <option value="day">Pertanyaan hari ini</option>
        <option value="farm">Kebun dan keliling</option>
        <option value="social">Ketemu pemain dan mampir</option>
        <option value="wine">Bahan, wine dan quest</option>
        <option value="trade">Harga dan waktu jual</option>
      </select>
      <p id="momentPrompt"></p>
      <textarea rows="2" maxlength="360" id="momentText" aria-label="Catatan" placeholder="Opsional · Gue kira bakal…"></textarea>
      <div id="momentTags">${['Pas','Terlalu cepat','Terlalu lambat','Bingung','Terasa beda','Catat saja']
        .map(tag=>'<button value="save">'+tag+'</button>').join('')}</div>
      <small>Pilih satu untuk menyimpan. Farm uji terpisah. Catatan hanya di browser ini. Waktu game tetap berjalan.</small>
      <footer><button type="button" id="momentExport">Unduh JSON</button><button type="button" id="momentClear">Hapus catatan</button></footer>
      <p id="momentStatus" role="status"></p>
    </form>`;
  document.body.append(trigger,panel);
  const prompts=[
    'Coba main tanpa panduan. Kapan pertama kali lo tahu mau ngapain?',
    'Sebelum nanam, menurut lo angka di benih berarti apa?',
    'Apa yang lo harapkan saat menyiram atau menunggu timer panen?',
    'Saat naik feri, apa yang bikin lo pengin balik ke sini?',
    'Setelah memberi hadiah, apa yang lo harap bakal berubah?',
    'Sebelum bikin wine, kira-kira apa yang kepotong dan kapan lo bisa ambil hasilnya?',
    'Menurut lo apa yang terjadi kalau satu botol disimpan sampai besok?',
  ];
  const topics={
    farm:'Pas nunggu panen, lo ngapain? Apa yang bikin lo balik ke kebun?',
    social:'Tadi lo ketemu siapa? Apa yang bikin lo pengin mampir lagi atau pergi?',
    wine:'Buat apa lo ngumpulin bahan tadi? Habis dapet botol, lo pengin ngapain?',
    trade:'Apa yang bikin lo milih jual sekarang atau nunggu?',
  };
  const topic=byId('momentTopic');
  topic.onchange=()=>{
    moment.topic=topic.value;
    moment.prompt=topics[topic.value] || prompts[moment.day-1] || 'Bagian mana yang paling lo ingat setelah seminggu main?';
    byId('momentPrompt').textContent=moment.prompt;
  };
  const storageKey=localKey('moments.v1');
  let notes=[], moment, clearArmed=false;
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(saved)) notes=saved;
  } catch {}
  function label() { trigger.textContent='✎ Catat'+(notes.length?' · '+notes.length:''); }
  label();
  function record() {
    if (!document.body.dataset.ready || panel.open) return;
    clearMovement();
    const area=journey.active ? journey.active+' / '+journey.scene :
      cottageRoom.active ? 'Cottage / '+(cottageRoom.station || 'floor') :
      !byId('villageModal').classList.contains('hidden') ? 'Village / '+marketTab :
      document.querySelector('[id$="Modal"]:not(.hidden)')?.id || byId('activeCamLabel').textContent;
    const v=state.village;
    const cue=Object.keys(lastSfxByType).filter(k=>k!=='ui').sort((a,b)=>lastSfxByType[b]-lastSfxByType[a])[0];
    const ago=cue?Math.round(performance.now()-lastSfxByType[cue]):Infinity;
    moment={day:state.day,area,tool:state.selectedTool,energy:v.energy,gold:state.gold,
      seeds:{...v.seeds},cellarDue:v.cellarDue||null,batches:v.jobs.map(j=>j.key),
      recentSound:ago<6000?{cue,msAgo:ago}:null,
      ripe:plots.filter(p=>p.status==='ripe').length,watchField,
      harvestClock:outingClock?.button?.textContent || null,
      wine:owned('wine'),vintages:v.vintages||0,
      quote:area==='Village / trade' && freightOpen ? {key:quoteKey,...economy.quotes(state,quoteKey).at(-1)} : null};
    topic.value='day';
    topic.onchange();
    byId('momentContext').textContent='Hari '+state.day+' · '+area+' · '+moment.tool;
    byId('momentStatus').textContent='';
    byId('momentText').value='';
    byId('momentClear').textContent='Hapus catatan';
    clearArmed=false;
    panel.classList.remove('hidden');
    panel.showModal();
  }
  function persist(next) {
    try { localStorage.setItem(storageKey,JSON.stringify(next)); }
    catch { byId('momentStatus').textContent='Gagal menyimpan. Periksa ruang penyimpanan.';return false; }
    notes=next;label();return true;
  }
  panel.querySelector('form').onsubmit=e=>{
    if (e.submitter?.value!=='save') return;
    const entry={...moment,tag:e.submitter.textContent,note:byId('momentText').value.trim()};
    if (!persist([...notes,entry])) e.preventDefault();
  };
  panel.onclose=()=>panel.classList.add('hidden');
  byId('momentExport').onclick=()=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(notes,null,2)],{type:'application/json'}));
    a.download='skyhaven-playtest.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  byId('momentClear').onclick=e=>{
    if (!clearArmed) {clearArmed=true;e.target.textContent='Yakin hapus semua?';return;}
    if (persist([])) panel.close();
  };
  trigger.onclick=record;
  window.addEventListener('keydown',e=>{
    if (panel.open) {
      e.stopImmediatePropagation();
      if(e.code==='Escape'){e.preventDefault();panel.close();}
    } else if(e.code==='F8'&&!e.repeat){
      e.preventDefault();e.stopImmediatePropagation();record();
    }
  },true);
}
