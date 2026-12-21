const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {ROLES,BY,W}=require("./public/roles");
const pack=require("./branco");
const cards=require("./carte");
const player=(roleId,i)=>({name:"P"+i,id:"p"+i,token:"t"+i,alive:true,roleId,state:{}});
function game(...ids){return {day:0,dealId:1,players:ids.map(player),phase:"night",reqs:[]}}
const cmd=(op,more={})=>({op,day:0,deal:1,...more});
const vote=(g,i,j)=>pack.act(g,g.players[i],cmd("vote",{target:"p"+j,selected:true}));
const close=g=>pack.act(g,null,{...pack.view(g,null,true),op:"close"},true);

test("69 carte uniche con immagini, pesi e regole",()=>{
  assert.equal(ROLES.length,69);
  for(let id=1;id<=69;id++){
    const r=BY[id];assert.equal(r.id,id);assert.ok(fs.existsSync("public/"+r.image));
    assert.ok(Number.isInteger(W[id]));assert.equal(typeof r.immuneBite,"boolean");
    if(r.power)assert.ok(r.power.effects.length);
  }
});
test("script delle pagine e moduli del browser validi",()=>{
  for(const name of ["index","gm"]){
    const html=fs.readFileSync("public/"+name+".html","utf8");
    for(const [,attr,body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
      const src=attr.match(/src="([^"]+)"/)?.[1];
      if(src?.startsWith("http"))continue;
      new vm.Script(src?fs.readFileSync("public/"+src,"utf8"):body);
    }
  }
});
test("sondaggio privato, Lupi morti votanti ma mai bersagli",()=>{
  const g=game(45,48,9,9),[a,b,c,d]=g.players;d.alive=false;
  assert.equal(pack.view(g,c),null);
  assert.throws(()=>pack.act(g,c,cmd("open")));
  pack.act(g,a,cmd("open"));
  for(const i of [0,1,3])assert.throws(()=>vote(g,0,i));
  b.alive=false;vote(g,1,2);assert.throws(()=>vote(g,0,1));
  vote(g,0,2);vote(g,0,2);
  assert.equal(pack.view(g,a).rows[0].count,2);
  assert.throws(()=>pack.act(g,a,cmd("close")));
  close(g);assert.throws(()=>vote(g,0,2));assert.throws(()=>close(g));
  c.roleId=45;assert.deepEqual(pack.attacks(g),[]);
});
test("parità sul secondo posto e tre bersagli su autorizzazione GM",()=>{
 const g=game(45,45,9,9,9,9);g.doubleNight=0;
 pack.act(g,g.players[0],cmd("open"));
 vote(g,0,2);vote(g,1,2);vote(g,0,3);vote(g,1,4);
 assert.throws(()=>vote(g,0,5));
 const v=pack.view(g,null,true);
 assert.equal(v.tie,true);assert.deepEqual(v.winners,[]);assert.throws(()=>close(g),/Parità/);
 pack.act(g,null,{...v,op:"limit",limit:3},true);
 close(g);assert.deepEqual(pack.attacks(g).map(r=>r.target),["p2","p3","p4"]);
});
test("raddoppio approvato e voto modificabile, il voto resta valido dopo la morte",()=>{
 const g=game(45,45,9,9,18);
 pack.act(g,g.players[0],cmd("open"));vote(g,0,2);vote(g,0,3);
 assert.deepEqual(pack.view(g,g.players[0]).mine,["p3"]);
 g.reqs.push({day:0,eff:"double",target:"p0",status:"approved"});
 vote(g,0,2);vote(g,1,3);g.players[1].alive=false;
 assert.equal(pack.view(g,null,true).rows[0].count,2);
 close(g);assert.equal(pack.attacks(g).length,2);
});
test("Regina e Maledetto: anteprima ripetibile, applicazione all’alba",()=>{
 const g=game(28,67);const [q,m]=g.players;
 const run=()=>cards.resolve(g,[{kind:"wolfkill",target:m.id}],{bites:[m.id],notes:[],deaths:[{id:q.id}],revives:[]});
 assert.equal(run().deaths.length,0);assert.equal(q.state.hits,undefined);
 cards.apply(g,run());assert.equal(q.state.hits,1);assert.equal(m.roleId,45);
 cards.apply(g,run());assert.equal(run().deaths.length,1);
});

// Server HTTP reale su loopback, archivio in memoria e nessuna connessione esterna.
async function server(t,...ids){
 const source=fs.readFileSync("server.js","utf8").split("boot().finally")[0];
 const context={__dirname,require:name=>name==="fs"?{...fs,readFileSync(){throw Error()},writeFileSync(){}}:require(name),
  URL,console,process:{env:{PIN:"local-test"},on(){}},setInterval:()=>0,clearInterval(){},setTimeout,clearTimeout,Buffer};
 const env=vm.runInNewContext(source+"\n;({SRV,G,viewFor,nightPlan,deal,closeVote,setAlive})",context);
 Object.assign(env.G,game(...ids));
 await new Promise(resolve=>env.SRV.listen(0,"127.0.0.1",resolve));
 t.after(()=>{env.SRV.close();env.SRV.closeAllConnections()});
 const post=(route,b)=>fetch("http://127.0.0.1:"+env.SRV.address().port+"/api/"+route,{method:"POST",body:JSON.stringify(b)}).then(r=>r.json());
 const gm=(action,b)=>post("gm",{action,pin:"local-test",...b});
 const act=(i,j,b)=>post("action",{token:"t"+i,target:"p"+j,...b});
 async function approve(i,j,b){
  const res=await act(i,j,b);assert.ok(res.ok,res.error);
  const rid=env.G.reqs.at(-1).id;
  const fields=env.viewFor({gm:true}).reqs.find(x=>x.id===rid).fields;
  const r=await gm("req",{rid,decision:"approve",answers:fields.map(f=>f.expected||f.choices[0])});assert.ok(r.ok,r.error);return rid;
 }
 return {...env,gm,post,approve,act};
}
test("HTTP: voto, segretezza delle viste, approvazione GM, protezione e annuncio",async t=>{
 const {G,gm,post,approve,viewFor,act}=await server(t,45,45,7,9,9,18);
 const send=(i,op,more)=>post("pack",{token:"t"+i,...cmd(op,more)});
 assert.ok((await act(0,0)).error);
 assert.ok((await send(0,"open")).ok);
 assert.ok((await send(0,"vote",{target:"p1",selected:true})).error);
 assert.equal(viewFor({token:"t3"}).poll,null);
 assert.ok((await gm("dawn")).error);
 await approve(5,0);
 for(const target of ["p3","p4"])assert.ok((await send(0,"vote",{target,selected:true})).ok);
 const v=viewFor({gm:true}).poll;assert.equal(v.n,2);
 assert.ok((await gm("pack",{...v,op:"close"})).ok);
 assert.equal(viewFor({gm:true}).plan.deaths.length,2);
 await approve(2,3);
 assert.equal(viewFor({gm:true}).plan.deaths.length,1);
 assert.ok((await gm("dawn")).ok);
 assert.equal(G.dawnPend[0].id,"p4");
 assert.ok((await gm("dawnok",{i:0})).ok);
 assert.equal(G.players[4].alive,false);assert.equal(G.players[3].alive,true);
});
test("HTTP: Custode A-B-A, doppia approvazione, carte e bersagli",async t=>{
 const {G,gm,act,approve}=await server(t,12,9,9,10,37,48,8,7);
 const id=await approve(0,1);
 assert.ok((await gm("req",{rid:id,decision:"approve"})).error);
 G.day++;assert.ok((await act(0,1)).error);await approve(0,2);G.day++;await approve(0,1);
 assert.ok((await act(3,1,{note:"a ".repeat(11)})).error);
 assert.ok((await act(5,1)).error);await approve(5,5);
 assert.ok((await act(6,1,{target2:"p1"})).error);
 assert.ok((await act(7,7)).error);G.players[1].alive=false;assert.ok((await act(4,1)).error);
});
test("HTTP: Strega, Serial Killer, protezione, reclutamento e reset",async t=>{
 const {G,approve,nightPlan,deal,act,viewFor,gm}=await server(t,32,62,3,9,69,7);
 G.players[2].alive=false;
 await approve(2,3);await approve(1,3);await approve(0,2,{variant:"vita"});
 assert.ok((await act(0,2,{variant:"vita"})).error);
 await approve(4,5);const pl=nightPlan();assert.equal(pl.deaths[0].id,"p3");assert.equal(pl.revives.length,1);
 await gm("dawn");assert.equal(viewFor({token:"t5"}).me.pw,null);
 G.players[2].soulDue=true;deal({},true,{});assert.equal(G.dawnPend.length,0);assert.equal(G.players[2].soulDue,undefined);
});

test("HTTP: Baby Lupo e Omega concedono due bersagli solo la notte successiva",async t=>{
 const {G,closeVote,gm}=await server(t,38,46,9,9,9);
 G.phase="vote";G.vote={stage:2,open:true,cast:{p2:"p0",p3:"p0"}};
 closeVote();await gm("phase",{phase:"night"});
 assert.equal(pack.view(G,G.players[1]).n,2);
 await gm("dawn");await gm("phase",{phase:"night"});
 assert.equal(pack.view(G,G.players[1]).n,1);
});
test("HTTP: Lupa, Bacco, Colibrì, Veggente e Criceto",async t=>{
 const {G,approve,nightPlan}=await server(t,48,39,8,33,11,50,9,62);
 await approve(0,0);await approve(7,6);await approve(1,7);
 await approve(2,5,{target2:"p6"});assert.equal(G.reqs.at(-1).answer,"Uguali");
 await approve(3,4);const plan=nightPlan();assert.deepEqual([...plan.deaths.map(x=>x.id)],["p4"]);
});
test("HTTP: lo sbrano del Maledetto cambia la carta solo all’alba",async t=>{
 const {G,gm,viewFor,nightPlan}=await server(t,45,67,9);
 assert.equal(viewFor({token:"t1"}).me.roleId,9);
 pack.act(G,G.players[0],cmd("open"));vote(G,0,1);close(G);
 assert.equal(nightPlan().deaths.length,0);assert.equal(G.players[1].roleId,67);
 await gm("dawn");assert.equal(G.players[1].roleId,45);
 assert.ok(viewFor({token:"t1"}).chans.some(x=>x.id==="wolves"));
});
test("HTTP: Piromane conserva le case, incendio collettivo",async t=>{
 const {G,gm,approve,nightPlan}=await server(t,61,9,9);
 for(const i of [1,2]){await approve(0,i,{variant:"Prepara"});await gm("dawn");await gm("phase",{phase:"night"})}
 await approve(0,1,{variant:"Incendia"});
 assert.equal(nightPlan().deaths.length,2);await gm("dawn");assert.ok(G.players[0].state.burnt);
});
test("HTTP: Cerbero e Lilith, rinascita e scelta di fazione",async t=>{
 const {G,gm,approve,act}=await server(t,40,9,66);
 G.players[1].alive=false;
 await approve(0,1,{variant:"Inferi"});await approve(2,undefined,{variant:"buono"});
 await gm("dawn");assert.equal(cards.faction(G.players[2]),"buono");
 await gm("dawnok",{i:0,id:"p1"});assert.equal(G.players[1].roleId,43);
 await gm("phase",{phase:"night"});assert.ok((await act(0,1,{variant:"Inferi"})).error);
});
test("HTTP: Morfeo sospende sbrano e poteri",async t=>{
 const {G,approve,nightPlan}=await server(t,45,25,9,62);
 await approve(3,2);await approve(1);pack.act(G,G.players[0],cmd("open"));vote(G,0,2);close(G);
 assert.equal(nightPlan().deaths.length,0);
});
test("HTTP: cambio carta del GM, vista privata e vittoria singola",async t=>{
 const {G,gm,viewFor}=await server(t,9,58,64);
 const command={pid:"p0",deal:1,initial:9,roleId:14,memo:"segreto"};
 assert.ok((await gm("cardState",command)).ok);
 const me=viewFor({token:"t0"});assert.equal(me.me.roleId,33);assert.equal(me.cardStates,undefined);
 assert.ok((await gm("cardState",command)).error);
 assert.ok((await gm("endgame",{win:"solitario",winners:["p1"]})).ok);
 assert.deepEqual([...G.post.winners],["p1"]);assert.ok((await gm("endgame",{win:"buono"})).error);
});
test("HTTP: Agnello e Apollo generano conferme mirate, senza doppio invio",async t=>{
 const {G,setAlive,viewFor,gm}=await server(t,1,4,9,9,9);
 setAlive(G.players[0],false,"sbranato dai Lupi");
 assert.equal(G.pend.length,3);assert.equal(viewFor({gm:true}).pend.length,1);
 setAlive(G.players[2],false);setAlive(G.players[3],false);setAlive(G.players[1],false);
 const a=G.pend.filter(x=>x.title.startsWith("Apollo"));assert.equal(a.length,2);
 assert.notEqual(a[0].target,a[1].target);
 const b={id:a[0].id,op:"revive",pid2:a[0].target};assert.ok((await gm("pend",b)).ok);
 assert.ok((await gm("pend",b)).error);
});
test("Viste giocatori e GM per ognuno dei 69 ruoli",async t=>{
 const {G,viewFor}=await server(t,9,45,9);
 for(const r of ROLES){
   G.players[0].roleId=r.id;
   const me=viewFor({token:"t0"});
   assert.equal(me.me.roleId,({14:33,67:9})[r.id]||r.id);
   assert.equal(!!me.poll,r.wolf);
   assert.equal(!!me.me.pw,!!r.power);
   assert.equal(viewFor({gm:true}).rows[0].roleId,r.id);
 }
});

test("Nomina di Maddalena e cambio di branco",async t=>{
 const {gm,G}=await server(t,21,9,9,45);
 assert.ok((await gm("nomina",{pid:"p0",deal:1,source:"p1",target:"p2"})).ok);
 assert.equal(G.players[0].alive,false);assert.equal(G.players[2].roleId,45);
});
test("Parità, voto dell’ultimo istante e ripristino del sondaggio",()=>{
 const g=game(45,45,9,9);
 pack.act(g,g.players[0],cmd("open"));vote(g,0,2);
 const before=pack.view(g,null,true);vote(g,1,3);
 assert.throws(()=>pack.act(g,null,{...before,op:"close"},true));
 const restored=JSON.parse(JSON.stringify(g));
 assert.deepEqual(pack.view(restored,restored.players[0]).mine,["p2"]);
 assert.throws(()=>close(restored),/Parità/);assert.deepEqual(pack.attacks(restored),[]);
 vote(restored,1,2);close(restored);assert.equal(pack.attacks(restored)[0].target,"p2");
});
test("Distorto: nessun ruolo reale nelle richieste private",async t=>{
 const {viewFor,act,G}=await server(t,14,9,9);
 await act(0,1);await act(0,2);
 assert.equal(G.reqs[0].status,"replaced");
 const player=viewFor({token:"t0"}).reqs,gm=viewFor({gm:true}).reqs;
 for(const rows of [player,gm]){
   assert.equal(rows.length,1);
   assert.equal(rows[0].id,G.reqs[1].id);
   assert.equal(rows[0].status,"pending");
 }
 assert.equal(player[0].real,undefined);
 assert.equal(gm[0].real,"Distorto");
});
test("HTTP: Medusa colpisce un solo Lupo, anche con due votanti",async t=>{
 const {gm,G,nightPlan}=await server(t,45,45,60,9);
 pack.act(G,G.players[0],cmd("open"));vote(G,0,2);vote(G,1,2);
 assert.ok((await gm("pack",{...pack.view(G,null,true),op:"close"})).ok);
 const plan=nightPlan();assert.equal(plan.deaths.length,1);
 assert.equal(plan.deaths[0].id,nightPlan().deaths[0].id);
 assert.ok(["p0","p1"].includes(plan.deaths[0].id));
});
test("Alchimista: attende la fine delle arringhe",async t=>{
 const {approve,act,G}=await server(t,2,9,9,9);
 await approve(0,1,{target2:"p2",variant:"domanda"});
 G.phase="arringa";G.arr={done:false,order:["p1","p2"],turn:0};
 assert.ok((await act(0,1,{variant:"elimina"})).error);
 G.arr.done=true;assert.ok((await act(0,3,{variant:"elimina"})).error);
 await approve(0,1,{variant:"elimina"});assert.equal(G.players[1].alive,false);
});

test("HTTP: un Lupo morto apre e vota, il GM non può chiudere con zero voti o parità",async t=>{
 const {G,post,gm,viewFor}=await server(t,45,45,9,9);
 G.players[0].alive=false;
 const send=(i,op,target)=>post("pack",{token:"t"+i,...cmd(op,{target,selected:true})});
 const finish=()=>gm("pack",{...viewFor({gm:true}).poll,op:"close",reason:""});
 assert.ok((await send(0,"open")).ok);
 assert.match((await finish()).error,/almeno un voto/);
 assert.equal(viewFor({token:"t0"}).poll.total,2);
 assert.ok((await send(0,"vote","p2")).ok);
 assert.ok((await send(1,"vote","p3")).ok);
 assert.match((await finish()).error,/Parità/);
 assert.ok((await gm("dawn")).error);
 assert.ok((await send(0,"vote","p3")).ok);
 assert.ok((await finish()).ok);
 assert.equal(viewFor({gm:true}).plan.deaths[0].id,"p3");
});
test("Raddoppio a voto iniziato: due bersagli obbligatori, parità interna ammessa",()=>{
 const g=game(45,45,9,9,9,18);
 pack.act(g,g.players[0],cmd("open"));vote(g,0,2);
 g.reqs.push({day:0,eff:"double",target:"p0",status:"approved"});
 const panel=vm.runInNewContext(fs.readFileSync("public/branco.js","utf8")+"\npackPanel",{esc:String});
 const html=()=>panel(pack.view(g,null,true),true);
 assert.doesNotMatch(html(),/data-pack="close"/);assert.throws(()=>close(g),/2 bersagli/);
 assert.throws(()=>pack.act(g,null,{...pack.view(g,null,true),op:"limit",limit:1},true),/due bersagli/);
 vote(g,1,3);vote(g,1,4);
 assert.match(html(),/Parità/);assert.doesNotMatch(html(),/data-pack="close"/);
 assert.throws(()=>close(g),/Parità/);
 pack.act(g,g.players[1],cmd("vote",{target:"p4",selected:false}));
 assert.match(html(),/data-pack="close"/);
 close(g);assert.deepEqual(pack.attacks(g).map(r=>r.target),["p2","p3"]);
});

test("Solo il GM riapre nella stessa notte, conserva i voti e annulla lo sbrano precedente",async t=>{
 const {gm,G,post,nightPlan,viewFor}=await server(t,45,45,9,9,18);
 const panel=vm.runInNewContext(fs.readFileSync("public/branco.js","utf8")+"\npackPanel",{esc:String});
 const view=()=>viewFor({gm:true}).poll;
 pack.act(G,G.players[0],cmd("open"));vote(G,0,2);vote(G,1,2);
 close(G);
 const reopen={...view(),op:"reopen"};
 assert.match(panel(view(),true),/Riapri votazione/);
 assert.doesNotMatch(panel(view()),/Riapri votazione/);
 assert.ok((await post("pack",{...reopen,token:"t0"})).error);
 assert.equal(nightPlan().deaths[0].id,"p2");
 assert.ok((await gm("pack",reopen)).ok);
 assert.equal(view().rows[0].count,2);
 assert.equal(nightPlan().deaths.length,0);
 assert.ok((await gm("dawn")).error);
 vote(G,0,3);assert.ok((await gm("pack",{...view(),op:"close"})).error);
 vote(G,1,3);assert.ok((await gm("pack",{...view(),op:"close"})).ok);
 assert.equal(nightPlan().deaths[0].id,"p3");
 assert.ok((await gm("pack",reopen)).error);
 const latest={...view(),op:"reopen"};
 assert.ok((await gm("dawn")).ok);
 assert.ok((await gm("pack",latest)).error);
});

test("Autobersaglio escluso per default, anche nella seconda posizione",async t=>{
 const {G,viewFor,act,gm}=await server(t,8,9,69,32,33,18);
 for(const r of ROLES.filter(r=>r.power)){
   G.players[0].roleId=r.id;
   assert.equal(viewFor({token:"t0"}).me.pw.excludeSelf,![40,41,48].includes(r.id),r.name);
 }
 G.players[0].roleId=8;
 for(const [i,j,extra] of [[0,0,{target2:"p1"}],[0,1,{target2:"p0"}],[2,1,{target2:"p2"}],[3,3,{variant:"morte"}],[4,4],[5,5]]){
   assert.match((await act(i,j,extra)).error,/altra persona/);
 }
 assert.equal(G.reqs.length,0);
 const req=await act(0,1,{target2:"p2"});
 G.reqs[0].target2="p0";
 assert.ok((await gm("req",{rid:req.id,decision:"approve"})).error);
});
test("Circe e Lupa possono scegliere se stesse, Cerbero attiva Furia su di sé",async t=>{
 const {G,approve,nightPlan}=await server(t,41,48,40,9);
 await approve(0,0);await approve(1,1);await approve(2,2,{variant:"Furia"});
 const pl=nightPlan();
 assert.ok(pl.prot.includes("p1"));
 assert.ok(pl.changes.some(c=>c.id==="p0"&&c.data.silentUntil===0));
 pack.act(G,G.players[2],cmd("open"));
 assert.throws(()=>vote(G,2,2));assert.throws(()=>vote(G,1,1));
});

test("Conferma dei poteri: scelta e annullamento non inviano, doppio clic invia una sola volta",async()=>{
 const html=fs.readFileSync("public/index.html","utf8");
 const code=html.slice(html.indexOf("let powerDraft="),html.indexOf("function pwBox("));
 const fields={"#as":{},"#at":{value:""},"#at2":{value:""},"#an":{value:"nota"}};
 const sent=[],dialogs=[];
 let ok=false;
 const V={me:{id:"a",roleId:8,pw:{n:2}},players:[{id:"b",name:"Mia"},{id:"c",name:"Leo"}]};
 const bind=vm.runInNewContext(code+"\nbindPowerForm",{V,BY,$:id=>fields[id],token:"test",
   confirm:text=>{dialogs.push(text);return ok},render(){},post:async(path,b)=>{sent.push(b);return {ok:true}}});
 bind();
 for(const [id,value] of [["#at","b"],["#at2","c"]]){
   fields[id].value=value;fields[id].onchange();
 }
 assert.equal(sent.length,0);
 await fields["#as"].onclick();
 assert.match(dialogs[0],/Colibrì/);assert.match(dialogs[0],/Mia e Leo/);assert.equal(sent.length,0);
 fields["#at"].value="";bind();assert.equal(fields["#at"].value,"b");
 ok=true;
 await Promise.all([fields["#as"].onclick(),fields["#as"].onclick()]);
 assert.equal(sent.length,1);assert.equal(sent[0].target,"b");assert.equal(sent[0].target2,"c");
});

test("Conferma semplice: nessun campo, ricevuta privata, nessuna modifica dell'effetto",async t=>{
 const {G,gm,act,viewFor,nightPlan}=await server(t,62,9,9);
 const r=await act(0,1);
 const info=viewFor({gm:true}).reqs[0];
 assert.equal(info.fields.length,0);assert.equal(info.description,BY[62].desc);
 assert.ok((await gm("req",{rid:r.id,decision:"approve",answer:"Buono",eff:"none"})).ok);
 assert.equal(nightPlan().deaths[0].id,"p1");
 const mine=viewFor({token:"t0"}).chans.find(c=>c.id==="gm").msgs;
 assert.equal(mine.length,1);assert.match(mine[0].text,/approvata.*Serial Killer.*P1/);
 assert.doesNotMatch(mine[0].text,/Buono/);
 assert.equal(viewFor({token:"t1"}).chans.find(c=>c.id==="gm").msgs.length,0);
 assert.ok((await gm("req",{rid:r.id,decision:"approve"})).error);
 assert.equal(G.chat.gm.p0.length,1);
});
test("Veggente e Lupa: avviso prima del voto, aggiornamento del suggerimento e risposta privata",async t=>{
 const {G,gm,act,viewFor}=await server(t,33,48,9);
 const rid=(await act(0,1)).id;
 const read=()=>viewFor({gm:true}).reqs.find(x=>x.id===rid);
 const answer=b=>gm("req",{rid,decision:"approve",...b});
 assert.match(read().checks[0],/Lupa/);assert.equal(read().suggest,"Cattivo");
 assert.match((await answer({answer:"Cattivo"})).error,/Lupa/);
 const id=(await act(1,1)).id;assert.equal(read().priority,id);
 const old=read().context;
 assert.ok((await gm("req",{rid:id,decision:"approve"})).ok);
 assert.equal(read().checks.length,0);assert.equal(read().suggest,"Buono");
 assert.match((await answer({answer:"Cattivo",context:old})).error,/cambiate/);
 for(const bad of ["","Lupa","Uguali"])assert.ok((await answer({answer:bad})).error);
 assert.ok((await answer({answers:["Buono"],context:read().context})).ok);
 assert.match(G.chat.gm.p0[0].text,/Risposta del GM: Buono/);
 assert.doesNotMatch(G.chat.gm.p0[0].text,/Lupa/);
 assert.equal(viewFor({token:"t0"}).reqs[0].checks,undefined);
});
test("Colibrì: confronto di entrambi i bersagli dopo Lupa e Agnello Nero",async t=>{
 const {gm,act,approve,viewFor}=await server(t,8,48,45,9,35);
 const rid=(await act(0,3,{target2:"p2"})).id;
 const read=()=>viewFor({gm:true}).reqs[0];
 assert.equal(read().suggest,"Diversi");assert.equal(read().checks.length,1);
 await approve(1,2);assert.equal(read().suggest,"Uguali");
 await approve(4,2);assert.equal(read().suggest,"Diversi");
 assert.ok((await gm("req",{rid,decision:"approve",answer:"Buono"})).error);
 assert.ok((await gm("req",{rid,decision:"approve",answer:"Diversi"})).ok);
});
test("Veggente: Lupa morta, Bacco e visione bloccata",async t=>{
 const {G,act,gm,approve,viewFor}=await server(t,33,48,45,39);
 G.players[1].alive=false;const rid=(await act(0,2)).id;
 assert.equal(viewFor({gm:true}).reqs[0].checks.length,0);
 await approve(3,0);
 assert.match((await gm("req",{rid,decision:"approve",answer:"Cattivo"})).error,/Bacco/);
 assert.ok((await gm("req",{rid,decision:"refuse",answer:"Cattivo"})).ok);
 assert.match(G.chat.gm.p0[0].text,/rifiutata/);assert.doesNotMatch(G.chat.gm.p0[0].text,/Cattivo/);
});
test("Alchimista e Necromante: risposte obbligatorie e distinte",async t=>{
 const {G,gm,act}=await server(t,2,9,9,26,9);
 const rid=(await act(0,1,{target2:"p2",variant:"domanda"})).id;
 assert.ok((await gm("req",{rid,decision:"approve",answers:["Sì"]})).error);
 assert.ok((await gm("req",{rid,decision:"approve",answers:["Sì","No"]})).ok);
 assert.match(G.chat.gm.p0[0].text,/P1: Sì.*P2: No/);
 G.players[4].alive=false;const id=(await act(3,4,{note:"Hai visto il Lupo?"})).id;
 assert.ok((await gm("req",{rid:id,decision:"approve",answer:"Sì"})).ok);
 assert.match(G.chat.gm.p3[0].text,/Sì/);
});
test("Distorto: nessun suggerimento e nessuna rivelazione della carta reale",async t=>{
 const {G,act,gm,viewFor}=await server(t,14,9);
 const rid=(await act(0,1)).id;
 const info=viewFor({gm:true}).reqs[0];
 assert.equal(info.suggest,"");assert.match(info.warnings[0],/Distorto/);
 await gm("req",{rid,decision:"approve",answers:["Cattivo"]});
 assert.doesNotMatch(G.chat.gm.p0[0].text,/Distorto/);assert.match(G.chat.gm.p0[0].text,/Veggente/);
});
test("Ogni potere ha una scheda GM e solo le richieste informative hanno menu",()=>{
 const helper=require("./richieste");
 const reqCard=vm.runInNewContext(fs.readFileSync("public/richieste-gm.js","utf8")+"\nreqCard",{esc:String});
 for(const r of ROLES.filter(r=>r.power)){
  const g=game(r.id,9,9);
  const info=helper.gmView(g,{id:"a",pid:"p0",name:"A",role:r.name,real:r.name,target:"p1",targetName:"B",target2:"p2",target2name:"C",variant:r.id===2?"domanda":null,status:"pending",when:"N"});
  const html=reqCard(info);
  assert.ok(html.includes(r.desc),r.name);
  assert.equal(html.includes("data-answer"),[2,8,14,23,26,31,33,52,65].includes(r.id),r.name);
  assert.ok(!html.includes("<input"),r.name);
 }
});

test("HTTP: invio, approvazione e messaggio per tutti i poteri individuali",async t=>{
 const {G,act,gm,viewFor,nightPlan}=await server(t,9,45,9,9);
 for(const role of ROLES.filter(r=>r.power)){
   const d=role.power;
   Object.assign(G,game(role.id,[37,48,52,54].includes(role.id)?45:9,9,9),{day:role.id===55?1:0,phase:d.phase==="day"?"day":"night"});
   G.chat.gm={};G.pend=[];G.ann=[];
   if(d.onlyDead)G.players[0].alive=false;
   if(d.deadTarget)G.players[1].alive=false;
   const body={target2:d.targets===2?"p2":undefined,note:"Hai visto il Lupo?",variant:d.options?.[0]};
   const sent=await act(0,d.targets?1:undefined,body);
   assert.ok(sent.ok,role.name+" "+sent.error);
   const item=viewFor({gm:true}).reqs[0];
   const response=await gm("req",{rid:item.id,decision:"approve",answers:item.fields.map(f=>f.expected||f.choices[0]),context:item.context});
   assert.ok(response.ok,role.name+" "+response.error);
   assert.equal(G.chat.gm.p0.length,1,role.name);
   assert.match(G.chat.gm.p0[0].text,/approvata/);
   if(G.phase==="night")assert.doesNotThrow(()=>nightPlan(),role.name);
 }
});

test("Quando premi Giorno: descrizioni, risposte e bersagli visibili solo al GM",async t=>{
 const {approve,viewFor,G}=await server(t,8,9,9,25);
 await approve(0,1,{target2:"p2"});
 const plan=viewFor({gm:true}).plan;
 const render=vm.runInNewContext(fs.readFileSync("public/richieste-gm.js","utf8")+"\nnightPowers",{esc:String,BY});
 const html=render(plan,G.players);
 assert.ok(html.includes(BY[8].desc));assert.ok(html.includes(BY[9].desc));
 assert.match(html,/P1 e P2/);assert.match(html,/Uguali/);
 assert.equal(viewFor({token:"t1"}).plan,undefined);
 await approve(3);assert.match(render(viewFor({gm:true}).plan,G.players),/Annullato da Morfeo/);
});

test("Risposte formalmente valide ma errate non raggiungono il giocatore",async t=>{
 const {G,gm,act}=await server(t,33,50,8,45,31,23,9);
 G.players[6].alive=false;
 for(const [who,to,extra,bad,good] of [
   [0,1,{},"Cattivo","Buono"],
   [2,1,{target2:"p3"},"Uguali","Diversi"],
   [4,1,{},"Contadino","Mascherato"],
   [5,6,{},"Cattivo","Buono"]
 ]){
   const {id:rid}=await act(who,to,extra);
   const answer=value=>gm("req",{rid,decision:"approve",answers:[value]});
   assert.match((await answer(bad)).error,/Risposta errata/);
   assert.equal(G.reqs.at(-1).status,"pending");
   assert.equal(G.chat.gm["p"+who]?.length||0,0);
   assert.ok((await answer(good)).ok);
   assert.equal(G.chat.gm["p"+who].length,1);
 }
});
test("La Lupa impone la visione invertita ed esclude il ruolo reale dal menu del Sensitivo",async t=>{
 const {act,approve,viewFor,gm}=await server(t,48,33,31);
 await approve(0,0);
 const vision=(await act(1,0)).id,role=(await act(2,0)).id;
 const send=(rid,answer)=>gm("req",{rid,answer,decision:"approve"});
 assert.match((await send(vision,"Cattivo")).error,/Risposta errata/);
 assert.ok((await send(vision,"Buono")).ok);
 assert.ok(!viewFor({gm:true}).reqs.at(-1).fields[0].choices.includes("Lupa"));
 assert.ok((await send(role,"Lupa")).error);
 assert.ok((await send(role,"Contadino")).ok);
});
