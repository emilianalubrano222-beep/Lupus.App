// Una scelta non inviata resta valida soltanto finché il contesto della risposta è lo stesso.
const replyDrafts=new Map(), deciding=new Set();
function reqCard(r){
  const pending=r.status==="pending";
  const draft=replyDrafts.get(r.id);
  const values=draft?.context===r.context?draft.values:[];
  const status={pending:"In attesa",approved:"Approvata",refused:"Rifiutata",replaced:"Sostituita"};
  const fields=r.fields.map((field,i)=>
    '<label>'+esc(field.label)+'<select data-answer="'+i+'"><option value="">Scegli una risposta…</option>'+
    field.choices.map(c=>'<option '+(c===values[i]?'selected':'')+'>'+esc(c)+'</option>').join("")+'</select></label>').join("");
  const message=(text,cls="sub")=>text?'<p class="'+cls+'">'+esc(text)+'</p>':"";
  const controls=pending?
    message(r.block,"rwarn")+r.checks.map(x=>message(x,"rwarn")).join("")+
    (r.priority?'<button data-priority="'+r.priority+'">Controlla la richiesta della Lupa</button>':"")+
    r.warnings.map(x=>message(x,"rwarn")).join("")+
    (r.block?"":message(r.announcement?"Annuncio pubblico · "+r.announcement:"")+
      message(r.suggest&&!r.checks.length?"Risposta corretta · "+r.suggest:"","rsuggest")+fields+
      (fields?'<p class="rwarn" role="alert" data-answer-error hidden></p>':""))+
    '<div class="row">'+(r.block?"":'<button class="pri" data-ok="'+r.id+'">'+(fields?"Conferma e rispondi":"Conferma")+'</button>')+
    '<button class="dng" data-no="'+r.id+'">Rifiuta</button></div>':
    message(r.answer?"Risposta · "+r.answer:"","rsuggest");
  return '<section class="box power-request" data-request="'+r.id+'">'+
    '<div class="row"><b>'+esc(r.name)+'</b><small>'+(r.when==="D"?"Giorno ":"Notte ")+(r.day+1)+' · '+esc(r.t)+' · '+status[r.status]+'</small></div>'+
    '<strong>'+esc(r.summary)+'</strong>'+message(r.real!==r.role?"Carta reale · "+r.real:"","rsuggest")+
    message(r.description)+message(r.note?"Messaggio · "+r.note:"","rnote")+controls+'</section>';
}
function wireRequests(){
  for(const id of replyDrafts.keys())if(!V.reqs.some(r=>r.id===id&&r.status==="pending"))replyDrafts.delete(id);
  document.querySelectorAll("[data-request]").forEach(box=>{
    const r=V.reqs.find(x=>x.id===box.dataset.request);
    if(!r||r.status!=="pending")return;
    const fields=[...box.querySelectorAll("[data-answer]")];
    const answers=()=>fields.map(s=>s.value);
    const validate=()=>{
      const wrong=fields.find((el,i)=>{
        const expected=r.fields[i].expected;
        return el.value&&expected&&el.value!==expected;
      });
      const error=box.querySelector("[data-answer-error]");
      if(error){
        error.hidden=!wrong;
        error.textContent=wrong?"Risposta errata. Seleziona “"+r.fields[Number(wrong.dataset.answer)].expected+"” prima di inviare.":"";
      }
      const ok=box.querySelector("[data-ok]");
      if(ok)ok.disabled=!!wrong||deciding.has(r.id);
      return !wrong;
    };
    for(const field of fields)field.onchange=()=>{
      replyDrafts.set(r.id,{context:r.context,values:answers()});
      validate();
    };
    const priority=box.querySelector("[data-priority]");
    if(priority)priority.onclick=()=>{
      rqSeen.add(r.id);tab="rich";render();
      document.querySelector('[data-request="'+r.priority+'"]')?.scrollIntoView({block:"center"});
    };
    const buttons=box.querySelectorAll("[data-ok],[data-no]");
    for(const btn of buttons){
      btn.disabled=deciding.has(r.id);
      btn.onclick=async()=>{
        if(deciding.has(r.id))return;
        const yes=!!btn.dataset.ok;
        if(yes&&!validate())return;
        const missing=fields.find(f=>!f.value);
        if(yes&&r.checks.length&&!confirm(r.checks.join("\n\n")+"\n\nVuoi rispondere adesso senza attendere? Premi Annulla per aspettare."))return;
        if(yes&&missing){missing.focus();return alert("Seleziona la risposta da comunicare al giocatore.");}
        deciding.add(r.id);buttons.forEach(b=>b.disabled=true);
        try{
          const result=await api("req",{rid:r.id,decision:yes?"approve":"refuse",answers:yes?answers():[],context:r.context,reviewed:yes&&!!r.checks.length});
          if(result.error)alert(result.error);
          else replyDrafts.delete(r.id);
        }catch{alert("Connessione interrotta. Verifica lo stato della richiesta prima di riprovare.");}
        finally{
          deciding.delete(r.id);
          document.querySelectorAll('[data-request="'+r.id+'"] button').forEach(b=>b.disabled=false);
        }
      };
    }
    validate();
  });
}

function nightPowers(plan,players){
  const actions=plan.powers||[];
  const line=(name,role,description,extra="")=>
    '<div class="night-power"><b>'+esc(name)+'</b> · '+esc(role)+extra+
    '<p class="sub">'+esc(description||"")+'</p></div>';
  const items=actions.map(a=>{
    const detail=[a.variant,a.targets.join(" e ")].filter(Boolean).join(" · ");
    return line(a.name,a.role,a.description,
      (detail?' → <strong>'+esc(detail)+'</strong>':'')+
      (a.blocked?'<div class="err">'+esc(a.blocked)+'</div>':'')+
      (a.note?'<div>Messaggio · '+esc(a.note)+'</div>':'')+
      (a.answer?'<div>Risposta · '+esc(a.answer)+'</div>':''));
  });
  const others=players.filter(p=>p.roleId&&!actions.some(a=>a.pid===p.id));
  const rest=others.map(p=>line(p.name,BY[p.roleId].name,p.sat?"Reclutato. Potere originale disattivato.":BY[p.roleId].desc));
  return (items.length?'<h3>Poteri confermati</h3>'+items.join(""):'')+
    (rest.length?'<details id="other-powers"><summary>Carte degli altri giocatori ('+rest.length+')</summary>'+rest.join("")+'</details>':'');
}
