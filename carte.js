// Le anteprime non modificano mai la partita: gli aggiornamenti si applicano solo all'alba.
const {BY}=require("./public/roles");
const {wolf}=require("./branco");
const faction=p=>p.sat?"satanista":p.state?.faction||BY[p.roleId]?.fac;
const active=(p,id)=>p?.roleId===id&&!p.sat;
function prepare(g,requests){
  const who=id=>g.players.find(p=>p.id===id);
  const by=(r,id)=>active(who(r.pid),id);
  const notes=[],blocked=new Set(),pierced=new Set();
  const allowed=requests.filter(r=>{
    if(r.kind==="wolfkill")return true;
    const p=who(r.pid);
    if(!p||p.sat&&p.roleId!==69||p.state?.disabled)return false;
    return !(g.leone===g.day&&faction(p)==="cattivo");
  });
  for(const r of allowed)if(by(r,39))blocked.add(r.target);
  const usable=allowed.filter(r=>!blocked.has(r.pid));
  for(const r of usable)if(by(r,35))pierced.add(r.target);
  for(const id of blocked)notes.push("Bacco blocca "+who(id)?.name);
  const stop=usable.some(r=>by(r,53))||g.leone===g.day;
  if(stop)notes.push("Sbrano sospeso questa notte.");
  const ap=usable.filter(r=>!(stop&&r.kind==="wolfkill")&&
    !(pierced.has(r.target)&&(r.kind==="protect"||r.eff==="protect")));
  return {ap,notes};
}
function resolve(g,ap,pl){
  const who=id=>g.players.find(p=>p.id===id);
  const changes=pl.changes=[],safe=new Set();
  const set=(p,data)=>changes.push({id:p.id,data});
  const convert=(p,roleId)=>{
    changes.push({id:p.id,roleId});
    pl.notes.push(p.name+" diventa "+BY[roleId].name);
  };
  function kill(p,why){
    if(p?.alive&&!pl.deaths.some(d=>d.id===p.id))pl.deaths.push({id:p.id,name:p.name,why});
  }
  for(const r of ap){
    const p=who(r.pid),t=who(r.target);
    if(p&&r.kind==="power"){
      if(active(p,66)&&r.variant)set(p,{faction:r.variant});
      if(active(p,40)&&r.variant==="Furia")safe.add(p.id);
      if(active(p,40)&&r.variant==="Inferi"&&t&&!t.alive){
        set(p,{inferi:true});pl.revives.push({id:t.id,name:t.name,why:"Inferi",roleId:43});
      }
      if(active(p,55)&&r.coin){
        pl.notes.push("Barbone · "+(r.coin==="buono"?"testa":"croce")+" · "+(who(r.coinTarget)?.name||"nessun bersaglio"));
        kill(who(r.coinTarget),"moneta del Barbone");
      }
      if(active(p,61)&&r.variant==="Incendia"){
        for(const id of p.state?.targets||[])kill(who(id),"incendio");
        set(p,{targets:[],burnt:true});
      }
    }
    if(!t)continue;
    if(r.kind==="wolfkill"){
      if(!pl.bites?.includes(t.id))continue;
      if(active(t,67))convert(t,45);
      if(active(t,60))kill(who(g.poll?.medusa),"contrattacco di Medusa");
      if(active(t,35)&&!t.state?.redirect){
        safe.add(t.id);set(t,{redirect:true});
        pl.notes.push("Agnello Nero: il GM sceglie la vittima sostitutiva.");
      }
      continue;
    }
    if(!p)continue;
    if(active(t,60)&&p!==t&&!["medium"].includes(r.kind))kill(p,"visita a Medusa");
    if(r.kind==="seer"&&active(t,65)){set(t,{disabled:true});pl.notes.push(t.name+" perde la divinazione.");}
    if(r.kind!=="power")continue;
    switch(p.roleId){
      case 13:case 56:set(p,{link:t.id});break;
      case 27:if(wolf(t))kill(p,"visita a un Lupo");break;
      case 41:set(t,{silentUntil:g.day});pl.notes.push(t.name+" può solo grugnire. Il GM controlla la voce.");break;
      case 42:case 61:case 63:{
        const ids=[...new Set([...(p.state?.targets||[]),t.id])];
        set(p,{targets:ids});
        break;
      }
      case 48:pl.notes.push("Lupa: alterare le informazioni su "+t.name);break;
      case 52:case 54:if(wolf(t))convert(p,45);break;
      case 53:convert(t,45);break;
      case 57:set(p,{link:t.id});safe.add(p.id);safe.add(t.id);break;
    }
  }
  for(const p of g.players){
    if(p.sat)continue;
    if([60,66,68].includes(p.roleId))safe.add(p.id);
    if(active(p,47)&&!p.alive&&p.state?.returnNight===g.day&&!pl.revives.some(x=>x.id===p.id))
      pl.revives.push({id:p.id,name:p.name,why:"prima rinascita del Lupo Storpio"});
    if(g.apollo===g.day&&faction(p)==="buono")safe.add(p.id);
  }
  pl.deaths=pl.deaths.filter(d=>{
    const p=who(d.id);
    if(!p)return false;
    if(safe.has(d.id)){pl.notes.push(p.name+" è immune questa notte.");return false;}
    if(active(p,28)){
      const hits=(p.state?.hits||0)+(pl.hits?.[p.id]||1);
      set(p,{hits});pl.notes.push("Regina: "+hits+" tentativi.");
      if(hits<3)return false;
    }
    if(p.state?.extraLife){set(p,{extraLife:false});pl.notes.push(p.name+" usa la vita extra.");return false;}
    return true;
  });
  pl.revives=pl.revives.filter((x,i,a)=>a.findIndex(y=>y.id===x.id)===i);
  return pl;
}
function changeRole(g,p,id){
  if(!BY[id])throw "Ruolo non valido.";
  p.originalRole??=p.roleId;
  p.roleId=id;p.state={};p.extra="";p.sat=false;
  for(const r of g.reqs)if(r.pid===p.id&&r.status==="pending")r.status="refused";
}
function apply(g,pl){
  for(const c of pl.changes||[]){
    const p=g.players.find(x=>x.id===c.id);
    if(!p)continue;
    if(c.roleId)changeRole(g,p,c.roleId);
    else Object.assign(p.state??={},c.data);
  }
}
function died(g,q,add){
  if(q.sat&&q.roleId!==69)return;
  const state=q.state??={};
  if(q.roleId===47&&!state.spent){state.spent=true;state.returnNight=g.day+1;}
  if(q.roleId===20)g.leone=g.day+1;
  if(q.roleId===4)g.apollo=g.day+1;
  for(const p of g.players){
    if(p.sat||p.state?.link!==q.id)continue;
    if(p.roleId===13){
      delete p.state.link;
      if(p.alive)p.state.extraLife=true;
      else add("Devoto · "+p.name,"Rianima "+p.name+" per la morte di "+q.name,{op:"revive",target:p.id});
    }
    if(p.roleId===56&&p.alive)add("Camaleonte · "+p.name,"Assegna "+BY[q.roleId].name+" a "+p.name,{op:"inherit",target:p.id,roleId:q.roleId});
  }
  if(q.roleId===42)for(const p of g.players)
    if(p.alive&&state.targets?.includes(p.id))add("Cobra · "+p.name,"Elimina "+p.name+" per avvelenamento.",{op:"kill",target:p.id});
}
function hints(g){
  const a=g.players.filter(p=>p.alive&&p.roleId);
  const n=a.filter(wolf).reduce((s,p)=>s+(p.roleId===44?2:1),0);
  const b=a.filter(p=>faction(p)==="buono").reduce((s,p)=>s+(p.roleId===29?2:1),0);
  const c=a.filter(p=>faction(p)==="cattivo").length;
  const out=[];
  for(const p of a.filter(x=>!x.sat)){
    const match={
      15:a.length===2&&a.some(wolf),57:a.length===2&&a.some(x=>x.id===p.state?.link),
      58:true,59:b===c,60:a.every(x=>x===p||faction(x)==="buono"),
      63:a.every(x=>x===p||p.state?.targets?.includes(x.id)),64:a.length===1
    };
    if(match[p.roleId])out.push("Controlla "+BY[p.roleId].name+" ("+p.name+") prima di assegnare la vittoria.");
  }
  if(n&&n>=b)out.push("Lupi "+n+", Buoni "+b+". Verifica la parità e le eccezioni.");
  return out.join(" ");
}
module.exports={prepare,resolve,apply,died,changeRole,hints,faction};
