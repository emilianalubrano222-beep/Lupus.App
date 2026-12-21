const packScroll=new Map();
function packPanel(v,gm=false){
  if(!v)return "";
  const wrap=html=>'<section class="pack-vote">'+html+'</section>';
  if(!v.open&&!v.closed)return wrap(gm?"Branco · votazione non ancora aperta":
    '<button data-pack="open">Attiva votazione</button>');
  const names=v.winners.map(id=>v.rows.find(r=>r.id===id)?.name).filter(Boolean);
  if(v.closed)return wrap("Votazione chiusa · "+esc(names.join(", ")||"Nessuna vittima")+" · Esito all’alba"+
    (gm?' <button data-pack="reopen">Riapri votazione</button>':""));
  let h='<strong>Branco · '+v.voted+'/'+v.total+' votanti</strong> · fino a '+v.n+' '+(v.n===1?'scelta':'scelte');
  if(gm)h+=' <button data-pack="limit">Modifica limite</button>';
  h+='<div class="pack-grid" data-night="'+v.deal+'-'+v.day+'">';
  for(const r of v.rows){
    const mine=v.mine.includes(r.id);
    h+='<button '+(gm?'disabled':'data-pack="vote" data-target="'+r.id+'" aria-pressed="'+mine+'"')+'>'+
      (mine?'✓ ':'')+esc(r.name)+' · '+r.count+'</button>';
  }
  h+='</div>';
  if(!gm)h+='<small>Puoi cambiare voto fino alla chiusura.</small>';
  if(v.reason)h+='<div role="status">'+(gm?'Chiusura bloccata. ':'')+esc(v.reason)+'</div>';
  else if(gm)h+='<button data-pack="close">Chiudi votazione</button> <span>'+esc(names.join(", ")||"Nessuna vittima")+'</span>';
  return wrap(h);
}
function bindPack(v,gm=false){
  if(!v)return;
  for(const grid of document.querySelectorAll(".pack-grid")){
    grid.scrollTop=packScroll.get(grid.dataset.night)||0;
    grid.onscroll=()=>packScroll.set(grid.dataset.night,grid.scrollTop);
  }
  document.querySelectorAll("[data-pack]").forEach(el=>el.onclick=async()=>{
    const op=el.dataset.pack,target=el.dataset.target;
    const b={op,day:v.day,deal:v.deal,version:v.version,n:v.n,target,selected:!v.mine.includes(target)};
    if(op==="limit"){
      b.limit=Number(prompt("Quante vittime sono consentite? Riducendo il limite si vota di nuovo.",v.n));
      if(!b.limit)return;
    }
    if(op==="reopen"&&!confirm("Riaprire la votazione? I voti restano modificabili. Dovrai confermare di nuovo il risultato prima dell’alba."))return;
    if(op==="close"&&!confirm("Chiudere la votazione? Bersagli: "+
      (v.winners.map(id=>v.rows.find(r=>r.id===id)?.name).join(", ")||"nessuno")+
      ". Protezioni e immunità saranno applicate all’alba."))return;
    el.disabled=true;
    try{
      const r=gm?await api("pack",b):await post("/api/pack",{token,...b});
      if(r.error)alert(r.error);
    }catch{alert("Connessione interrotta. Verifica lo stato del voto.");}
    finally{el.disabled=false;}
  });
}
