// Only expand the book on request. Keep the reader's place across energy ticks.
let freightOpen = false, wineOpen = false, quoteKey = 'popberry';

function freightBook() {
  const routes = Object.entries(economy.freight(state));
  const summary = routes.map(([,o])=>economy.items[o.key].name).join(' · ');
  const offers = routes.map(([id,{name,key,payout}])=>{
    const sent = state.village.shipped?.[id];
    return '<div class="marketRow">' + itemIcon(key) +
      '<div class="rowCopy"><b>' + name + '</b><small>1 ' + economy.items[key].name +
      ' · ' + owned(key) + ' in bag</small><small>+'+(payout-economy.price(state,key))+
      'G over Mira</small></div>' + actionButton('ship',id,sent?'Sent': 'Ship '+payout+'G',
        !sent && owned(key)>0,state.day) + '</div>';
  }).join('');
  const choices = Object.entries(economy.items).map(([key,item])=>
    '<option value="'+key+'" '+(key===quoteKey?'selected':'')+'>'+item.name+'</option>').join('');
  return '<details class="ledger" id="freightBook" '+(freightOpen?'open':'')+'>' +
    '<summary>Ferry offers & prices <span>'+summary+'</span></summary>' +
    '<div class="ledgerBody"><small>One item per stop each day. Ships straight from your bag.</small>' +
    offers + '<label>Price history <select id="quoteKey">'+choices+'</select></label>' +
    '<div id="quoteHistory"></div></div></details>';
}

function drawQuotes() {
  const rows = economy.quotes(state,quoteKey);
  const max = Math.max(...rows.map(r=>Math.max(r.stall,r.offer)));
  const bars = rows.map(({day,stall,offer})=>{
    const best = Math.max(stall,offer);
    return '<div class="quote"><b>'+best+'G</b><div class="barTrack">' +
      '<i style="height:'+best/max*100+'%"></i><i style="height:'+stall/max*100+'%"></i></div>' +
      '<span>'+(day===state.day?'Today':'D'+day)+'</span></div>';
  }).join('');
  const crop = CROPS[quoteKey];
  const today = rows.at(-1);
  const seed = crop ? ' · Seed '+crop.cost+'G'+(state.village.seeds?.[quoteKey]?' (packed)':'') : '';
  byId('quoteHistory').innerHTML = '<div class="quoteBars">'+bars+'</div>' +
    '<small>Stall '+today.stall+'G'+seed+(today.offer?' · Ferry '+today.offer+'G':'')+'</small>' +
    '<small>Best daily quote · Teal is stall price, gold is the ferry bonus. Up to 7 days.</small>';
}

function winePlanner() {
  const columns=[1,3].map(n=>economy.planWine(state,n));
  const row=(title,format)=>'<tr><th scope="row">'+title+'</th>'+
    columns.map(v=>'<td>'+format(v)+'</td>').join('')+'</tr>';
  return '<details id="winePlan" class="ledger" '+(wineOpen?'open':'')+'>' +
    '<summary>Plan a vintage <span>1 vs 3 bottles</span></summary>' +
    '<div class="ledgerBody"><small>Preview only · Ferment and collect one at a time. Uses today’s prices.</small>' +
    '<table><thead><tr><th>Pop Berry Wine</th><th>1 bottle</th><th>3 bottles</th></tr></thead><tbody>' +
    row('Berries + honey',v=>v.cost.popberry+' + '+v.cost.honey) +
    row('Time · energy',v=>v.seconds+'s · '+v.energy) +
    row('Cooking XP',v=>'+'+v.xp) +
    row('Buy missing',v=>v.shortfall+'G'+(v.inStock?'':' *')) +
    row('Sell ingredients',v=>v.raw+'G') +
    row('Sell wine',v=>v.sell+'G') +
    row('Extra from wine',v=>'+'+(v.sell-v.raw)+'G') +
    '</tbody></table>'+(columns.some(v=>!v.inStock)?'<small>* Exceeds today’s stock. Gather or wait for dawn.</small>':'')+
    '<small>Extra compares two sales at Mira’s stall. It excludes energy and purchases. Pip takes one bottle a day for 165G.</small>' +
    '</div></details>';
}

function bindLedger() {
  const book=byId('freightBook'), plan=byId('winePlan');
  if (book) {
    book.ontoggle=()=>{ if(book.isConnected) freightOpen=book.open; };
    byId('quoteKey').onchange=e=>{ quoteKey=e.target.value; drawQuotes(); };
    drawQuotes();
  }
  if (plan) plan.ontoggle=()=>{ if(plan.isConnected) wineOpen=plan.open; };
}
