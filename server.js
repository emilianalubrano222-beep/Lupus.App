// Lupus in Tabula online — server senza dipendenze (versione 0.2). Avvio: node server.js
const http=require("http"),fs=require("fs"),path=require("path"),crypto=require("crypto"),os=require("os");
const cards=require("./carte");
const pack=require("./branco");
const {ROLES,BY}=require("./public/roles.js");
const PORT=+process.env.PORT||3000, PUB=path.join(__dirname,"public"), SAVE=path.join(__dirname,"stato.json");
const PIN=process.env.PIN||String(1000+crypto.randomInt(9000));
const rnd=n=>crypto.randomInt(n), shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=rnd(i+1);[a[i],a[j]]=[a[j],a[i]]}return a};
const uid=()=>crypto.randomBytes(8).toString("hex");
const now=()=>{const d=new Date();return String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0")};

const fresh=()=>({phase:"lobby",lnight:true,day:0,corvi:0,sirena:0,siglaOn:false,siglaId:"lxBEsEJpiL0",nSus:2,dealId:0,players:[],specs:[],log:[],ann:[],vote:null,reqs:[],board:null,
  chat:{pub:[],off:[],wolves:[],sat:[],ghost:[],spec:[],gm:{}}});
let G=fresh();
try{G=Object.assign(G,JSON.parse(fs.readFileSync(SAVE,"utf8")))}catch(e){}
// ===== Archivio permanente su Supabase (tabella kv). Le chiavi stanno solo nelle variabili di Render. =====
const SBU=(process.env.SUPABASE_URL||"").trim().replace(/\/rest\/v1\/?$/,"").replace(/\/+$/,""), SBK=(process.env.SUPABASE_KEY||"").trim();
const SB=!!(SBU&&SBK);
const sbH=()=>{const h={apikey:SBK,"Content-Type":"application/json"};if(!SBK.startsWith("sb_"))h.Authorization="Bearer "+SBK;return h};
async function sbGet(key){const r=await fetch(SBU+"/rest/v1/kv?select=value&key=eq."+encodeURIComponent(key),{headers:sbH()});
  if(!r.ok)throw new Error("Supabase "+r.status+" "+(await r.text()).slice(0,200));const j=await r.json();return j[0]?j[0].value:null}
async function sbPut(key,value){const r=await fetch(SBU+"/rest/v1/kv?on_conflict=key",{method:"POST",headers:Object.assign(sbH(),{Prefer:"resolution=merge-duplicates,return=minimal"}),
  body:JSON.stringify([{key,value,updated_at:new Date().toISOString()}])});if(!r.ok)throw new Error("Supabase "+r.status+" "+(await r.text()).slice(0,200))}
const sbT={};let sbReady=false;
const sbLater=(key,get,ms)=>{if(!SB||!sbReady)return;clearTimeout(sbT[key]);sbT[key]=setTimeout(()=>sbPut(key,get()).catch(e=>console.error("  Salvataggio "+key+" non riuscito:",e.message)),ms)};
const save=()=>{try{fs.writeFileSync(SAVE,JSON.stringify(G))}catch(e){};sbLater("stato",()=>G,3000)};

// ===== Account dei giocatori: nome unico + PIN, progressi salvati (file accounts.json; più avanti Supabase) =====
const ACCF=path.join(__dirname,"accounts.json");
let A={accs:{},toks:{}};try{A=Object.assign(A,JSON.parse(fs.readFileSync(ACCF,"utf8")))}catch(e){}
const saveA=()=>{try{fs.writeFileSync(ACCF,JSON.stringify(A))}catch(e){};sbLater("accounts",()=>A,1000)};
async function boot(){if(!SB){console.log("  Supabase non configurato: i profili restano solo su questo server.");return}
  try{const a=await sbGet("accounts");if(a)A=Object.assign({accs:{},toks:{}},a);
    const g=await sbGet("stato");if(g)G=Object.assign(fresh(),g);
    sbReady=true;console.log("  Supabase collegato: "+Object.keys(A.accs).length+" profili caricati.");
    if(!a)saveA()}
  catch(e){console.error("  Supabase non raggiungibile, uso i file locali:",e.message);sbReady=true}}
const flushSB=()=>{if(!SB||!sbReady)return Promise.resolve();return Promise.all([sbPut("accounts",A),sbPut("stato",G)]).catch(()=>{})};
process.on("SIGTERM",()=>{flushSB().finally(()=>process.exit(0))});
const GIFTS={rosa:{n:"Rosa",c:10,xp:5},candela:{n:"Candela",c:25,xp:5},calice:{n:"Calice",c:40,xp:10},luna:{n:"Luna piena",c:100,xp:20},rombo:{n:"Rombo d'oro",c:150,xp:30},zanna:{n:"Zanna",c:300,xp:50}};
const pinHash=(pin,salt)=>crypto.scryptSync(String(pin),salt,32).toString("hex");
const lvlOf=xp=>1+Math.floor((xp||0)/100);
const accByTok=t=>{const k=t&&A.toks[t];return k?A.accs[k]:null};
const accOf=p=>p&&p.acc?A.accs[p.acc]:null;
const frs=a=>a.friends||(a.friends=[]);
const cashback=cost=>{const lucky=Math.random()<.05;return{lucky,cb:lucky?cost*2:Math.max(1,Math.round(cost*(.1+Math.random()*.2)))}};
const newAcc=(name,pin,color,photo)=>{const salt=uid();return{name,salt,pin:pinHash(pin,salt),color,photo,created:Date.now(),xp:0,coins:500,games:0,wins:0,losses:0,byRole:{},byFac:{},recent:[],gifts:{},giftsSent:0}};
const pubAcc=a=>a&&{name:a.name,color:a.color,photo:a.photo,lvl:lvlOf(a.xp),xp:a.xp%100,games:a.games,wins:a.wins,losses:a.losses,byRole:a.byRole,byFac:a.byFac,recent:a.recent.slice(0,8),gifts:a.gifts};
const meAcc=a=>a&&Object.assign(pubAcc(a),{coins:a.coins});
const issue=a=>{const t=uid()+uid();A.toks[t]=a.name.toLowerCase();return t};
function gmAcc(){const k=G.gmp&&G.gmp.acc;return k?A.accs[k]||null:null}
function endGame(winFac,mvpId,winners){const res=[];
  for(const p of G.players){const a=accOf(p);if(!a||!p.roleId)continue;const R=BY[p.roleId];const fac=cards.faction(p);
    const won=winners.includes(p.id);
    a.games++;if(won)a.wins++;else a.losses++;
    const br=a.byRole[p.roleId]=a.byRole[p.roleId]||{g:0,w:0};br.g++;if(won)br.w++;
    const bf=a.byFac[fac]=a.byFac[fac]||{g:0,w:0};bf.g++;if(won)bf.w++;
    let xp=15+(won?50:0)+(p.alive?10:0),co=20+(won?50:0)+(p.alive?15:0);if(mvpId===p.id){xp+=30;co+=30}
    a.xp+=xp;a.coins+=co;a.recent.unshift({won,roleId:p.roleId,fac,d:new Date().toISOString().slice(0,10),mvp:mvpId===p.id});a.recent=a.recent.slice(0,20);res.push(p.name)}
  saveA();return res}
const clients=new Set(),voice=new Set(),micOff=new Set();
// ===== Admin (fino a 3) e stanza dopo la partita =====
function inPlay(){const c={};for(const p of G.players)if(p.roleId)c[p.roleId]=(c[p.roleId]||0)+1;const o={buono:0,cattivo:1,solitario:2,variabile:3};return Object.entries(c).map(([id,n])=>({id:+id||id,n})).sort((a,b)=>((o[(BY[a.id]||{}).fac]??9)-(o[(BY[b.id]||{}).fac]??9))||String((BY[a.id]||{}).name).localeCompare(String((BY[b.id]||{}).name)))}
function shownCards(){const all=inPlay();return (G.cshow||[]).map(id=>all.find(c=>String(c.id)===String(id))).filter(Boolean)}
function postRoles(){return G.players.filter(p=>p.roleId).map(p=>{const R=BY[p.roleId];return{id:p.id,name:p.name,role:R?R.name:"?",fac:cards.faction(p)}})}
function closeRoom(why){const keep=G.players.map(p=>({id:p.id,token:p.token,name:p.name,alive:true,roleId:null,sat:false,extra:"",color:p.color,photo:p.photo,acc:p.acc}));
  const sp=G.specs,gmp=G.gmp;G=fresh();G.players=keep;G.specs=sp;G.gmp=gmp;
  log("Stanza chiusa"+(why?" ("+why+")":"")+": si torna alla sala d'attesa");G.ann.unshift({t:now(),text:"La stanza è stata chiusa: si torna alla sala d'attesa."})}
let postEmpty=0;
setInterval(()=>{if(!G.post)return postEmpty=0;if(clients.size>0){postEmpty=0;return}postEmpty+=15;if(postEmpty>=120){postEmpty=0;closeRoom("sono usciti tutti");save()}},15000);
const log=t=>{G.log.unshift(now()+" "+t);G.log=G.log.slice(0,200)};
const isOn=t=>[...clients].some(c=>c.token===t);
const PASSIVE={1:"Agnello eliminato. Se è stato sbranato fa risorgere 3 Buoni in 3 turni diversi; se è stato linciato fa risorgere 2 Cattivi in 2 turni.",
 4:"Apollo eliminato. La morte va annunciata: quella notte nessun Buono può morire. Riporta in vita 2 Buoni a caso tra i morti.",
 16:"Fenice eliminata. Se è stata mandata al rogo risorge il giorno dopo con uno tra 3 ruoli Buoni dichiarati dal GM.",
 17:"Gatto Nero eliminato. Se sbranato porta con sé un Cattivo, se linciato porta con sé un Buono.",
 20:"Leone eliminato. Blocca tutti i poteri dei Cattivi la notte successiva.",
 21:"Maddalena eliminata. Se linciata genera un Lupo (vedi la carta per chi la nomina).",
 47:"Lupo Storpio eliminato. La prima volta che viene eliminato rinasce la notte successiva.",
 68:"Satana eliminato. Se è stato eliminato di giorno muoiono tutti i Satanisti: scegli «Muoiono tutti i Satanisti»."};
function onDeath(q,cause){if(!q.roleId)return;G.pend=G.pend||[];const add=(title,text,details={})=>{if(!G.pend.some(x=>x.pid===q.id&&x.title===title&&x.s===(G.sirena||0)&&!x.done))G.pend.push({id:uid(),pid:q.id,title,text,...details,s:G.sirena||0,done:false,t:now()})};
  q.state??={};q.state.cause=cause||"GM";
  cards.died(G,q,add);if(q.sat)return;
  if(isWolf(q)){
    for(const x of G.players.filter(x=>x.alive&&x.roleId===51))add("Minotauro · "+x.name,"La prossima notte "+x.name+" sceglie la vittima. Coordina la votazione del branco.");
  }
  if(q.roleId===1||q.roleId===17){
    const bite=cause==="sbranato dai Lupi",fire=cause==="rogo";
    if(bite||fire){
      const revive=q.roleId===1;
      const fac=(bite===revive)?"buono":"cattivo";
      const times=revive?(bite?3:2):1;
      for(let i=0;i<times;i++){
        const title=BY[q.roleId].name+" · "+q.name+" · "+(i+1)+"/"+times;
        add(title,(revive?"Rianima":"Elimina")+" un "+fac+".");
        const e=G.pend.find(x=>x.title===title&&!x.done);
        Object.assign(e,{op:revive?"revive":"kill",fac,due:G.day+i});
      }
      return;
    }
  }
  if(q.roleId===4){
    const pool=shuffle(G.players.filter(x=>x!==q&&!x.alive&&cards.faction(x)==="buono"));
    for(const x of pool.slice(0,2))add("Apollo · "+x.name,"Rianima "+x.name+" (sorteggio fra i Buoni).",{op:"revive",target:x.id});
  }
  if(q.roleId===16&&cause==="rogo")add("Fenice · "+q.name,"Il GM dichiara tre ruoli Buoni. Scegli il ruolo da Giocatori e conferma la rinascita.",{op:"revive",target:q.id,due:G.day+1});
  if(q.roleId===21&&cause==="rogo")add("Maddalena · "+q.name,"Scegli un vivo da trasformare in Lupo.",{op:"wolf"});
  if(PASSIVE[q.roleId]&&![4,16,21,47,68].includes(q.roleId))add(BY[q.roleId].name+" ("+q.name+")",PASSIVE[q.roleId]);
  if(cards.faction(q)==="cattivo"&&G.players.some(x=>x.alive&&!x.sat&&x.roleId===36&&x.id!==q.id)){
    const pool=G.players.filter(p=>p.alive&&cards.faction(p)==="buono"&&!G.pend.some(e=>!e.done&&e.target===p.id&&e.op==="kill"));
    if(pool.length){const x=pool[rnd(pool.length)];add("Ares · "+q.name,"Elimina "+x.name+" (sorteggio fra i Buoni).",{op:"kill",target:x.id})}
  }
}
function setAlive(q,v,cause){if(q.alive===v)return;q.alive=v; if(!v&&isWolf(q)){const left=G.players.filter(pack.wolf);if(left.length===1&&left[0].roleId===46)G.doubleNight=G.day+1;}if(v)q.revivedAt=G.sirena||0;else{q.diedAt=G.sirena||0;onDeath(q,cause)}}
const P=id=>G.players.find(p=>p.id===id);
const isWolf=p=>!!p.roleId&&BY[p.roleId].wolf;
const isSat=p=>!!p.roleId&&(p.sat||BY[p.roleId].fac==="satanista");
const shownId=p=>p.roleId===14?33:p.roleId===67?9:p.roleId; // il Distorto crede di essere la Veggente

function companions(p){
  const R=BY[p.roleId],others=f=>G.players.filter(x=>x!==p&&f(x)).map(x=>x.name),out=[];
  if(p.roleId===14)return out;
  if(R.wolf){const w=others(isWolf);out.push(w.length?"Gli altri Lupi: "+w.join(", "):"Sei l'unico Lupo.")}
  if(R.knows){const w=others(isWolf);out.push("I Lupi sono: "+(w.join(", ")||"nessuno"))}
  if(isSat(p)){const s=others(isSat);out.push(s.length?"Gli altri Satanisti: "+s.join(", "):"Sei l'unico Satanista.")}
  return out;
}

// ---- chat: chi può leggere / scrivere ----
// Regole: pubblica solo di giorno (vivi); GM con ogni giocatore sempre; Lupi tra Lupi; Satanisti tra Satanisti;
// Fantasmi tra Fantasmi; spettatori tra spettatori. Nessuna chat privata tra giocatori.
function chansFor(c){
  const out=[];G.chat.off=G.chat.off||[];
  const lobby=G.phase==="lobby"||!!G.post;
  const dayOpen=G.phase==="day"||G.phase==="arringa"||G.phase==="vote"; // durante i corvi (silenzio) la pubblica è chiusa
  if(c.gm){
    out.push({id:"pub",label:"Pubblica",tag:lobby?"Aperta a tutti":"GM scrive sempre",w:true,msgs:G.chat.pub});
    out.push({id:"wolves",label:"Lupi",tag:"Solo Lupi",w:true,msgs:G.chat.wolves});
    out.push({id:"sat",label:"Satanisti",tag:"Solo Satanisti",w:true,msgs:G.chat.sat});
    out.push({id:"ghost",label:"Fantasmi",tag:"Solo Fantasmi",w:true,msgs:G.chat.ghost});
    out.push({id:"spec",label:"Spettatori",tag:"Solo spettatori",w:true,msgs:G.chat.spec});
    return out;
  }
  const sp=G.specs.find(s=>s.token===c.token);
  if(sp){
    out.push({id:"pub",label:"Pubblica",tag:lobby?"Aperta a tutti":"Sola lettura",w:lobby,msgs:G.chat.pub});
    out.push({id:"spec",label:"Spettatori",tag:"Solo spettatori",w:true,msgs:G.chat.spec});
    return out;
  }
  const me=G.players.find(p=>p.token===c.token);if(!me)return out;
  out.push({id:"pub",label:"Pubblica",tag:lobby?"Aperta a tutti":dayOpen?"Aperta":"Solo di giorno",w:lobby||(me.alive&&dayOpen),msgs:G.chat.pub});
  out.push({id:"gm",label:"Scrivi al GM",tag:"Sempre aperta",w:true,msgs:G.chat.gm[me.id]||[]});
  if(isWolf(me))out.push({id:"wolves",label:"Lupi",tag:"Solo Lupi",w:me.alive,msgs:G.chat.wolves});
  if(isSat(me))out.push({id:"sat",label:"Satanisti",tag:"Solo Satanisti",w:me.alive,msgs:G.chat.sat});
  if(!me.alive)out.push({id:"ghost",label:"Fantasmi",tag:"Solo Fantasmi",w:true,msgs:G.chat.ghost});
  return out;
}
const slim=ch=>ch.map(c=>({id:c.id,label:c.label,tag:c.tag,w:c.w,msgs:c.msgs.slice(-60)}));
const cleanCol=c=>/^#[0-9a-fA-F]{6}$/.test(c||"")?c:null,cleanPh=x=>typeof x==="string"&&x.length<14000&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(x)?x:null;
const VER=process.env.RENDER_GIT_COMMIT||String(Date.now());
const ROOM="LupusInTabula-"+require("crypto").randomBytes(5).toString("hex");
const cid=c=>c.gm?"gm":((who(c.token)||spec(c.token)||{}).id||null);
const pub=p=>{const a=accOf(p);return{id:p.id,name:p.name,alive:p.alive,online:isOn(p.token),color:p.color||null,photo:p.photo||null,lvl:a?lvlOf(a.xp):null,acc:!!a}};

function voteView(c,me){
  const v=G.vote;if(!v)return null;
  const elig=G.players.filter(p=>v.stage===2?!(v.suspects||[]).includes(p.id):p.alive);
  const t=tally(),counts={};t.forEach(x=>{counts[x.target]=x.voters.length});
  const o={stage:v.stage,open:v.open,suspects:v.suspects||null,voted:Object.keys(v.cast).length,total:elig.length,mine:me?(v.cast[me.id]||null):null,counts,
    can:!!me&&v.open&&(v.order?v.order[v.turn]===me.id:(v.stage===2?false:me.alive))};
  if(v.order&&v.open){const cur=P(v.order[v.turn]);o.turnName=cur?cur.name:null;o.turnDead=cur?!cur.alive:false;o.done=v.turn;o.turnId=cur?cur.id:null}
  if(!v.open&&v.result)o.result=v.result;
  return o;
}
function voiceState(){const o={},ph=G.phase,vm=G.vmute||{};
  for(const p of G.players){if(!voice.has(p.id))continue;
    if(vm[p.id])o[p.id]={m:2,w:vm[p.id].why||"",t:vm[p.id].t,by:"Game Master"};
    else if(G.vote&&G.vote.open&&G.vote.order){const cur=G.vote.order[G.vote.turn];o[p.id]=cur===p.id?{m:micOff.has(p.id)?1:0,w:"È il tuo turno",turn:1}:{m:3,w:"Voto: parla solo chi ha il turno"}}
    else if(ph==="arringa"&&G.arr&&!G.arr.done){const cur=G.arr.order[G.arr.turn];o[p.id]=cur===p.id?{m:micOff.has(p.id)?1:0,w:"Tocca a te: arringa",turn:1}:{m:3,w:"Arringa: parla solo chi ha il turno"}}
    else if(micOff.has(p.id))o[p.id]={m:1};
    else if(!p.alive)o[p.id]={m:3,w:"Fantasma: parla solo nel voto"};
    else if(!["lobby","day","arringa"].includes(ph))o[p.id]={m:3,w:ph==="night"?"È notte":"Silenzio in corso"};
    else o[p.id]={m:0}}
  if(voice.has("gm"))o.gm={m:micOff.has("gm")?1:0};
  return o}
function viewFor(c){
  const base={arr:G.arr?{ids:G.arr.order,turn:G.arr.turn,done:!!G.arr.done,cur:G.arr.order[G.arr.turn]||null}:null,gmp:G.gmp||null,voice:[...voice],vs:voiceState(),room:ROOM,phase:G.phase,lnight:G.phase==="lobby"&&G.lnight!==false,corvi:G.corvi||0,sirena:G.sirena||0,sigla:G.siglaOn?G.siglaId:null,nSus:G.nSus||2,day:G.day,dealId:G.dealId,players:G.players.map(pub),specs:G.specs.map(s=>({id:s.id,name:s.name,online:isOn(s.token),color:s.color||null,photo:s.photo||null})),
    ver:VER,post:G.post||null,storia:!!G.storia,cards:G.players.some(p=>p.roleId)&&!G.post?shownCards():null,ann:G.ann.slice(0,30),board:G.board,fx:(G.fx||[]).slice(-5),chans:slim(chansFor(c))};
  if(c.gm){
    return Object.assign(base,{gm:true,cardStates:G.players.map(p=>({id:p.id,original:p.originalRole,state:p.state||{}})),poll:pack.view(G,null,true),pin:PIN,rows:G.players.map(p=>({id:p.id,name:p.name,alive:p.alive,photo:p.photo||null,online:isOn(p.token),roleId:p.roleId||null,sat:!!p.sat,extra:p.extra||"",lvl:accOf(p)?lvlOf(accOf(p).xp):null,acc:!!accOf(p),coins:accOf(p)?accOf(p).coins:null})),gmCoins:(gmAcc()||{}).coins||0,gmGifts:(gmAcc()||{}).gifts||{},accs:Object.values(A.accs).map(a=>({name:a.name,lvl:lvlOf(a.xp),games:a.games,wins:a.wins,last:a.last||null,pinReset:!!a.pinReset})),
      dawnPend:G.dawnPend||[],allCards:G.players.some(p=>p.roleId)&&!G.post?inPlay():null,gmThreads:Object.fromEntries(Object.entries(G.chat.gm).map(([k,v])=>[k,v.slice(-60)])),
      reqs:G.reqs.slice(-60),plan:nightPlan(),pend:(G.pend||[]).filter(x=>!x.done&&(!x.due||x.due<=G.day)),win:[winHint(),cards.hints(G)].filter(Boolean).join(" "),log:G.log.slice(0,60),vote:G.vote?Object.assign(voteView(c,null),{tally:tally()}):null});
  }
  const sp=G.specs.find(s=>s.token===c.token);
  if(sp)return Object.assign(base,{me:{id:sp.id,name:sp.name,spec:true},vote:voteView(c,null)});
  const me=G.players.find(p=>p.token===c.token);
  if(!me)return Object.assign(base,{me:null});
  base.me={id:me.id,name:me.name,alive:me.alive,roleId:me.roleId?shownId(me):null,companions:me.roleId?companions(me):[],extra:me.extra||"",pw:me.roleId?pwOf(me):null};
  base.poll=pack.view(G,me);
  base.reqs=G.reqs.filter(r=>r.pid===me.id).slice(-10).map(({id,day,status,targetName,target2name,answer})=>({id,day,status,targetName,target2name,answer}));
  base.vote=voteView(c,me);
  return base;
}
function tally(){const v=G.vote;if(!v)return[];const t={};for(const[voter,x]of Object.entries(v.cast)){(t[x]=t[x]||[]).push(voter);if(P(voter)?.state?.voteId===v.id&&v.id)t[x].push(voter)}
  return Object.entries(t).map(([target,vs])=>({target,name:(P(target)||{}).name,voters:vs.map(i=>(P(i)||{}).name)})).sort((a,b)=>b.voters.length-a.voters.length)}
function arringaNext(){if(!G.arr||G.arr.done)throw "Nessuna arringa in corso.";G.arr.turn++;if(G.arr.turn>=G.arr.order.length){G.arr.done=true;G.ann.unshift({t:now(),text:"Le arringhe sono finite. Ora si vota."})}}
function push(){for(const c of [...clients]){let d;try{d=JSON.stringify(viewFor(c))}catch(e){console.error("[push] viewFor ha fallito per",c.gm?"GM":"client",e&&e.stack||e);continue}
    try{c.res.write("data:"+d+"\n\n")}catch(e){clients.delete(c)}}}
const changed=()=>{save();push()};

// ---- distribuzione ruoli ----
function deal(counts,fill,fixed){
  const ps=G.players;if(!ps.length)throw "Nessun giocatore.";
  let deck=[];for(const[id,n]of Object.entries(counts||{}))for(let i=0;i<n;i++)if(BY[id])deck.push(+id);
  const fx=[];for(const[pid,rid]of Object.entries(fixed||{})){const q=ps.find(x=>x.id===pid);if(q&&BY[rid])fx.push([q,+rid])}
  const pinned=new Set(fx.map(x=>x[0].id));
  fx.forEach(([q,rid])=>{const k=deck.indexOf(rid);if(k>=0)deck.splice(k,1)});
  const free=ps.filter(x=>!pinned.has(x.id));
  if(fill)while(deck.length<free.length)deck.push(9);
  if(deck.length<free.length)throw `Mazzo troppo corto: ${deck.length+fx.length} carte per ${ps.length} giocatori.`;
  deck=shuffle(deck);
  if(deck.length>free.length){let pick=deck.slice(0,free.length),rest=deck.slice(free.length);
    if(!pick.some(id=>BY[id].wolf)&&!fx.some(x=>BY[x[1]].wolf)){const wi=rest.findIndex(id=>BY[id].wolf);if(wi>=0){const bi=pick.findIndex(id=>BY[id].fac==="buono");const k=bi>=0?bi:0;[pick[k],rest[wi]]=[rest[wi],pick[k]]}}
    deck=shuffle(pick)}
  fx.forEach(([q,rid])=>{q.roleId=rid});
  free.forEach((p,i)=>{p.roleId=deck[i]});
  ps.forEach(p=>{p.originalRole=p.roleId;p.state={};delete p.soulDue;delete p.diedAt;delete p.revivedAt;p.alive=true;p.sat=false;p.extra="";
  });
  const all=ps.map(p=>p.roleId);deck=all;
  const cnt={};deck.forEach(id=>cnt[id]=(cnt[id]||0)+1);
  G.leone=null;G.apollo=null;G.poll=null;G.doubleNight=null;G.pend=[];G.dawnPend=[];G.arr=null;G.dealId++;G.corvi=(G.corvi||0)+1;G.phase="night";G.day=0;G.vote=null;G.reqs=[];G.ann=[];
  G.chat={pub:[],off:[],wolves:[],sat:[],ghost:[],spec:G.chat.spec,gm:{}};
  G.boardDraft=Object.entries(cnt).map(([id,n])=>({id:+id,n})).sort((a,b)=>a.id-b.id);
  G.board={t:now(),roles:G.boardDraft,total:ps.length};
  log("Ruoli distribuiti a "+ps.length+" giocatori");
}

function satanaFall(q){if(!q||q.roleId!==68)return;const v=G.players.filter(x=>x.alive&&isSat(x));v.forEach(x=>setAlive(x,false));
  if(v.length)G.ann.unshift({t:now(),text:"Satana è stato eliminato di giorno: muoiono tutti i Satanisti ("+v.map(x=>x.name).join(", ")+")."});log("Caduta di Satana: "+v.map(x=>x.name).join(", "))}
function closeVote(){const v=G.vote;if(!v||!v.open)throw "Nessuna votazione aperta.";v.open=false;const t=tally();
  if(v.stage===1){const top=t.map(x=>x.voters.length);const N=G.nSus||2,lim=top[N-1]!==undefined?top[N-1]:0;
    v.next=t.filter(x=>x.voters.length>=lim&&x.voters.length>0).map(x=>x.target);v.result={suspects:v.next.map(i=>(P(i)||{}).name)};
    G.phase="arringa";G.arr={order:[...v.next],turn:0,done:!v.next.length};G.ann.unshift({t:now(),text:"Vanno in arringa: "+v.result.suspects.join(", ")+". Ora le arringhe."})}
  else{const win=t[0],tie=!win||(t[1]&&t[1].voters.length===win.voters.length);
    v.result={winner:tie?null:win.target,name:tie?null:win.name,tie:!!tie};
    if(!tie){const q=P(win.target);if(q){
      for(const sage of G.players.filter(x=>x.roleId===29&&x.state?.voteId&&x.state.voteId===v.id&&v.cast[x.id]===q.id)){
        G.pend??=[];if(cards.faction(q)==="cattivo")G.pend.push({id:uid(),pid:sage.id,title:"Saggio Pazzo · "+sage.name,text:"Comunica in privato a "+sage.name+" il ruolo di un Buono.",done:false});
        else if(cards.faction(q)==="buono")sage.state.disabled=true;
      }
      if(!q.sat&&q.roleId===16){q.state??={};q.state.fenice=G.day+1;}if(q.roleId===38)G.doubleNight=G.day+1;setAlive(q,false,"rogo");satanaFall(q)}}G.phase="day";
    G.ann.unshift({t:now(),text:tie?"Parità: nessuno viene eliminato.":win.name+" è il più votato ed è eliminato. Passa tra i morti."})}
  log("Votazione chiusa")}

// ---- poteri automatici (il GM conferma sempre) ----
function seenAs(p){if(p.roleId===61&&!p.state?.burnt)return "Buono";const R=BY[p.roleId];if(!R)return"";if(R.seenGood)return"Buono";
  if(R.fac==="buono")return"Buono";if(R.fac==="cattivo")return"Cattivo";return""} // solitari/satanisti non codificati: decide il GM
const EFL={none:"Solo risposta",kill:"Elimina il bersaglio",revive:"Rianima il bersaglio",sac:"Chi usa il potere muore e rianima il bersaglio",killself:"Elimina il bersaglio e muore anche chi usa il potere",
  sat:"Recluta il bersaglio come Satanista",judge:"Elimina il bersaglio solo se è Satanista",mark:"Segna il bersaglio (nota visibile al GM)",msg:"Recapita il messaggio anonimo al bersaglio",ann:"Annuncia la risposta a tutti",protect:"Protegge il bersaglio",swarm:"Sciame: muoiono da 0 a 2 giocatori a caso (le protezioni li salvano)",judgment:"Giudizio Divino: i Cattivi bersagliati muoiono, i Buoni sono salvati",sleep:"Morfeo: nessun potere ha effetto questa notte",rewind:"Riporta indietro di 24 ore: risorgono i morti recenti e saltano le resurrezioni recenti",double:"Raddoppia il potere del bersaglio (se è un Lupo: 2 sbranamenti)",soul:"Protegge l'anima: se muore stanotte, torna in vita la notte dopo"};
const POWERS=Object.fromEntries(ROLES.filter(r=>r.power).map(r=>[r.id,r.power]));
const kindOf=p=>BY[p.roleId].power?.kind || (isWolf(p)?"wolfkill":"manual");
const used=(p,key)=>G.reqs.filter(r=>r.pid===p.id&&r.kind==="power"&&(!r.real||r.real===BY[p.roleId].name)&&!["refused","replaced"].includes(r.status)&&(!key||r.variant===key)).length;
function pwOf(p){if(p.state?.disabled)return null;if(p.sat&&BY[p.roleId].fac!=="satanista")return null;
  const d=POWERS[p.roleId];if(!d)return null;const o={options:d.options,message:!!d.options||[10,26,55].includes(p.roleId),w:({night:"N",day:"D",both:"B"})[d.phase],n:d.targets,dt:d.deadTarget,x:d.allowDead,ded:d.onlyDead,excludeSelf:d.allowSelf!==true,potion:d.potion||0,alch:p.roleId===2?1:0,opt2:p.roleId===69?1:0};
  if(p.roleId===2)o.left={domanda:used(p,"domanda")?0:1,elimina:used(p,"elimina")?0:1};else if(d.potion){o.left={morte:used(p,"morte")?0:1,vita:used(p,"vita")?0:1}}else if(d.uses)o.left=Math.max(0,d.uses-used(p));return o}
function suggestFor(p,t,kind){if(!t)return"";
  if(p.roleId===26)return "";
  if(p.roleId===6)return t.name+" vince con la fazione "+cards.faction(t);
  if(G.reqs.some(r=>r.day===G.day&&r.status==="approved"&&P(r.pid)?.roleId===48&&r.target===t.id))return seenAs(t)==="Buono"?"Cattivo":"Buono";
  if(kind==="seer"){if(t.roleId===11)return seenAs(t)+" (attenzione: il Criceto Mannaro muore se visto dalla Veggente)";return seenAs(t)}
  if(kind==="medium")return t.alive?"":seenAs(t);
  if([52,65].includes(p.roleId))return seenAs(t);if(p.roleId===31)return BY[t.roleId].name;return""}
function planFor(ap,pl){pl=pl||{souls:[],deaths:[],revives:[],sats:[],marks:[],msgs:[],anns:[],notes:[],prot:[]};
  const D=(id,why)=>{const t=P(id);if(G.phase==="night"&&t&&t.roleId===66&&t.id!==undefined&&why.indexOf("sacrific")<0&&why.indexOf("rimorso")<0){pl.notes.push(t.name+" (Lilith) è invincibile: può morire solo se votata in arringa.");return}if(t?.alive&&t.roleId===28){pl.hits??={};pl.hits[id]=(pl.hits[id]||0)+1}if(t&&t.alive&&!pl.deaths.some(x=>x.id===id))pl.deaths.push({id,name:t.name,why})};
  for(const r of ap)if(r.kind==="power"&&r.eff==="protect"&&r.target)pl.prot.push(r.target);
  const hit=(r,t,why)=>{if(t.roleId===66){D(t.id,why);return false}if(pl.prot.includes(t.id)&&P(r.pid)?.roleId!==62){pl.notes.push(r.name+" ("+r.role+") colpisce "+t.name+" ma la protezione lo salva: va a vuoto.");return false}D(t.id,why);return true};
  for(const r of ap){if(r.kind!=="power")continue;const t=r.target?P(r.target):null,me=P(r.pid),who=r.name+" ("+r.role+")";
    switch(r.eff){
      case"protect":pl.notes.push(who+" protegge "+(t?t.name:"?")+".");break;
      case"kill":if(t)hit(r,t,"colpito da "+who);break;
      case"revive":if(t&&!t.alive)pl.revives.push({id:t.id,name:t.name,why:who});break;
      case"sac":if(t&&!t.alive){pl.revives.push({id:t.id,name:t.name,why:who+" si sacrifica"});D(r.pid,"si è sacrificato")}break;
      case"killself":if(t)hit(r,t,"colpito da "+who);D(r.pid,"muore per il rimorso");break;
      case"judge":if(t&&isSat(t))D(t.id,"giudicato da "+who);else pl.notes.push(who+": "+(t?t.name:"?")+" non è Satanista, nessun effetto.");break;
      case"sat":{const dbl=ap.some(z=>z.kind==="power"&&z.eff==="double"&&z.target===r.pid);const list=[t];if(r.target2){if(dbl)list.push(P(r.target2));else pl.notes.push(who+": secondo reclutamento ("+r.target2name+") ignorato, il potere non è raddoppiato dal Giocatore d'Azzardo.")}
        for(const q of list){if(!q)continue;const R=BY[q.roleId],no=isSat(q)?"è già Satanista":q.roleId===24?"è Mika'el":R.wolf?"è un Lupo":R.knows?"conosce i Lupi":R.fac==="solitario"?"è un Solitario":"";
          if(no)pl.notes.push(who+": "+q.name+" non è reclutabile ("+no+").");else{pl.sats.push(q.id);pl.notes.push(q.name+" viene reclutato dai Satanisti e perde i suoi poteri ("+R.name+").")}}break}
      case"swarm":{const pool=G.players.filter(q=>q.alive&&q.id!==r.pid&&q.roleId!==66);const ids=r.swarm||[];ids.forEach(id=>{const q=P(id);if(q)hit(r,q,"punto dallo sciame")});if(!ids.length)pl.notes.push(who+": lo sciame non colpisce nessuno.");break}
      case"rewind":{G.players.forEach(q=>{if(!q.alive&&(q.diedAt!=null)&&q.diedAt>=(G.sirena||0)-1&&q.id!==r.pid)pl.revives.push({id:q.id,name:q.name,why:"Giratempo"});if(q.alive&&q.revivedAt!=null&&q.revivedAt>=(G.sirena||0)-1&&q.id!==r.pid)D(q.id,"resurrezione annullata dal Giratempo")});pl.notes.push(who+" riporta indietro di 24 ore.");break}
      case"double":if(t)pl.notes.push(who+" raddoppia il potere di "+t.name+(BY[t.roleId].wolf?": il branco fa 2 sbranamenti.":"."));break;
      case"judgment":case"sleep":break;
      case"soul":if(t){pl.souls.push(t.id);pl.notes.push(who+" protegge l'anima di "+t.name+": se muore stanotte tornerà in vita la notte dopo.")}break;
      case"mark":if(t)pl.marks.push({id:t.id,text:BY[me.roleId].name+": "+(r.note||"segnato")});break;
      case"msg":if(t&&r.note)pl.msgs.push({id:t.id,text:r.note});break;
      case"ann":if(r.answer)pl.anns.push(r.answer);break;
      default:pl.notes.push(who+" → "+r.targetName+(r.target2name?" e "+r.target2name:"")+(r.note?" — "+r.note:"")+(r.answer?" (risposta: "+r.answer+")":""))}}
  return pl}
function applyPlan(pl){cards.apply(G,pl);pl.revives.forEach(x=>{const q=P(x.id);if(q)q.soulDue=false});pl.deaths.forEach(x=>{const q=P(x.id);if(q)setAlive(q,false)});pl.revives.forEach(x=>{const q=P(x.id);if(q)setAlive(q,true)});pl.sats.forEach(id=>{const q=P(id);if(q&&!q.sat){q.sat=true;for(const r of G.reqs)if(r.pid===q.id&&r.status==="pending")r.status="refused";pushMsg(G.chat.gm[q.id]=G.chat.gm[q.id]||[],{t:now(),from:"GM",text:"Sei stato reclutato dai Satanisti: ora fai parte del loro gruppo ma perdi i tuoi poteri. Vinci con loro.",gm:true})}});
  pl.marks.forEach(m=>{const q=P(m.id);if(q)log("Nota GM su "+q.name+": "+m.text)});
  pl.msgs.forEach(m=>pushMsg(G.chat.gm[m.id]=G.chat.gm[m.id]||[],{t:now(),from:"Un corvo",text:m.text,gm:true}));pl.anns.forEach(t=>G.ann.unshift({t:now(),text:t}))}
function winHint(){const a=G.players.filter(p=>p.alive&&p.roleId);if(!a.length)return null;
  if(a.every(isSat))return"I SATANISTI vincono: tutti i giocatori rimasti sono Satanisti.";
  const w=a.filter(p=>BY[p.roleId].wolf).length;
  if(w===0&&!a.some(isSat))return"Nessun Lupo vivo: i Buoni potrebbero aver vinto (controlla Solitari e Satanisti).";
  return null}
function nightPlan(){const d=G.day,requests=G.reqs.filter(r=>r.kind!=="wolfkill"&&(r.day===d||r.pend)&&r.status==="approved"&&!r.applied).concat(G.phase==="night"?pack.attacks(G):[]);
  const {ap,notes}=cards.prepare(G,requests.filter(r=>r.when!=="D"));
  if(ap.some(r=>r.kind==="power"&&r.eff==="sleep")){const z=planFor(ap.filter(r=>r.kind==="power"&&r.eff==="sleep"));z.notes.push("Morfeo ha addormentato il villaggio: tutti gli altri poteri di questa notte sono annullati.");return z}
  const pl=planFor(ap.filter(r=>r.kind==="power"&&r.when==="N"));pl.notes.push(...notes);pl.bites=[];const prot=[...pl.prot,...ap.filter(r=>r.kind==="protect"&&r.target).map(r=>r.target)];
  for(const wk of ap.filter(r=>r.kind==="wolfkill"))
  {const t=P(wk.target);if(t&&t.alive){
    if(prot.includes(t.id)&&!ap.some(r=>r.variant==="Fame"))pl.notes.push(t.name+": sbranamento fermato da una protezione.");
    else {pl.bites.push(t.id);if(t.roleId===67)continue;
    if(BY[t.roleId].immuneBite)pl.notes.push(t.name+" ("+BY[t.roleId].name+") è immune: "+BY[t.roleId].desc);
    else {if(t.roleId===28){pl.hits??={};pl.hits[t.id]=(pl.hits[t.id]||0)+1}if(!pl.deaths.some(x=>x.id===t.id))pl.deaths.push({id:t.id,name:t.name,why:"sbranato dai Lupi"})}}}}
  for(const r of ap.filter(r=>r.kind==="seer"&&r.target)){const t=P(r.target);if(t&&t.alive&&t.roleId===11&&!pl.deaths.some(x=>x.id===t.id))pl.deaths.push({id:t.id,name:t.name,why:"visto dalla Veggente (Criceto Mannaro)"})}
  for(const z of ap.filter(r=>r.kind==="power"&&r.eff==="judgment")){const tg=new Set(ap.filter(r=>r.pid!==z.pid&&r.target&&["power","wolfkill","seer","protect"].includes(r.kind)).map(r=>r.target));
    for(const id of tg){const t=P(id);if(!t)continue;if(BY[t.roleId].fac==="cattivo"&&t.alive&&t.roleId!==66&&!pl.deaths.some(x=>x.id===id))pl.deaths.push({id,name:t.name,why:"Giudizio Divino di Zeus"});
      else if(BY[t.roleId].fac==="buono"){const i=pl.deaths.findIndex(x=>x.id===id);if(i>=0){pl.deaths.splice(i,1);pl.notes.push(t.name+" è salvato dal Giudizio Divino.")}}}}
  for(const r of ap.filter(r=>r.kind==="manual"))pl.notes.push("Da applicare a mano: "+r.name+" ("+r.role+") → "+r.targetName+(r.note?" — "+r.note:""));
  G.players.filter(q=>q.soulDue&&!q.alive).forEach(q=>{if(!pl.revives.some(x=>x.id===q.id))pl.revives.push({id:q.id,name:q.name,why:"anima protetta dal Custode"})});
  return cards.resolve(G,ap,pl)}
function body(req){return new Promise(r=>{let b="";req.on("data",d=>{b+=d;if(b.length>1e6)req.destroy()});req.on("end",()=>{try{r(JSON.parse(b||"{}"))}catch(e){r({})}})})}
const json=(res,code,o)=>{res.writeHead(code,{"Content-Type":"application/json"});res.end(JSON.stringify(o))};
const MIME={".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css",".webp":"image/webp",".png":"image/png",".jpg":"image/jpeg",".svg":"image/svg+xml",".json":"application/json",".webmanifest":"application/manifest+json",".mp4":"video/mp4",".mp3":"audio/mpeg",".wav":"audio/wav",".ogg":"audio/ogg",".m4a":"audio/mp4"};
const who=t=>G.players.find(p=>p.token===t)||null, spec=t=>G.specs.find(s=>s.token===t)||null;
const pushMsg=(arr,m)=>{m.id=m.id||crypto.randomBytes(4).toString("hex");arr.push(m);if(arr.length>300)arr.splice(0,arr.length-300)};

const SRV=http.createServer(async(req,res)=>{
  const u=new URL(req.url,"http://x");
  if(u.pathname==="/api/ice"){
    // Server TURN gratuito di Cloudflare (1000 GB/mese gratis). Chiavi solo su Render: CF_TURN_ID e CF_TURN_TOKEN.
    const id=process.env.CF_TURN_ID,tok=process.env.CF_TURN_TOKEN;
    const send=l=>{res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});res.end(JSON.stringify(l))};
    if(!id||!tok)return send([]);
    return fetch("https://rtc.live.cloudflare.com/v1/turn/keys/"+encodeURIComponent(id)+"/credentials/generate-ice-servers",{method:"POST",headers:{Authorization:"Bearer "+tok,"Content-Type":"application/json"},body:JSON.stringify({ttl:86400})}).then(r=>r.ok?r.json():null).then(j=>send(j&&Array.isArray(j.iceServers)?j.iceServers:j&&j.iceServers?[j.iceServers]:[])).catch(()=>send([]));
  }
  if(u.pathname==="/api/stream"){
    const c={res,token:u.searchParams.get("token"),gm:u.searchParams.get("pin")===PIN};
    if(!c.gm&&!who(c.token)&&!spec(c.token)){res.writeHead(401);return res.end()}
    res.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache",Connection:"keep-alive"});
    res.write("retry:2000\n\n");clients.add(c);res.write("data:"+JSON.stringify(viewFor(c))+"\n\n");push();
    const hb=setInterval(()=>{try{res.write(":hb\n\n")}catch(e){}},20000);
    req.on("close",()=>{clearInterval(hb);clients.delete(c);const i=cid(c);if(i&&voice.has(i)&&![...clients].some(x=>cid(x)===i))voice.delete(i);push()});return;
  }
  if(req.method==="POST"&&u.pathname.startsWith("/api/")){
    const b=await body(req);
    try{
      if(u.pathname==="/api/acc/register"){const name=String(b.name||"").trim().slice(0,24),pin=String(b.pin||"");if(!name)throw "Scrivi un nome.";if(!/^\d{4}$/.test(pin))throw "Il PIN deve avere 4 cifre.";
        const k=name.toLowerCase();if(A.accs[k])throw "Questo nome è già preso: scegline un altro.";const a=A.accs[k]=newAcc(name,pin,cleanCol(b.color),cleanPh(b.photo));const t=issue(a);saveA();return json(res,200,{atok:t,acc:meAcc(a)})}
      if(u.pathname==="/api/acc/login"){const k=String(b.name||"").trim().toLowerCase(),a=A.accs[k];if(!a)return json(res,400,{error:"Nome o PIN sbagliato.",unknown:true});
        if(a.pinReset){if(!/^\d{4}$/.test(String(b.pin||"")))throw "Il PIN deve avere 4 cifre.";a.salt=uid();a.pin=pinHash(b.pin,a.salt);a.pinReset=false}
        else if(pinHash(b.pin||"",a.salt)!==a.pin)throw "Nome o PIN sbagliato.";const t=issue(a);saveA();return json(res,200,{atok:t,acc:meAcc(a)})}
      if(u.pathname==="/api/acc/me"){const a=accByTok(b.atok);if(!a)throw "Accesso scaduto.";if(b.color)a.color=cleanCol(b.color);if(b.photo!==undefined)a.photo=cleanPh(b.photo);if(b.color||b.photo!==undefined)saveA();return json(res,200,{acc:meAcc(a)})}
      // ===== Messaggi privati tra profili (restano salvati) =====
      if(u.pathname.startsWith("/api/dm/")){const a=accByTok(b.atok);if(!a)throw "Accedi con il tuo profilo per usare i messaggi.";
        a.last=Date.now();const me=a.name.toLowerCase();A.dms=A.dms||{};A.dmSeen=A.dmSeen||{};const seen=A.dmSeen[me]=A.dmSeen[me]||{};
        const key=o=>[me,o].sort().join("|"),card=x=>({name:x.name,color:x.color,photo:x.photo,lvl:lvlOf(x.xp)});
        if(u.pathname==="/api/dm/list"){const out=[];for(const k in A.dms){const pr=k.split("|");if(!pr.includes(me))continue;const o=pr[0]===me?pr[1]:pr[0],ox=A.accs[o];if(!ox)continue;
            const ms=A.dms[k];if(!ms.length)continue;const l=ms[ms.length-1];out.push(Object.assign(card(ox),{last:l.g?"🎁 "+(l.f===me?"Hai regalato ":"Ti ha regalato ")+((GIFTS[l.g]||{}).n||"un regalo"):(l.f===me?"Tu: ":"")+l.t,at:l.at,unread:ms.slice(seen[o]||0).filter(m=>m.f!==me).length}))}
          out.sort((x,y)=>y.at-x.at);const onl=k=>G.players.some(p=>p.name.toLowerCase()===k&&isOn(p.token))||(!!G.gmp&&G.gmp.acc===k&&voice.has("gm")),mk=x=>A.accs[x]&&Object.assign(card(A.accs[x]),{online:onl(x)});
          return json(res,200,{list:out,friends:frs(a).map(mk).filter(Boolean),reqs:(a.reqIn||[]).map(mk).filter(Boolean)})}
        if(u.pathname==="/api/dm/search"){const q=String(b.q||"").trim().toLowerCase();const r=Object.values(A.accs).filter(x=>x.name.toLowerCase()!==me&&(!q||x.name.toLowerCase().includes(q))).sort((x,y)=>(y.last||0)-(x.last||0)).slice(0,12).map(card);return json(res,200,{list:r})}
        const o=String(b.with||b.to||"").toLowerCase(),ox=A.accs[o];if(!ox)throw "Questo giocatore non ha un profilo.";if(o===me)throw "Non puoi scrivere a te stesso.";
        const k=key(o),ms=A.dms[k]=A.dms[k]||[];
        if(u.pathname==="/api/dm/send"){const t=String(b.text||"").trim().slice(0,500);if(!t)throw "Scrivi un messaggio.";ms.push({f:me,t,at:Date.now()});if(ms.length>200)ms.splice(0,ms.length-200);seen[o]=ms.length;saveA()}
        if(u.pathname==="/api/dm/thread"||u.pathname==="/api/dm/send"){const ch=seen[o]!==ms.length;seen[o]=ms.length;if(ch)saveA();
          return json(res,200,{other:card(ox),online:!!(ox.last&&Date.now()-ox.last<5*60e3),msgs:ms.slice(-100).map(m=>({mine:m.f===me,t:m.t,g:m.g,q:m.q,at:m.at}))})}
        throw "Richiesta sconosciuta."}
      if(u.pathname==="/api/acc/view"){const a=A.accs[String(b.name||"").toLowerCase()];if(!a)throw "Questo giocatore non ha ancora un profilo.";const v=accByTok(b.atok);let rel="none";if(v&&v!==a){const vk=v.name.toLowerCase(),ak=a.name.toLowerCase();if(frs(v).includes(ak))rel="friends";else if((v.reqOut||[]).includes(ak))rel="sent";else if((v.reqIn||[]).includes(ak))rel="recv"}return json(res,200,{acc:pubAcc(a),rel})}
      if(u.pathname.startsWith("/api/friend/")){const me=accByTok(b.atok);if(!me)throw "Accedi con il tuo profilo per le amicizie.";const mk=me.name.toLowerCase(),ok=String(b.to||b.from||"").toLowerCase(),o=A.accs[ok];if(!o)throw "Questo giocatore non ha un profilo.";if(o===me)throw "Non puoi essere amico di te stesso.";
        me.friends=frs(me);me.reqIn=me.reqIn||[];me.reqOut=me.reqOut||[];o.friends=frs(o);o.reqIn=o.reqIn||[];o.reqOut=o.reqOut||[];
        const link=()=>{if(!me.friends.includes(ok))me.friends.push(ok);if(!o.friends.includes(mk))o.friends.push(mk)},clean=()=>{me.reqIn=me.reqIn.filter(x=>x!==ok);me.reqOut=me.reqOut.filter(x=>x!==ok);o.reqIn=o.reqIn.filter(x=>x!==mk);o.reqOut=o.reqOut.filter(x=>x!==mk)};
        if(u.pathname==="/api/friend/send"){if(me.friends.includes(ok))throw "Siete già amici.";if(me.reqIn.includes(ok)){clean();link()}else if(!me.reqOut.includes(ok)){me.reqOut.push(ok);if(!o.reqIn.includes(mk))o.reqIn.push(mk)}saveA();return json(res,200,{ok:1})}
        if(u.pathname==="/api/friend/answer"){if(!me.reqIn.includes(ok))throw "Nessuna richiesta da questo giocatore.";clean();if(b.ok)link();saveA();return json(res,200,{ok:1})}
        if(u.pathname==="/api/friend/remove"){me.friends=me.friends.filter(x=>x!==ok);o.friends=o.friends.filter(x=>x!==mk);saveA();return json(res,200,{ok:1})}}
      if(u.pathname==="/api/gift"){const a=accByTok(b.atok);if(!a)throw "Accedi per fare regali.";const g=GIFTS[b.gift];if(!g)throw "Regalo sconosciuto.";const q=[1,3,5,10].includes(+b.qty)?+b.qty:1;
        const to=A.accs[String(b.to||"").toLowerCase()];if(!to)throw "Questo giocatore non ha un profilo.";if(a.coins<g.c*q)throw "Non hai abbastanza monete.";
        a.coins-=g.c*q;a.giftsSent+=q;to.gifts[b.gift]=(to.gifts[b.gift]||0)+q;to.xp+=g.xp*q;const cbk=cashback(g.c*q);to.coins+=cbk.cb;{A.dms=A.dms||{};const k=[a.name.toLowerCase(),to.name.toLowerCase()].sort().join("|"),ms=A.dms[k]=A.dms[k]||[];ms.push({f:a.name.toLowerCase(),g:b.gift,q,at:Date.now()});if(ms.length>200)ms.splice(0,ms.length-200)}saveA();
        G.fx=(G.fx||[]).concat({id:uid(),gift:b.gift,from:a.name,to:to.name,q,cb:cbk.cb,lucky:cbk.lucky}).slice(-5);
        pushMsg(G.chat.pub,{t:now(),from:"",text:a.name+" ha regalato "+(q>1?q+" × ":"")+g.n+" a "+(to===a?"se stesso/a":to.name)+" · cashback "+cbk.cb+(cbk.lucky?" (doppio!)":""),sys:true});changed();return json(res,200,{acc:meAcc(a)})}
      if(u.pathname==="/api/join"){
        const name=String(b.name||"").trim().slice(0,24);
        let p=b.token&&(who(b.token)||spec(b.token));
        if(!p){if(!name)throw "Scrivi un nome.";
          const lc=name.toLowerCase(),dup=[...G.players,...G.specs].find(x=>x.name.toLowerCase()===lc);
          if(dup){if(isOn(dup.token))throw "Nome già in uso.";p=dup} // riprende il posto se era scollegato
          else if(b.spec){p={id:uid(),token:uid()+uid(),name,color:cleanCol(b.color),photo:cleanPh(b.photo)};G.specs.push(p);log(name+" guarda la partita")}
          else{if(G.phase!=="lobby")throw "La partita è già iniziata: puoi entrare come spettatore.";if(G.players.length>=20)throw "Massimo 20 giocatori.";
            p={id:uid(),token:uid()+uid(),name,alive:true,roleId:null,sat:false,extra:"",color:cleanCol(b.color),photo:cleanPh(b.photo)};G.players.push(p);log(name+" è entrato")}}
        {const a=accByTok(b.atok);if(a&&a.name.toLowerCase()===p.name.toLowerCase()){p.acc=a.name.toLowerCase();a.last=Date.now();saveA()}}
        changed();return json(res,200,{token:p.token});
      }
      if(u.pathname==="/api/rtc"){
        const gm=b.pin===PIN,me=gm?{id:"gm"}:(who(b.token)||spec(b.token));if(!me)throw "Non sei nella stanza.";
        if(b.join){voice.add(me.id);push();return json(res,200,{ok:1})}
        if(b.mic!==undefined){if(b.mic)micOff.delete(me.id);else micOff.add(me.id);push();return json(res,200,{ok:1})}
        if(b.leave){voice.delete(me.id);micOff.delete(me.id);push();return json(res,200,{ok:1})}
        if(b.to&&b.data&&voice.has(me.id)){const msg="event:rtc\ndata:"+JSON.stringify({from:me.id,data:b.data})+"\n\n";
          for(const c of clients)if(cid(c)===b.to){try{c.res.write(msg)}catch(e){}}}
        return json(res,200,{ok:1});
      }
      if(u.pathname==="/api/profile"){
        const me=who(b.token)||spec(b.token);if(!me)throw "Non sei nella stanza.";
        const name=String(b.name||"").trim().slice(0,24);
        if(name&&name!==me.name){const lc=name.toLowerCase();if([...G.players,...G.specs].some(x=>x!==me&&x.name.toLowerCase()===lc))throw "Nome già in uso.";me.name=name}
        me.color=cleanCol(b.color);me.photo=cleanPh(b.photo);changed();return json(res,200,{ok:1});
      }
      if(u.pathname==="/api/chat"){
        const text=String(b.text||"").trim().slice(0,400);if(!text)throw "Messaggio vuoto.";
        const gm=b.pin===PIN;let c=null;
        if(gm){
          const m={t:now(),from:"GM",text,gm:true};
          if(b.chan==="pub")pushMsg(G.chat.pub,m);
          else if(b.chan==="off"&&G.phase==="lobby")pushMsg(G.chat.off,m);
          else if(b.chan==="gm"&&P(b.pid)){pushMsg(G.chat.gm[b.pid]=G.chat.gm[b.pid]||[],m)}
          else if(["wolves","sat","ghost","spec"].includes(b.chan)){G.chat[b.chan]=G.chat[b.chan]||[];pushMsg(G.chat[b.chan],m)}
          else throw "Chat non trovata.";
          changed();return json(res,200,{ok:1});
        }
        const cl={token:b.token};const list=chansFor(cl),ch=list.find(x=>x.id===b.chan);
        if(!ch)throw "Chat non disponibile.";if(!ch.w)throw "Questa chat adesso è chiusa.";
        const me=who(b.token)||spec(b.token);const m={t:now(),from:me.name,text,pid:me.id};
        if(b.chan==="gm")pushMsg(G.chat.gm[me.id]=G.chat.gm[me.id]||[],m);else pushMsg(G.chat[b.chan],m);
        changed();return json(res,200,{ok:1});
      }
      if(u.pathname==="/api/vote"){const p=who(b.token);const v=G.vote;if(!p||!v||!v.open)throw "Votazione chiusa.";
        if(!(v.stage===2||p.alive))throw "Non puoi votare.";if(v.stage===2&&(v.suspects||[]).includes(p.id))throw "Chi è in arringa non può votare.";
        if(b.target&&!(v.suspects?v.suspects.includes(b.target):(P(b.target)&&P(b.target).alive)))throw "Bersaglio non valido.";
        if(v.order){if(v.order[v.turn]!==p.id)throw "Non è il tuo turno.";if(!b.target)throw "Scegli chi votare.";if(p.state?.doubleVote){v.id??=uid();p.state.voteId=v.id;delete p.state.doubleVote}v.cast[p.id]=b.target;v.turn++;if(v.turn>=v.order.length)closeVote();}
        else if(b.target)v.cast[p.id]=b.target;else delete v.cast[p.id];
        changed();return json(res,200,{ok:1})}
      if(u.pathname==="/api/pack"){pack.act(G,who(b.token),b);changed();return json(res,200,{ok:1})}
      if(u.pathname==="/api/action"){const p=who(b.token);if(!p)throw "Non puoi agire.";if(!p.roleId)throw "Attendi la distribuzione.";const kind=kindOf(p),pw=pwOf(p);
        if(G.post)throw "Partita non attiva.";if(!pw || kind==="wolfkill")throw "Questa carta non ha un potere da usare.";if(!p.alive&&!pw.x&&kind!=="power")throw "Sei un Fantasma.";if(!p.alive&&!pw.x)throw "Sei un Fantasma: questo potere si usa da vivo.";
        if(pw.ded&&p.alive)throw "Questo potere si usa solo dopo la morte.";const night=G.phase==="night";if(G.phase==="lobby")throw "La partita non è iniziata.";
        if(pw.w==="N"&&!night)throw "Questo potere si usa di notte.";if(pw.w==="D"&&night)throw "Questo potere si usa di giorno.";
        const t=(p.roleId===40&&b.variant!=="Inferi"||p.roleId===61&&b.variant==="Incendia")?null:b.target?P(b.target):null,d=POWERS[p.roleId],alch=p.roleId===2,av=alch?(b.variant==="elimina"?"elimina":"domanda"):null,nn=p.roleId===40&&b.variant==="Inferi"?1:p.roleId===61&&b.variant==="Incendia"?0:alch&&av==="elimina"?1:pw.n,t2=(nn>=2||p.roleId===69)&&b.target2?P(b.target2):null;
        if(alch&&av==="elimina"&&(G.phase!=="arringa"||!G.arr?.done))throw "L'Alchimista elimina dopo aver ascoltato le arringhe.";
        if(alch&&av==="elimina"){const dq=G.reqs.filter(r=>r.pid===p.id&&r.variant==="domanda"&&r.status==="approved").slice(-1)[0];if(!dq)throw "Prima devi fare la domanda ai due giocatori e il GM deve approvarla.";if(!t||(t.id!==dq.target&&t.id!==dq.target2))throw "Devi eliminare uno dei due giocatori che hai interrogato: "+dq.targetName+" o "+dq.target2name+"."}
        if(alch&&av==="domanda"&&G.phase==="arringa")throw "La domanda si fa prima o dopo le arringhe, non durante.";
        if(d?.options&&!d.options.includes(b.variant))throw "Scegli una modalità.";
        if(p.roleId===40&&b.variant==="Inferi"&&p.state?.inferi)throw "Inferi già utilizzato.";
        if(p.roleId===61&&!nn&&!p.state?.targets?.length)throw "Nessuna casa preparata.";
        if(nn>=1&&!t)throw "Scegli un bersaglio.";if(nn>=2&&!t2)throw "Scegli due bersagli.";
        if(p.roleId===26&&!String(b.note||"").trim())throw "Scrivi una domanda Sì/No.";
        if(t&&t2&&t.id===t2.id)throw "Scegli persone diverse.";
        if(p.roleId===37&&!isWolf(t))throw "Puoi rianimare solo un Lupo.";
        if(p.roleId===53&&isWolf(t))throw "Scegli un vivo fuori dal branco.";
        if(p.roleId===48&&!isWolf(t))throw "Proteggi un Lupo.";
        if(p.roleId===10&&(!String(b.note||"").trim()||String(b.note).trim().split(/\s+/).length>10))throw "Scrivi da una a dieci parole.";
        if(pw.excludeSelf&&(t===p||t2===p))throw "Scegli un’altra persona.";
        if(p.roleId===13&&G.day!==0)throw "Solo all’inizio della partita.";
        if(p.roleId===66&&G.day!==0)throw "Solo la prima notte.";
        if(p.roleId===55&&G.day<1)throw "Dalla seconda notte.";
        if(p.roleId===12&&t&&G.reqs.some(r=>r.pid===p.id&&r.kind==="power"&&!["refused","replaced"].includes(r.status)&&r.when==="N"&&r.day<G.day&&G.day-r.day===1&&r.target===t.id))throw "Non puoi proteggere lo stesso giocatore in due notti consecutive.";
        for(const x of [t,t2])if(x){if(p.roleId===40&&b.variant==="Inferi"){if(x.alive)throw "Scegli un morto.";continue}if(pw.dt&&x.alive)throw "Scegli un giocatore morto.";if(!pw.dt&&!x.alive&&!(d&&d.potion))throw "Scegli un giocatore vivo."}
        let variant=d?.options?b.variant:null,eff=null,effs=null;
        if(G.reqs.some(r=>r.pid===p.id&&r.day===G.day&&r.status==="approved"&&r.kind===kind&&r.when===(night?"N":"D")&&!alch&&!d?.potion&&p.roleId!==5))throw "Potere già approvato per questo turno.";
        if(kind==="power"){const eo=d.effects;effs=eo;
          if(alch){variant=av;if(av==="elimina"&&used(p,"elimina"))throw "Hai già usato l'eliminazione (una volta per partita).";if(av==="domanda"&&used(p,"domanda"))throw "Hai già usato la domanda Sì/No (una volta per partita).";eff=av==="elimina"?"kill":"none"}
          else if(d.potion){variant=b.variant==="vita"?"vita":"morte";if(used(p,variant))throw "Hai già usato la pozione di "+(variant==="vita"?"resurrezione":"morte")+".";eff=variant==="vita"?"revive":"kill"}
          else{eff=eo[0];if(d.uses&&used(p)>=d.uses)throw "Hai già usato questo potere "+(d.uses===1?"(una volta sola)":d.uses+" volte")+".";
            if(d.interval&&G.reqs.some(r=>r.pid===p.id&&r.day<G.day&&r.kind==="power"&&!["refused","replaced"].includes(r.status)&&G.day-r.day<d.interval))throw "Questo potere si usa una notte ogni "+d.interval+"."}
          if(d.potion&&variant==="vita"&&!G.players.some(x=>!x.alive))throw "Non ci sono morti: la pozione di resurrezione si usa solo se c'è almeno un morto.";
          if(d.potion&&t&&((variant==="vita")===!!t.alive))throw variant==="vita"?"La pozione di vita si usa su un morto.":"La pozione di morte si usa su un vivo."}
        for(const a of G.reqs)if(a.pid===p.id&&a.day===G.day&&a.status==="pending"&&a.kind===kind&&(a.variant===variant||d?.options)&&!d?.uses)a.status="replaced";
        G.reqs.push({id:uid(),day:G.day,when:night||p.roleId===22?"N":"D",pend:!night&&p.roleId===22,pid:p.id,name:p.name,role:BY[shownId(p)].name,real:BY[p.roleId].name,target:t?t.id:null,targetName:t?t.name:"—",target2:t2?t2.id:null,target2name:t2?t2.name:"",variant,eff,effs,
          note:String(b.note||"").slice(0,200),status:"pending",answer:"",t:now(),kind,suggest:p.roleId===8&&t2?(seenAs(t)&&seenAs(t2)?(seenAs(t)===seenAs(t2)?"Uguali":"Diversi"):""):suggestFor(p,t,kind)});
        changed();return json(res,200,{ok:1,id:G.reqs.at(-1).id})}
      if(u.pathname==="/api/arringaend"){const p=who(b.token);if(!p||G.phase!=="arringa"||!G.arr||G.arr.done||G.arr.order[G.arr.turn]!==p.id)throw "Non è il tuo turno di arringa.";arringaNext();changed();return json(res,200,{ok:1})}
      if(u.pathname==="/api/gm"){
        if(b.pin!==PIN)return json(res,403,{error:"PIN errato"});
        const p=P(b.pid);
        if(pack.view(G,null,true)?.open && ["dawn","phase","voteopen","corvi"].includes(b.action))throw "Chiudi prima la votazione del branco in Richieste.";
        switch(b.action){
          case "nomina":{
            if(!p?.alive||p.roleId!==21||p.sat||G.post||b.deal!==G.dealId)throw "Maddalena non disponibile.";
            const source=P(b.source);
            if(!source?.alive||source===p)throw "Indica chi ha nominato Maddalena.";
            const fac=cards.faction(source);
            const wolves=G.players.filter(pack.wolf);
            if(fac==="buono"){
              const target=P(b.target);
              if(!pack.prey(target)||target===p)throw "Scegli un vivo da trasformare.";
              setAlive(p,false,"nomina");cards.changeRole(G,target,45);
            }else if(fac==="cattivo"){
              const target=wolves.find(x=>x.id===b.target);
              if(!target)throw "Scegli un Lupo vivo.";setAlive(target,false,"nomina");
            }else if(fac==="solitario")setAlive(source,false,"nomina");
            else throw "Fazione senza regola di nomina. Decide il GM.";
            log(source.name+" ha nominato Maddalena.");break}
          case "cardState":{
            if(!p?.roleId||G.post||G.dealId!==b.deal)throw "Carta non disponibile.";
            if(p.roleId!==b.initial)throw "La carta è cambiata. Seleziona di nuovo il giocatore.";
            if(b.roleId!==p.roleId)cards.changeRole(G,p,b.roleId);
            const st=p.state??={};
            if(b.memo!==undefined)st.memo=String(b.memo).slice(0,400);
            if(b.faction&&["buono","cattivo","satanista","solitario"].includes(b.faction))st.faction=b.faction;
            if(b.faction==="")delete st.faction;
            log("Carta aggiornata dal GM: "+p.name+" · "+BY[p.roleId].name);break}
          case "pack":pack.act(G,null,b,true);
            if(b.op==="close"){
              const pool=G.players.filter(pack.wolf);
              if(pool.length&&pack.attacks(G).some(r=>P(r.target)?.roleId===60))G.poll.medusa=pool[rnd(pool.length)].id;
            }
            log("Voto del branco: "+b.op);break;
          case "deal":G.storia=false;deal(b.counts,b.fill,b.fixed);G.lnight=false;G.post=null;G.cshow=[];break;
          case "board":{const d=G.boardDraft;if(!d)throw "Distribuisci prima i ruoli.";G.board={t:now(),roles:d,total:G.players.length};log("Ruoli pubblicati in bacheca");break}
          case "phase":{const ph=b.phase;if(!["night","day"].includes(ph))throw "Fase non valida.";
            if(G.phase==="lobby"){G.lnight=ph==="night";if(ph==="day")G.sirena=(G.sirena||0)+1;break}
            if(ph==="night"&&G.phase!=="night"){for(const r of G.reqs)if(r.status==="pending"&&!r.pend)r.status="refused";G.day++;G.poll=null;G.corvi=(G.corvi||0)+1}G.phase=ph;G.arr=null;if(ph==="day"){G.vote=null;G.sirena=(G.sirena||0)+1}
            G.ann.unshift({t:now(),text:ph==="night"?"Scende la notte.":"La sirena! È giorno: i vivi possono parlare, i morti sono muti."});log(ph==="night"?"Inizia la notte":"Inizia il giorno");break}
          case "alive":if(!p)throw "?";setAlive(p,!!b.alive);if(!p.alive&&G.phase!=="night")satanaFall(p);log(p.name+(p.alive?" è tornato in vita":" è morto"));
            G.ann.unshift({t:now(),text:p.alive?p.name+" è tornato in vita.":p.name+" è stato eliminato."});break;
          case "clearann":G.ann=[];break;
          case "sat":if(!p)throw "?";if(b.sat&&(isWolf(p)||p.roleId===24||BY[p.roleId]?.knows||BY[p.roleId]?.fac==="solitario"))throw "Carta non reclutabile.";p.sat=!!b.sat;
            if(p.sat)for(const r of G.reqs)if(r.pid===p.id&&r.status==="pending")r.status="refused";
            break;
          case "gmprofile":{const ga=accByTok(b.atok);G.gmp={name:ga?ga.name:String(b.name||"").trim().slice(0,24),photo:cleanPh(b.photo)||(ga&&ga.photo)||null,acc:ga?ga.name.toLowerCase():null};break}
          case "gift":{const a=gmAcc();if(!a)throw "Per fare regali entra nel pannello con il tuo nome e il tuo PIN personale.";const g=GIFTS[b.gift];if(!g)throw "Regalo sconosciuto.";const q=[1,3,5,10].includes(+b.qty)?+b.qty:1;
            const to=A.accs[String(b.to||"").toLowerCase()];if(!to)throw "Questo giocatore non ha un profilo.";if(a.coins<g.c*q)throw "Non hai abbastanza monete.";
            a.coins-=g.c*q;to.gifts[b.gift]=(to.gifts[b.gift]||0)+q;to.xp+=g.xp*q;const cbk=cashback(g.c*q);to.coins+=cbk.cb;saveA();G.fx=(G.fx||[]).concat({id:uid(),gift:b.gift,from:"GM "+a.name,to:to.name,q,cb:cbk.cb,lucky:cbk.lucky}).slice(-5);
            pushMsg(G.chat.pub,{t:now(),from:"",text:"Il GM ha regalato "+(q>1?q+" × ":"")+g.n+" a "+to.name,sys:true});break}
          case "vmic":{if(b.on)micOff.delete("gm");else micOff.add("gm");break}
          case "vmute":{if(!p)throw "?";G.vmute=G.vmute||{};if(b.on)G.vmute[p.id]={why:String(b.why||"").slice(0,120),t:now()};else delete G.vmute[p.id];break}
          case "vmuteall":{G.vmute=G.vmute||{};if(b.on){for(const q of G.players)if(q.alive)G.vmute[q.id]={why:String(b.why||"Silenzio del GM").slice(0,120),t:now()}}else G.vmute={};break}
          case "extra":if(!p)throw "?";p.extra=String(b.text||"").slice(0,200);break;
          case "announce":{const t=String(b.text||"").trim().slice(0,300);if(!t)throw "Messaggio vuoto.";G.ann.unshift({t:now(),text:t});break}
          case "corvi":{if(G.phase==="lobby")throw "Distribuisci prima i ruoli.";G.phase="corvi";G.corvi=(G.corvi||0)+1;G.vote={stage:1,open:true,cast:{}};
            G.ann.unshift({t:now(),text:"I corvi! Silenzio: si vota chi manda in arringa."});log("Corvi: silenzio e votazione");break}
          case "dawn":{if(G.phase!=="night")throw "La notte è già finita.";const pl=nightPlan();
            for(const x of pl.changes||[])if(x.data?.redirect){
              G.pend??=[];G.pend.push({id:uid(),pid:x.id,title:"Agnello Nero",text:"Scegli una vittima sostitutiva fuori dal branco.",op:"kill",redirect:true,done:false});
            }
            for(const r of G.reqs)if(r.status==="pending"&&r.when==="N"&&!r.pend)r.status="refused";const dd=pl.deaths,rv=pl.revives,so=pl.souls;applyPlan(Object.assign({},pl,{deaths:[],revives:[]}));G.reqs.forEach(r=>{if((r.day===G.day||r.pend)&&r.status==="approved")r.applied=true});
            G.dawnPend=[...dd.map(x=>({kind:"death",id:x.id,name:x.name,why:x.why,soul:so.includes(x.id)})),...rv.map(x=>({kind:"rev",id:x.id,name:x.name,why:x.why,roleId:x.roleId}))];
            G.phase="day";G.vote=null;G.sirena=(G.sirena||0)+1;
            G.ann.unshift({t:now(),text:"La sirena! È giorno."});
            log("Giorno: da annunciare "+(dd.map(x=>x.name+" ("+x.why+")").join("; ")||"nessun morto")+(rv.length?" · da rianimare: "+rv.map(x=>x.name).join(", "):""));break}
          case "dawnok":{const it=(G.dawnPend||[])[b.i];if(!it||b.id&&it.id!==b.id)throw "Già annunciato.";const q=P(it.id);
            if(q){if(it.kind==="death"){if(!q.alive)throw "Già eliminato.";setAlive(q,false,it.why);if(it.soul)q.soulDue=true;G.ann.unshift({t:now(),text:q.name+" è stato trovato morto."});log("Annunciata la morte di "+q.name+" ("+it.why+")")}
              else{if(it.roleId)cards.changeRole(G,q,it.roleId);q.soulDue=false;setAlive(q,true);G.ann.unshift({t:now(),text:q.name+" è tornato in vita."});log("Annunciata la resurrezione di "+q.name)}}
            G.dawnPend.splice(b.i,1);break}
          case "dawnno":{const it=(G.dawnPend||[])[b.i];if(it&&(!b.id||it.id===b.id)){log("Non applicato: "+(it.kind==="death"?"morte":"resurrezione")+" di "+it.name);G.dawnPend.splice(b.i,1)}break}
          case "sigla":G.siglaOn=true;log("Sigla avviata");break;
          case "siglaoff":G.siglaOn=false;break;
          case "nsus":G.nSus=Math.max(1,Math.min(5,+b.n||2));break;
          case "voteopen":{const st=+b.stage===2?2:1;
            if(st===2){const sus=G.vote&&G.vote.next;if(!sus||!sus.length)throw "Chiudi prima la prima votazione.";G.phase="vote";G.arr=null;G.vote={stage:2,open:true,cast:{},suspects:sus,order:[...G.players.filter(p=>!p.alive&&!sus.includes(p.id)),...G.players.filter(p=>p.alive&&!sus.includes(p.id))].map(p=>p.id),turn:0}}
            else{G.phase="vote";G.arr=null;G.vote={stage:1,open:true,cast:{},order:G.players.filter(p=>p.alive).map(p=>p.id),turn:0}}
            log("Votazione "+st+" aperta");break}
          case "voteclose":closeVote();break;
          case "arringanext":arringaNext();break
          case "voteskip":{const v=G.vote;if(!v||!v.open||!v.order)throw "Nessun turno da saltare.";v.turn++;if(v.turn>=v.order.length)closeVote();break}
          case "req":{const r=G.reqs.find(x=>x.id===b.rid);if(!r)throw "Richiesta non trovata.";if(r.status!=="pending"||r.applied||r.kind==="wolfkill"||(r.day!==G.day&&!r.pend)||(r.when==="N"&&G.phase!=="night"&&!r.pend))throw "Richiesta già decisa o scaduta.";
            if(b.decision==="approve"&&(!P(r.pid)||!pwOf(P(r.pid))||r.target&&!P(r.target)||r.target2&&!P(r.target2)))throw "Potere non disponibile.";
            if(b.decision==="approve"){
              const a=P(r.pid),w=pwOf(a),t=P(r.target);
              if((a.alive&&w.ded)||(!a.alive&&!w.x))throw "Il giocatore non può più agire.";
              if(w.excludeSelf&&(r.target===a.id||r.target2===a.id))throw "Non puoi usare il potere su te stesso.";
              if(t&&t.alive===!!(w.dt||r.variant==="vita"||r.variant==="Inferi"))throw "Il bersaglio non è più valido.";
              if(r.target2&&!P(r.target2)?.alive)throw "Il secondo bersaglio non è più valido.";
              if(a.roleId===37&&!isWolf(t)||a.roleId===48&&!isWolf(t))throw "Il bersaglio deve essere un Lupo.";
              if(a.roleId===18&&isWolf(t)&&pack.current(G)?.closed)throw "Voto del branco già chiuso.";
            }
            if(b.decision==="approve")r.status="approved";else if(b.decision==="refuse")r.status="refused";else throw "?";
            if(r.status==="approved"&&P(r.pid)?.roleId===29){const a=P(r.pid);a.state??={};a.state.doubleVote=true}
            r.answer=String(b.answer||"").slice(0,200);
            if(r.status==="approved"&&P(r.pid)?.roleId===6)r.answer=suggestFor(P(r.pid),P(r.target),r.kind);
            if(r.status==="approved"&&P(r.pid)?.roleId===5&&G.reqs.filter(x=>x.pid===r.pid&&x.status==="approved").length===2)G.ann.unshift({t:now(),text:r.name+" dichiara il secondo colpo su "+r.targetName});
            if(r.kind==="power"&&P(r.pid)?.roleId!==6&&b.eff&&!r.variant&&(r.effs||[]).includes(b.eff))r.eff=b.eff;
            if(r.status==="approved"&&P(r.target)?.roleId===60&&r.kind==="power")log("Visita a Medusa: controlla il piano notturno.");
            if(r.status==="approved"&&P(r.pid)?.roleId===55){
              r.coin=rnd(2)?"buono":"cattivo";
              const pool=G.players.filter(p=>p.alive&&cards.faction(p)===r.coin);
              r.coinTarget=pool.length?pool[rnd(pool.length)].id:null;
            }
            if(r.kind==="power"&&r.eff==="swarm"&&b.decision==="approve"&&!r.swarm){const pool=G.players.filter(q=>q.alive&&q.id!==r.pid&&q.roleId!==66).map(q=>q.id);const k=Math.floor(Math.random()*3),ids=[];while(ids.length<k&&pool.length){ids.push(pool.splice(Math.floor(Math.random()*pool.length),1)[0])}r.swarm=ids}
            if(r.kind==="power"&&b.decision==="approve"&&r.when==="D"){const pl=planFor([r]);applyPlan(pl);r.applied=true;
              pl.deaths.forEach(x=>G.ann.unshift({t:now(),text:x.name+" è stato eliminato."}));pl.revives.forEach(x=>G.ann.unshift({t:now(),text:x.name+" è tornato in vita."}));pl.notes.forEach(n=>log(n))}
            if(r.answer)pushMsg(G.chat.gm[r.pid]=G.chat.gm[r.pid]||[],{t:now(),from:"GM",text:r.answer,gm:true});
            if(b.kill&&r.kind==="manual"&&r.target){const tp=P(r.target);if(tp){setAlive(tp,false);log(tp.name+" eliminato dal potere di "+r.name);G.ann.unshift({t:now(),text:tp.name+" è stato eliminato."})}}
            break}
          case "pend":{const e=(G.pend||[]).find(x=>x.id===b.id);if(!e||e.done)throw "Voce non trovata.";const t=b.pid2?P(b.pid2):null;
            if(e.redirect&&b.op!=="none"&&(!pack.prey(t)||t.id===e.pid))throw "Scegli un altro vivo fuori dal branco.";
            if(e.due>G.day)throw "Attendi il turno previsto.";
            if(e.op&&b.op!=="none"&&(e.op!==b.op||!t||e.fac&&cards.faction(t)!==e.fac||e.target&&e.target!==t.id))throw e.text;
            if(b.op==="wolf"&&e.op==="wolf"){if(!t.alive||isWolf(t))throw "Scegli un vivo fuori dal branco.";cards.changeRole(G,t,45)}
            if(b.op==="inherit"&&e.op==="inherit")cards.changeRole(G,t,e.roleId);
            if(b.op==="revive"&&e.title.startsWith("Fenice")&&(t.roleId===16||cards.faction(t)!=="buono"))throw "Scegli prima il nuovo ruolo Buono da Giocatori.";
            if(b.op==="revive"){if(!t||t.alive)throw "Scegli un morto da rianimare.";setAlive(t,true);G.ann.unshift({t:now(),text:t.name+" è tornato in vita."})}
            else if(b.op==="kill"){if(!t||!t.alive)throw "Scegli un giocatore vivo da eliminare.";setAlive(t,false);G.ann.unshift({t:now(),text:t.name+" è stato eliminato."})}
            else if(b.op==="satana"){const sx=G.players.filter(x=>x.alive&&isSat(x));sx.forEach(x=>{x.alive=false;x.diedAt=G.sirena||0});G.ann.unshift({t:now(),text:"Muore Satana e con lui tutti i Satanisti: "+(sx.map(x=>x.name).join(", ")||"nessuno")+"."})}
            e.done=true;log("Effetto carta: "+e.title+" → "+(b.op||"ignorato"));break}
          case "kick":G.players=G.players.filter(x=>x.id!==b.pid);G.specs=G.specs.filter(x=>x.id!==b.pid);if(p)log(p.name+" rimosso");break;
          case "reset":{const sp=G.specs,ch=G.chat.spec;G=fresh();G.specs=sp;G.chat.spec=ch;log("Partita azzerata");break}
          case "wipe":G=fresh();break;
          case "cshow":{G.cshow=G.cshow||[];const all=inPlay();if(b.all){for(const c of all)if(!G.cshow.some(x=>String(x)===String(c.id)))G.cshow.push(c.id)}else{const c=all.find(x=>String(x.id)===String(b.id));if(!c)throw "Carta non in gioco.";if(!G.cshow.some(x=>String(x)===String(c.id)))G.cshow.push(c.id)}break}
          case "cunshow":G.cshow=(G.cshow||[]).filter(x=>String(x)!==String(b.id));break;
          case "closeroom":closeRoom("dal GM");break;
          case "delmsg":{const ch=G.chat[b.chan];if(Array.isArray(ch)){const i=ch.findIndex(m=>m.id===b.mid);if(i>=0)ch.splice(i,1)}break}
          case "storia":G.storia=!!b.on;break
          case "endgame":{if(G.post)throw "Partita già conclusa.";if(pack.view(G,null,true)?.open)throw "Chiudi il voto del branco.";const fac=String(b.win||"");if(!["buono","cattivo","solitario","satanista","nessuno"].includes(fac))throw "Scegli chi ha vinto.";const roles=postRoles();
            const winners=fac==="nessuno"?[]:roles.filter(x=>fac==="solitario"?Array.isArray(b.winners)&&b.winners.includes(x.id):x.fac===fac).map(x=>x.id);
            if(fac==="solitario"&&!winners.length)throw "Indica i vincitori della vittoria speciale.";
            G.storia=false;const names=endGame(fac,b.mvp||null,winners);G.post={t:Date.now(),win:fac,roles,winners};G.ann.unshift({t:now(),text:"Partita finita. Punti assegnati a "+names.length+" giocatori."});log("Fine partita: vince "+fac);break}
          case "resetpin":{const a=A.accs[String(b.name||"").toLowerCase()];if(!a)throw "Account non trovato.";a.pinReset=true;saveA();log("PIN di "+a.name+" azzerato");break}
          default:throw "Azione sconosciuta.";
        }
        changed();return json(res,200,{ok:1});
      }
      return json(res,404,{error:"?"});
    }catch(e){return json(res,400,{error:String(e)})}
  }
  let f=u.pathname==="/"?"/index.html":u.pathname==="/gm"?"/gm.html":u.pathname;
  const fp=path.normalize(path.join(PUB,f));
  if(!fp.startsWith(PUB)||!fs.existsSync(fp)||fs.statSync(fp).isDirectory()){res.writeHead(404);return res.end("Non trovato")}
  const st=fs.statSync(fp),ct=MIME[path.extname(fp)]||"application/octet-stream",cc=f.startsWith("/carte/")?"public,max-age=86400":"no-cache";
  const rg=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range||"");
  if(rg&&(rg[1]||rg[2])){let a0=rg[1]===""?Math.max(st.size-+rg[2],0):+rg[1],b0=rg[1]===""||rg[2]===""?st.size-1:Math.min(+rg[2],st.size-1);
    if(a0>b0||a0>=st.size){res.writeHead(416,{"Content-Range":"bytes */"+st.size});return res.end()}
    res.writeHead(206,{"Content-Type":ct,"Cache-Control":cc,"Accept-Ranges":"bytes","Content-Range":`bytes ${a0}-${b0}/${st.size}`,"Content-Length":b0-a0+1});return fs.createReadStream(fp,{start:a0,end:b0}).pipe(res)}
  res.writeHead(200,{"Content-Type":ct,"Cache-Control":cc,"Accept-Ranges":"bytes","Content-Length":st.size});fs.createReadStream(fp).pipe(res);
});
boot().finally(()=>SRV.listen(PORT,"0.0.0.0",()=>{
  const ips=Object.values(os.networkInterfaces()).flat().filter(i=>i.family==="IPv4"&&!i.internal).map(i=>i.address);
  console.log("\n  LUPUS 0.2 — server avviato\n");
  console.log("  Pannello GM :  http://localhost:"+PORT+"/gm     (PIN: "+PIN+")");
  console.log("  Giocatori   :  "+(ips.length?ips.map(i=>"http://"+i+":"+PORT).join("  oppure  "):"http://localhost:"+PORT));
  console.log("\n  Chiudi questa finestra per fermare il server.\n");
}));
