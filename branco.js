// Il voto è riservato a tutti i Lupi, anche morti. Il GM fissa il risultato prima dell'alba.
const {BY}=require("./public/roles");
const voter=p=>!!(BY[p?.roleId]?.wolf && !p.sat);
const wolf=p=>!!p?.alive && voter(p);
const prey=p=>!!(p?.alive && BY[p.roleId] && !BY[p.roleId].wolf);
const current=g=>g.poll?.day===g.day ? g.poll : null;
function limit(g) {
  const doubled=g.reqs.some(r=>r.day===g.day && r.status==="approved" && !r.applied &&
    r.eff==="double" && g.players.some(p=>wolf(p)&&p.id===r.target));
  const poll=current(g);
  if(poll?.closed)return poll.limit;
  const bonus=g.doubleNight===g.day||doubled;
  const available=g.players.filter(prey).length;
  return Math.min(Math.max(1,available),Math.max(poll?.limit||1,bonus?2:1));
}
function view(g,me,gm=false){
  if(g.phase!=="night"||g.post||(!gm&&!voter(me)))return null;
  const poll=current(g), wolves=g.players.filter(voter);
  if(!wolves.length&&!poll)return null;
  const n=limit(g), rows=g.players.filter(prey).map(({id,name})=>({id,name,count:0}));
  let voted=0;
  for(const p of wolves){
    const choices=(poll?.votes[p.id]||[]).filter(id=>rows.some(r=>r.id===id)).slice(0,n);
    if(choices.length)voted++;
    for(const id of choices)rows.find(r=>r.id===id).count++;
  }
  rows.sort((a,b)=>b.count-a.count);
  const tie=!!rows[n]?.count && rows[n].count===rows[n-1].count;
  // Solo la parità tra l'ultimo posto utile e il primo escluso è decisiva.
  const reason=tie ? "Parità sull’ultimo posto. Cambiate i voti prima di chiudere."
    : !rows[n-1]?.count ? (n===1?"Serve almeno un voto.":"Servono "+n+" bersagli distinti con almeno un voto ciascuno.") : "";
  const winners=reason?[]:rows.slice(0,n);
  return {day:g.day,deal:g.dealId,open:!!poll&&!poll.closed,closed:!!poll?.closed,
    n,voted,total:wolves.length,rows,tie,reason:poll?.closed?"":reason,mine:poll?.votes[me?.id]||[],
    winners:poll?.result??winners.map(r=>r.id),version:poll?.version||0,...poll?.snapshot};
}
function act(g,me,b,gm=false){
  const v=view(g,me,gm);
  if(!v||b.day!==g.day||b.deal!==g.dealId)throw "Votazione non disponibile.";
  if(v.closed){
    if(!gm||b.op!=="reopen")throw "Votazione già chiusa.";
    if(b.version!==v.version||b.n!==v.n)throw "Risultato cambiato. Aggiorna il pannello.";
    const poll=g.poll;
    poll.closed=false;
    delete poll.result;
    delete poll.snapshot;
    delete poll.medusa;
    poll.version++;
    return;
  }
  if(b.op==="open"&&!gm&&!v.open){
    if(!v.rows.length)throw "Nessun bersaglio disponibile.";
    g.poll={day:g.day,votes:{},version:1};return;
  }
  if(!v.open)throw "Votazione non aperta.";
  const poll=g.poll;
  if(gm){
    if(b.version!==poll.version||b.n!==v.n)throw "Voti cambiati. Ricontrolla il risultato.";
    if(b.op==="limit"&&Number.isInteger(b.limit)&&b.limit>=1&&b.limit<=20){
      if(b.limit>v.rows.length)throw "Non ci sono abbastanza bersagli vivi.";
      if(b.limit<limit({...g,poll:{...poll,limit:1}}))throw "Questa notte servono due bersagli.";
      if(b.limit<v.n)poll.votes={};
      poll.limit=b.limit;
    }else if(b.op==="close"){
      if(v.reason)throw "Impossibile chiudere la votazione. "+v.reason;
      poll.closed=true;poll.result=v.winners;poll.limit=v.n;
      poll.snapshot={rows:v.rows,tie:v.tie,voted:v.voted,total:v.total};
    }else throw "Comando del GM non valido.";
  }else{
    if(b.op!=="vote"||!v.rows.some(r=>r.id===b.target))throw "Puoi indicare solo un vivo fuori dal branco.";
    const ids=new Set(v.mine.filter(id=>v.rows.some(r=>r.id===id)));
    if(!b.selected)ids.delete(b.target);
    else {
      if(v.n===1)ids.clear();
      ids.add(b.target);
      if(ids.size>v.n)throw "Togli prima una preferenza.";
    }
    poll.votes[me.id]=[...ids];
  }
  poll.version++;
}
function attacks(g){
  const poll=current(g);
  return (poll?.result||[]).filter(id=>g.players.some(p=>p.id===id&&prey(p)))
    .map(target=>({kind:"wolfkill",target,day:g.day,name:"Branco"}));
}
module.exports={act,view,attacks,current,wolf,prey};
