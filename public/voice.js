// Voce nella app: WebRTC tra i telefoni, segnalazione tramite il server (nessun servizio esterno, tranne STUN pubblico).
const Voice=(()=>{
  let hasTurn=false,iceP=null;const ICE={iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]};
  let rejoin=false,myId=null,auth=null,stream=null,on=false,micOn=true,allowed=true,peers={},lastList=[],err="",deaf=false,ctx=null,ans={},talk=new Set(),tm=null,sig="";
  const post=(b)=>fetch("/api/rtc",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...auth,...b})}).then(r=>r.json()).catch(()=>({}));
  function ui(){const n=Object.keys(peers).length,g=[on,micOn,allowed,n,deaf].join();if(g!==sig){sig=g;if(Voice.onUi)Voice.onUi()}}
  function watch(id,st){
    try{if(!ctx)return;unwatch(id);const src=ctx.createMediaStreamSource(st),an=ctx.createAnalyser();an.fftSize=512;src.connect(an);ans[id]={an,src,buf:new Uint8Array(an.fftSize)}}catch(e){}}
  function unwatch(id){const x=ans[id];if(x){try{x.src.disconnect()}catch(e){}delete ans[id]}}
  function tick(){
    const t=new Set();
    for(const id of Object.keys(ans)){const x=ans[id];if(id===myId&&!(allowed&&micOn))continue;x.an.getByteTimeDomainData(x.buf);let m=0;for(const v of x.buf){const d=Math.abs(v-128);if(d>m)m=d}if(m>9)t.add(id)}
    if(t.size!==talk.size||[...t].some(i=>!talk.has(i))){talk=t;if(Voice.onTalk)Voice.onTalk(t)}}
  function apply(){if(stream)stream.getAudioTracks().forEach(t=>t.enabled=allowed&&micOn)}
  function mk(id,initiator){
    if(peers[id])return peers[id];
    const pc=new RTCPeerConnection(ICE),p={pc,audio:null,q:[]};peers[id]=p;
    stream.getTracks().forEach(t=>pc.addTrack(t,stream));
    pc.onicecandidate=e=>{if(e.candidate)post({to:id,data:{c:e.candidate}})};
    pc.ontrack=e=>{if(!p.audio){p.audio=document.createElement("audio");p.audio.autoplay=true;p.audio.playsInline=true;document.body.appendChild(p.audio)}p.audio.srcObject=e.streams[0];p.audio.muted=deaf;p.audio.play().catch(()=>{});watch(id,e.streams[0])};
    pc.onconnectionstatechange=()=>{if(pc.connectionState==="failed"){drop(id);if(on&&lastList.includes(id)&&initiator)setTimeout(()=>{if(on&&lastList.includes(id)&&!peers[id])call(id)},1500)}};
    return p}
  function drop(id){const p=peers[id];if(!p)return;unwatch(id);try{p.pc.close()}catch(e){}if(p.audio){p.audio.srcObject=null;p.audio.remove()}delete peers[id];ui()}
  async function call(id){const p=mk(id,true);const o=await p.pc.createOffer();await p.pc.setLocalDescription(o);post({to:id,data:{d:p.pc.localDescription}});ui()}
  async function onSignal(m){
    if(!on||!m||!m.from)return;const data=m.data||{};
    if(data.d){
      let p=peers[m.from];
      if(data.d.type==="offer"){if(p&&p.pc.signalingState!=="stable")drop(m.from);p=mk(m.from,false);await p.pc.setRemoteDescription(data.d);
        for(const c of p.q.splice(0))await p.pc.addIceCandidate(c).catch(()=>{});
        const a=await p.pc.createAnswer();await p.pc.setLocalDescription(a);post({to:m.from,data:{d:p.pc.localDescription}})}
      else if(p){await p.pc.setRemoteDescription(data.d);for(const c of p.q.splice(0))await p.pc.addIceCandidate(c).catch(()=>{})}
    }else if(data.c){const p=peers[m.from];if(!p)return;if(p.pc.remoteDescription)await p.pc.addIceCandidate(data.c).catch(()=>{});else p.q.push(data.c)}
    ui()
  }
  return{
    get on(){return on},get err(){return err},get micOn(){return micOn},get allowed(){return allowed},get deaf(){return deaf},get count(){return Object.keys(peers).length+1},onUi:null,onTalk:null,
    toggleMic(){micOn=!micOn;apply();ui()},setMic(v){micOn=!!v;apply();ui()},
    toggleDeaf(){deaf=!deaf;for(const id of Object.keys(peers))if(peers[id].audio)peers[id].audio.muted=deaf;ui()},
    init(id,a){myId=id;auth=a;iceP=fetch("/api/ice").then(r=>r.json()).then(l=>{if(Array.isArray(l)&&l.length){ICE.iceServers=ICE.iceServers.concat(l);hasTurn=true}}).catch(()=>{})},get turn(){return hasTurn},
    signal:onSignal,
    async join(){
      err="";
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){err="Questo browser non permette il microfono (serve https).";return false}
      try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})}
      catch(e){err="Microfono non consentito: abilitalo nelle impostazioni del browser.";return false}
      try{if(iceP)await iceP}catch(e){}
      on=true;micOn=true;apply();
      try{ctx=ctx||new (window.AudioContext||window.webkitAudioContext)();if(ctx.state==="suspended")ctx.resume();watch(myId,stream);clearInterval(tm);tm=setInterval(tick,130)}catch(e){}
      await post({join:1});sig="";ui();return true},
    leave,
    // chiamata a ogni aggiornamento dello stato: list = chi è in voce, ok = può parlare adesso
    update(list,ok){
      lastList=list||[];allowed=!!ok;
      if(!on)return;apply();
      // se il server ci ha tolti dalla stanza (connessione caduta), rientriamo da soli
      if(myId&&!lastList.includes(myId)&&!rejoin){rejoin=true;post({join:1}).then(()=>{if(micOn===false)post({mic:0});setTimeout(()=>{if(on)Voice.connectExisting()},600)}).finally(()=>setTimeout(()=>{rejoin=false},3000))}
      for(const id of Object.keys(peers))if(!lastList.includes(id))drop(id);
      ui()},
    // il nuovo arrivato chiama chi c'era già
    async connectExisting(){for(const id of lastList)if(id!==myId&&!peers[id])await call(id)},
  };
  async function leave(){on=false;clearInterval(tm);unwatch(myId);if(talk.size){talk=new Set();if(Voice.onTalk)Voice.onTalk(talk)}for(const id of Object.keys(peers))drop(id);if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}await post({leave:1});ui()}
})();
