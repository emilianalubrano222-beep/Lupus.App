// Il pannello bot gestisce l'uscita una volta sola, fuori dagli iframe.
if (window === window.top) {
  const key = "lupusExit";
  let leaving = false;
  const dialog = document.createElement("dialog");
  dialog.setAttribute("aria-labelledby", "exit-question");
  dialog.style.cssText = "margin:auto;box-sizing:border-box;width:min(90vw,360px);padding:24px;border:1px solid #cfa658;border-radius:18px;background:#20161c;color:#fff4d8;box-shadow:0 0 0 100vmax #080510aa;text-align:center";
  dialog.innerHTML = `
    <p id="exit-question" style="font: bold 21px/1.35 Georgia,serif;margin:0 0 22px">Sei sicuro che vuoi uscire dall'app?</p>
    <div style="display:flex;gap:12px">
      <button type="button" autofocus style="flex:1;min-height:46px;background:#f3cd78;color:#261316;border:0;border-radius:10px;font:bold 16px system-ui">Annulla</button>
      <button type="button" style="flex:1;min-height:46px;background:#792636;color:white;border:1px solid #bc7373;border-radius:10px;font:bold 16px system-ui">Esci</button>
    </div>`;
  document.body.append(dialog);

  // Su Android il tasto di sistema può produrre una richiesta di chiusura
  // senza spostare la cronologia della scheda.
  const android = /Android/i.test(navigator.userAgent) || navigator.userAgentData?.platform === "Android";
  let watcher;
  function showExit() {
    watcher?.destroy();
    watcher = null;
    if (!leaving && !dialog.open) dialog.showModal();
  }
  function watchAndroid() {
    if (!android || !window.CloseWatcher || watcher || leaving || dialog.open) return;
    try {
      watcher = new CloseWatcher();
      watcher.addEventListener("close", showExit, {once:true});
    } catch {
      // La pagina può essere in sospensione. Riprova alla prima interazione.
    }
  }

  // Un solo passaggio interno, anche dopo ricarica o ripetuti annullamenti.
  function arm() {
    watchAndroid();
    if (history.state?.[key] === "guard") return;
    if (history.state?.[key] !== "base") {
      const previous = window.navigation?.canGoBack ?? history.length > 1;
      history.replaceState({...history.state, [key]:"base", previous}, "");
    }
    history.pushState({...history.state, [key]:"guard"}, "");
  }
  window.addEventListener("popstate", event => {
    if (leaving || event.state?.[key] !== "base") return;
    showExit();
  });
  const [cancel, exit] = dialog.querySelectorAll("button");
  cancel.onclick = () => {
    dialog.close();
    arm();
  };
  dialog.addEventListener("close", () => { if (!leaving) watchAndroid(); });
  exit.onclick = () => {
    dialog.close();
    leaving = true;
    const state = history.state;
    const previous = state?.previous ?? window.navigation?.canGoBack ?? history.length > 1;
    if (previous) history.go(state?.[key] === "guard" ? -2 : -1);
    else location.replace("about:blank");
    // Una navigazione bloccata dal browser non deve disattivare gli avvisi.
    setTimeout(() => { leaving = false; }, 1500);
  };
  window.addEventListener("pageshow", () => {
    leaving = false;
    watchAndroid();
  });
  watchAndroid();
  // Per la X della scheda e il ricaricamento il testo è deciso dal browser.
  window.addEventListener("beforeunload", event => {
    if (leaving) return;
    event.preventDefault();
    event.returnValue = true;
  });
  // I browser mobili possono saltare gli stati inseriti senza un gesto reale.
  function onInteraction(event) {
    if (event.isTrusted && !dialog.open && !leaving) arm();
  }
  for (const type of ["click", "touchend", "keydown"]) {
    window.addEventListener(type, onInteraction, {capture:true, passive:true});
  }
}
