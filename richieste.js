// Le istruzioni e i suggerimenti di questo modulo sono riservati al GM.
const {BY,ROLES}=require("./public/roles");
const cards=require("./carte");
const roleNames=ROLES.map(r=>r.name).sort((a,b)=>a.localeCompare(b,"it"));
const field=(label,choices)=>({label,choices});
function appearance(p){
  const role=BY[p.roleId];
  if(!role)return "";
  if(role.seenGood || (p.roleId===61&&!p.state?.burnt))return "Buono";
  return ({buono:"Buono",cattivo:"Cattivo"})[role.fac]||"";
}
function summary(r){
  const mode=({vita:"Resurrezione",morte:"Pozione di morte",domanda:"Domanda",elimina:"Eliminazione"})[r.variant]||r.variant;
  const targets=[r.target&&r.targetName,r.target2&&r.target2name].filter(Boolean).join(" e ");
  return [r.role,mode,targets].filter(Boolean).join(" · ");
}
function review(g,r){
  const find=id=>g.players.find(p=>p.id===id);
  const a=find(r.pid),t=find(r.target),other=find(r.target2);
  const role=BY[r.roleId||a?.roleId];
  const fields=[],warnings=[],checks=[];
  const data={fields,warnings,checks,suggest:"",description:role?.desc||""};
  if(!role||!a||r.status!=="pending")return data;
  const id=role.id,night=r.when==="N",targets=[t,other].filter(Boolean);
  if(!night&&id===2&&r.variant==="elimina"&&(g.phase!=="arringa"||!g.arr?.done))data.block="La fase di eliminazione dell’Alchimista è terminata.";
  const current=g.reqs.filter(x=>x.day===g.day&&!x.applied&&x.when==="N");
  const approved=current.filter(x=>x.status==="approved");
  const {ap}=cards.prepare(g,approved);
  const from=(x,n)=>find(x.pid)?.roleId===n;
  const alive=n=>g.players.filter(p=>p.roleId===n&&p.alive&&!p.sat&&!p.state?.disabled);
  const protectedByLupa=p=>ap.some(x=>from(x,48)&&x.target===p.id);
  const seen=p=>{
    const value=appearance(p);
    if(!value||!protectedByLupa(p))return value;
    return value==="Buono"?"Cattivo":"Buono";
  };
  const reply=role.power?.reply;
  const vision=["vision","comparison","role"].includes(reply);
  if(night){
    if(ap.some(x=>x.eff==="sleep"))data.block="Morfeo ha annullato i poteri della notte.";
    else if(ap.some(x=>from(x,39)&&x.target===a.id))data.block="Bacco ha bloccato il potere di "+a.name+".";
    else if(g.leone===g.day&&cards.faction(a)==="cattivo")data.block="Il Leone blocca i poteri dei Cattivi questa notte.";
    if(vision&&targets.some(p=>BY[p.roleId]?.wolf&&p.alive)&&g.leone!==g.day){
      for(const lupa of alive(48)){
        if(ap.some(x=>from(x,39)&&x.target===lupa.id))continue;
        if(!approved.some(x=>x.pid===lupa.id)){
          const pending=current.find(x=>x.pid===lupa.id&&x.status==="pending");
          checks.push("Prima di rispondere, fai agire la Lupa ("+lupa.name+"). "+
            (pending?"La sua protezione è in attesa di conferma.":"Non ha ancora una protezione approvata.")+
            " Potrebbe falsare la visione.");
          if(pending)data.priority=pending.id;
        }
      }
      for(const p of targets)if(protectedByLupa(p))warnings.push("La Lupa protegge "+p.name+". L’informazione deve essere falsa.");
    }
    if(reply&&current.some(x=>x.status==="pending"&&(from(x,25)||from(x,39)&&x.target===a.id)))
      checks.push("Controlla prima la richiesta in attesa di Morfeo o Bacco. Può annullare questo potere.");
    if(vision&&current.some(x=>x.status==="pending"&&from(x,35)&&targets.some(p=>protectedByLupa(p)&&p.id===x.target)))
      checks.push("L’Agnello Nero potrebbe annullare la protezione della Lupa.");
    if(targets.some(p=>p.roleId===60&&p.alive))warnings.push("Visita a Medusa: controlla la possibile morte del visitatore nel piano notturno.");
    if(id===25&&approved.some(x=>x.answer))warnings.push("Sono già state inviate risposte private. Il sonno annulla le azioni, ma non può ritirare i messaggi.");
    if(id===39&&approved.some(x=>x.pid===t?.id&&x.answer))warnings.push("Il bersaglio ha già ricevuto una risposta. Avvisalo in privato del blocco.");
    if(id===35&&t&&protectedByLupa(t)&&approved.some(x=>x.answer&&[x.target,x.target2].includes(t.id)))warnings.push("Annullando la protezione cambi una visione già comunicata. Controlla la chat del GM.");
    if(id===33&&t?.roleId===11)warnings.push("Il Criceto Mannaro muore quando lo vede la Veggente.");
    if(id===33&&t?.roleId===65)warnings.push("La Zingara perderà il potere di visione.");
    if(id===48&&t&&approved.some(x=>[x.target,x.target2].includes(t.id)&&BY[find(x.pid)?.roleId]?.power?.reply))
      warnings.push("È già stata comunicata una risposta su questo Lupo. Verifica se va corretta nella chat privata.");
    if(id===69)for(const p of targets){
      const R=BY[p.roleId];
      if(p.sat||R?.fac==="satanista"||R?.wolf||R?.knows||R?.fac==="solitario"||p.roleId===24)warnings.push(p.name+" non è reclutabile.");
    }
    if(id===69&&other&&!ap.some(x=>x.eff==="double"&&x.target===a.id))warnings.push("Il secondo reclutamento richiede il raddoppio.");
  }
  if(reply==="vision"&&t){
    fields.push(field("Come appare "+t.name+"?",["Buono","Cattivo"]));
    if(id===14)warnings.push("È il Distorto. Dai una visione distorta senza rivelare la sua carta.");
    else data.suggest=seen(t);
  }else if(reply==="comparison"&&t&&other){
    fields.push(field("Come appaiono i due bersagli?",["Uguali","Diversi"]));
    const first=seen(t),second=seen(other);
    if(first&&second)data.suggest=first===second?"Uguali":"Diversi";
  }else if(reply==="role"&&t){
    const actual=BY[t.roleId]?.name;
    const masked=protectedByLupa(t);
    fields.push(field("Ruolo da comunicare",masked?roleNames.filter(name=>name!==actual):roleNames));
    if(!masked)data.suggest=actual||"";
    else warnings.push("Per il Sensitivo scegli un ruolo diverso da quello reale.");

  }else if(reply==="yesNo"){
    fields.push(field("Risposta del morto",["Sì","No"]));
  }else if(reply==="pair"&&r.variant==="domanda"){
    for(const p of targets)fields.push(field("Risposta di "+p.name,["Sì","No"]));
  }
  if(fields.length===1&&data.suggest)fields[0].expected=data.suggest;
  if(id===6&&t)data.announcement=t.name+" vince con la fazione "+cards.faction(t);
  if(id===18&&BY[t?.roleId]?.wolf)warnings.push("Il branco potrà scegliere due vittime. Conferma prima di chiudere la votazione.");
  if(id===10&&!r.note)warnings.push("Il messaggio del Corvo è vuoto.");
  if(vision&&!data.suggest&&id!==14)warnings.push("Controlla l’apparenza dei bersagli prima di rispondere.");
  return data;
}
function decide(g,r,b){
  const info=review(g,r);
  if(info.block)throw info.block;
  if(info.checks.length&&b.reviewed!==true)throw info.checks.join(" ");
  if(b.context!==undefined&&b.context!==context(info))throw "Le condizioni sono cambiate. Ricontrolla la richiesta.";
  const values=Array.isArray(b.answers)?b.answers:[b.answer];
  if(info.fields.length&&values.length!==info.fields.length)throw "Completa tutte le risposte richieste.";
  const answers=info.fields.map((f,i)=>{
    if(!f.choices.includes(values[i]))throw "Scegli una risposta valida per "+f.label+".";
    if(f.expected&&values[i]!==f.expected)throw "Risposta errata. Per questa richiesta la risposta corretta è “"+f.expected+"”.";
    return info.fields.length>1?f.label+": "+values[i]:values[i];
  });
  return info.announcement||answers.join(" · ");
}
function context(info){
  return JSON.stringify([info.fields.map(f=>f.label),info.suggest,info.checks,info.warnings,info.block,info.announcement]);
}
function gmView(g,r){
  const info=review(g,r);
  return {...r,...info,context:context(info),summary:summary(r)};
}
function receipt(r){
  const status=r.status==="approved"?"Richiesta approvata":"Richiesta rifiutata";
  return status+" · "+summary(r)+(r.answer?"\nRisposta del GM: "+r.answer:"");
}
module.exports={gmView,decide,receipt,summary,review};
