// Service worker minimo: serve per rendere l'app installabile. Niente cache dei dati di gioco.
self.addEventListener("install",e=>self.skipWaiting());
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("fetch",()=>{});
