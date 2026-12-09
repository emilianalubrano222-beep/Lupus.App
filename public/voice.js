// Voce nella app: WebRTC tra i telefoni, segnalazione tramite il server (nessun servizio esterno, tranne STUN pubblico).
const Voice=(()=>{
  const ICE={iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"}]};
  let myId=null,auth=null,stream=null,on=false,micOn=true,allowed=true,peers={},lastList=[],bar=null,err="";
  const post=(b)=>fetch("/api/rtc",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({...auth,...b})}).then(r=>r.json()).catch(()=>({}));
  function ui(){
    if(!bar){bar=document.createElement("div");bar.id="vbar";document.body.appendChild(bar)}
    if(!on){bar.style.display="none";return}
    bar.style.display="flex";
    const n=Object.keys(peers).length;
    bar.innerHTML=`<span class="vd ${allowed&&micOn?"live":""}"></span><span>${allowed?(micOn?"Microfono acceso":"Microfono spento"):"Muto in questa fase"} · ${n+1} in voce</span><button id="vm" ${allowed?"":"disabled"}>${micOn?"Muta":"Parla"}</button><button id="vx">Esci</button>`;
    bar.querySelector("#vm").onclick=()=>{micOn=!micOn;apply();ui()};
    bar.querySelector("#vx").onclick=leave;
  }
  function apply(){if(stream)stream.getAudioTracks().forEach(t=>t.enabled=allowed&&micOn)}
  function mk(id,initiator){
    if(peers[id])return peers[id];
    const pc=new RTCPeerConnection(ICE),p={pc,audio:null,q:[]};peers[id]=p;
    stream.getTracks().forEach(t=>pc.addTrack(t,stream));
    pc.onicecandidate=e=>{if(e.candidate)post({to:id,data:{c:e.candidate}})};
    pc.ontrack=e=>{if(!p.audio){p.audio=document.createElement("audio");p.audio.autoplay=true;p.audio.playsInline=true;document.body.appendChild(p.audio)}p.audio.srcObject=e.streams[0];p.audio.play().catch(()=>{})};
    pc.onconnectionstatechange=()=>{if(pc.connectionState==="failed"){drop(id);if(on&&lastList.includes(id)&&initiator)setTimeout(()=>{if(on&&lastList.includes(id)&&!peers[id])call(id)},1500)}};
    return p}
  function drop(id){const p=peers[id];if(!p)return;try{p.pc.close()}catch(e){}if(p.audio){p.audio.srcObject=null;p.audio.remove()}delete peers[id];ui()}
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
    get on(){return on},get err(){return err},
    init(id,a){myId=id;auth=a},
    signal:onSignal,
    async join(){
      err="";
      if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){err="Questo browser non permette il microfono (serve https).";return false}
      try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})}
      catch(e){err="Microfono non consentito: abilitalo nelle impostazioni del browser.";return false}
      on=true;micOn=true;apply();await post({join:1});ui();return true},
    leave,
    // chiamata a ogni aggiornamento dello stato: list = chi è in voce, ok = può parlare adesso
    update(list,ok){
      lastList=list||[];allowed=!!ok;
      if(!on)return;apply();
      for(const id of Object.keys(peers))if(!lastList.includes(id))drop(id);
      ui()},
    // il nuovo arrivato chiama chi c'era già
    async connectExisting(){for(const id of lastList)if(id!==myId&&!peers[id])await call(id)},
  };
  async function leave(){on=false;for(const id of Object.keys(peers))drop(id);if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}await post({leave:1});ui()}
})();
