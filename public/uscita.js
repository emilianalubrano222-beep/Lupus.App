// Il browser sceglie il testo e richiede un'interazione precedente con la pagina.
// Le anteprime in iframe devono poter cambiare giocatore senza chiudere l'app.
if (window === window.top) {
  window.addEventListener("beforeunload", event => {
    event.preventDefault();
    event.returnValue = true;
  });
}
