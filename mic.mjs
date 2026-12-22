// El micrófono. Dos formas de usarlo: mantener apretado y soltar, o tocar una vez, hablar y listo.
// El reconocimiento del navegador falla seguido en los celulares: no arranca, no avisa que terminó o nunca
// da el texto "definitivo". Por eso cada sesión es nueva, se guarda lo provisorio y todo tiene un tope de tiempo.
const TOQUE = 350;     // menos que esto es un toque, no mantener
const COLA = 250;      // al soltar se escucha un poquito más, para no cortar la última palabra
const CIERRE = 1500;   // lo que se espera el texto final después de cortar
const SILENCIO = 1800; // con un toque: silencio después de hablar → se manda solo
const NADA = 8000;     // con un toque: si no dijo nada en este rato, se apaga
const ARRANQUE = 4000; // si en este rato no arrancó, algo anda mal
const PERMISO = 20000; // la primera vez puede estar el cartel del permiso: se espera más

// alEstado(estado, extra): "abriendo" | "escuchando" | "cerrando" | "quieto". alOir: lo que va entendiendo. alMandar: la frase lista.
export function crearMic({ Reconocer, android = false, alEstado, alOir, alMandar }) {
  const idiomas = ["es-UY", "es-AR", "es-ES"];
  let rec = null, quiere = false, toque = false, arranco = false, anduvo = false, cerrando = false, firme = "", actual = "", aviso = "", t0 = 0;
  const relojes = {};
  const parar = (k) => { clearTimeout(relojes[k]); delete relojes[k]; };
  const poner = (k, ms, f) => { parar(k); relojes[k] = setTimeout(f, ms); };
  const texto = () => [firme, actual].filter(Boolean).join(" ").trim();

  function soltarSesion() { const r = rec; rec = null; try { r?.abort(); } catch {} }

  function abrir() {
    if (!quiere || rec) return;
    const r = new Reconocer();
    r.lang = idiomas[0]; r.interimResults = true; r.continuous = !android; // en Android, seguido repite las palabras
    const mia = (f) => (e) => { if (rec === r) f(e); }; // lo que diga una sesión vieja no cuenta
    r.onstart = r.onaudiostart = mia(() => { arranco = anduvo = true; parar("arranque");
      if (!quiere) return;
      alEstado("escuchando", toque);
      if (toque && !relojes.silencio) poner("silencio", NADA, cortar);
    });
    r.onresult = mia((e) => {
      actual = Array.from(e.results).map((x) => x[0].transcript.trim()).filter(Boolean).join(" ");
      alOir(texto());
      if (toque && quiere) poner("silencio", SILENCIO, cortar);
    });
    r.onerror = mia((e) => {
      if (e.error === "language-not-supported" && idiomas.length > 1) idiomas.shift();
      else if (e.error === "not-allowed" || e.error === "service-not-allowed") { aviso = "El micrófono está bloqueado. Dale permiso, o abrí el link en Chrome."; quiere = false; }
      else if (e.error === "audio-capture") { aviso = "No encuentro el micrófono."; quiere = false; }
      else if (e.error === "network") { aviso = "El micrófono necesita internet. Probá de nuevo."; quiere = false; }
    });
    r.onend = mia(() => {
      rec = null; firme = texto(); actual = "";
      if (!quiere || (toque && firme)) return terminar();
      poner("abrir", 80, abrir); // cortó solo, pero todavía está hablando: sigue
    });
    rec = r;
    try { r.start(); } catch { rec = null; poner("abrir", 200, abrir); }
  }

  function cortar() {
    if (!quiere) return;
    quiere = false; cerrando = true;
    parar("silencio"); parar("arranque");
    if (!rec) return terminar();
    alEstado("cerrando");
    poner("cola", COLA, () => { try { rec?.stop(); } catch {} });
    poner("cierre", COLA + CIERRE, terminar); // si nunca avisa que terminó, se manda lo que haya
  }

  function terminar() {
    Object.keys(relojes).forEach(parar);
    const dicho = texto(), a = aviso;
    soltarSesion();
    quiere = toque = cerrando = false; firme = actual = aviso = "";
    alEstado("quieto", dicho ? "" : a || "No te escuché. Tocá el micrófono y hablá cuando se ponga rojo.");
    if (dicho) alMandar(dicho);
  }

  function pasarAToque() {
    toque = true;
    if (!arranco) return; // el silencio se cuenta desde que escucha, no desde el cartel del permiso
    alEstado("escuchando", true);
    poner("silencio", texto() ? SILENCIO : NADA, cortar);
  }

  return {
    apretar() {
      if (cerrando) return;
      if (quiere) return cortar(); // segundo toque: mandar
      quiere = true; toque = arranco = false; firme = actual = aviso = ""; t0 = Date.now();
      alEstado("abriendo");
      const roto = () => { aviso = "El micrófono no arranca. Abrí el link en Chrome, o escribilo."; terminar(); };
      poner("arranque", ARRANQUE, () => {
        if (anduvo) return roto();
        alEstado("abriendo", "Si aparece un cartel, tocá Permitir.");
        poner("arranque", PERMISO - ARRANQUE, roto);
      });
      abrir();
    },
    soltar() {
      if (!quiere || toque) return;
      if (Date.now() - t0 < TOQUE) pasarAToque(); else cortar();
    },
    // El celular se quedó con el dedo (un cartel de permiso, una notificación): se sigue escuchando.
    interrumpir() { if (quiere && !toque) pasarAToque(); },
    cancelar() {
      quiere = cerrando = toque = false;
      Object.keys(relojes).forEach(parar);
      soltarSesion();
      firme = actual = aviso = "";
      alEstado("quieto", "");
    },
  };
}
