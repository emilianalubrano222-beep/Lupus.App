// Solo pannello GM. Conserva la selezione durante gli aggiornamenti SSE.
let cardEditor=null;
function manageCards(){
  if(!V.rows.some(r=>r.roleId)||V.post)return "";
  const p=V.rows.find(r=>r.id===cardEditor?.id&&cardEditor.deal===V.dealId);
  let html='<div class="box"><h2>Gestisci carta</h2><select id="manage-player"><option value="">Scegli giocatore…</option>'+
    V.rows.filter(x=>x.roleId).map(x=>'<option value="'+x.id+'" '+(x===p?'selected':'')+'>'+esc(x.name)+' · '+esc(BY[x.roleId].name)+'</option>').join("")+'</select>';
  if(!p)return html+'</div>';
  const data=V.cardStates.find(r=>r.id===p.id),s=data.state;
  const name=id=>V.rows.find(x=>x.id===id)?.name||"—";
  const label=BY[data.original]?.name||BY[p.roleId].name;
  const details=["Carta iniziale: "+label, s.link&&"Legame: "+name(s.link),
    s.targets&&"Segnati: "+s.targets.map(name).join(", "),s.hits&&"Tentativi: "+s.hits,
    s.disabled&&"Potere disattivato",s.extraLife&&"Vita extra",s.burnt&&"Incendio effettuato",
    s.silentUntil===V.day&&"Può solo grugnire",s.doubleVote&&"Prossimo voto doppio",
    s.fenice===V.day&&"Fenice: scegli il nuovo ruolo e conferma la rinascita",
    s.returnNight===V.day&&"Rinascita prevista questa notte"].filter(Boolean);
  if(p.roleId===21&&p.alive&&!p.sat){
    const select=V.rows.filter(x=>x.alive&&x.id!==p.id).map(x=>'<option value="'+x.id+'">'+esc(x.name)+' · '+esc(BY[x.roleId].name)+'</option>').join("");
    html+='<label>Chi ha nominato Maddalena?<select id="nomina-source">'+select+'</select></label>'+
      '<label>Da trasformare se Buono, Lupo da eliminare se Cattivo<select id="nomina-target">'+select+'</select></label>'+
      '<button id="nomina">Applica nomina</button>';
  }
  return html+'<p>'+esc(BY[p.roleId].desc)+'</p><p class="sub">'+esc(details.join(" · "))+'</p>'+
    '<label>Carta attuale<select id="manage-role">'+ROLES.map(r=>'<option value="'+r.id+'" '+(r.id===cardEditor.roleId?'selected':'')+'>'+r.id+' · '+esc(r.name)+'</option>').join("")+'</select></label>'+
    '<label>Fazione di vittoria<select id="manage-faction">'+["","buono","cattivo","satanista","solitario"].map(f=>'<option value="'+f+'" '+(cardEditor.faction===f?'selected':'')+'>'+(f||"Come da carta")+'</option>').join("")+'</select></label>'+
    '<label>Note riservate al GM<input maxlength="400" id="manage-note" value="'+esc(cardEditor.memo)+'"></label>'+
    '<button class="pri" id="manage-save">Salva carta</button></div>';
}
function wireCards(){
  const choose=document.getElementById("manage-player");
  if(!choose)return;
  choose.onchange=()=>{
    const p=V.rows.find(r=>r.id===choose.value),s=V.cardStates.find(r=>r.id===choose.value)?.state;
    cardEditor=p?{id:p.id,deal:V.dealId,roleId:p.roleId,initial:p.roleId,memo:s.memo||"",faction:s.faction||""}:null;
    render();
  };
  if(!choose.value)return;
  const nomina=document.getElementById("nomina");
  if(nomina)nomina.onclick=()=>{
    if(confirm("Confermi le conseguenze della nomina?"))api("nomina",{pid:cardEditor.id,deal:cardEditor.deal,source:document.getElementById("nomina-source").value,target:document.getElementById("nomina-target").value});
  };
  document.getElementById("manage-note").oninput=e=>cardEditor.memo=e.target.value;
  document.getElementById("manage-role").onchange=e=>cardEditor.roleId=Number(e.target.value);
  document.getElementById("manage-faction").onchange=e=>cardEditor.faction=e.target.value;
  document.getElementById("manage-save").onclick=async()=>{
    if(cardEditor.roleId!==cardEditor.initial&&!confirm("Cambiare ruolo azzera effetti, legami e reclutamento del giocatore. Continuare?"))return;
    const r=await api("cardState",{...cardEditor,pid:cardEditor.id});
    if(!r.error){cardEditor=null;render();}
  };
}
