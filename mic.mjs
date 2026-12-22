// El micrófono: graba la voz y la entrega como WAV; después la IA la pasa a texto (oir, en juego.mjs).
// No usa el reconocimiento de voz del navegador: en los celulares andaba una vez y después se trababa.
// Dos formas de usarlo: mantener apretado y soltar, o tocar una vez, hablar y listo.
const TOQUE = 350;     // menos que esto es un toque, no mantener
const COLA = 250;      // al soltar se graba un poquito más, para no cortar la última palabra
const SILENCIO = 1500; // con un toque: silencio después de hablar → se manda solo
const NADA = 8000;     // con un toque: si no dijo nada en este rato, se corta
const MAXIMO = 20000;  // ninguna frase dura más que esto

const AVISOS = {
  NotAllowedError: "El micrófono está bloqueado. Dale permiso, o abrí el link en Chrome.",
  NotFoundError: "No encuentro el micrófono.",
  NotReadableError: "Otra app está usando el micrófono. Cerrala y probá de nuevo.",
};
const NO_TE_ESCUCHE = "No te escuché. Hablá cuando el botón se ponga rojo.";

// grabar(alNivel) → { terminar(): WAV en base64 o null si no se oyó nada, cancelar() }.
// alEstado(estado, extra): "abriendo" | "escuchando" | "cerrando" | "quieto".
export function crearMic({ grabar, alEstado, alNivel = () => {}, alMandar }) {
  let turno = 0, estado = "quieto", toque = false, grabacion = null, t0 = 0, relojes = [];
  let piso = 1, techo = 0, ultimaVoz = 0, empezo = 0;
  const poner = (ms, f) => relojes.push(setTimeout(f, ms));
  const limpiar = () => { relojes.forEach(clearTimeout); relojes = []; };
  const pasar = (e, extra) => { estado = e; alEstado(e, extra); };

  // Con un toque: el silencio se mide contra lo que se viene oyendo, porque en un boliche nunca hay silencio de verdad.
  function nivel(v) {
    if (estado !== "escuchando") return;
    alNivel(v);
    const ahora = Date.now();
    piso = Math.min(piso, v); techo = Math.max(techo, v);
    if (v > piso + (techo - piso) * 0.3 && techo > 0.01) ultimaVoz = ahora;
    if (!toque) return;
    const hablo = techo > 0.01 && techo > piso * 2.5;
    if (hablo ? ahora - ultimaVoz > SILENCIO : ahora - empezo > NADA) cortar();
  }

  async function abrir() {
    const mio = ++turno;
    toque = false; t0 = Date.now(); piso = 1; techo = 0;
    pasar("abriendo");
    poner(4000, () => { if (estado === "abriendo") alEstado("abriendo", "Si aparece un cartel, tocá Permitir."); });
    let g;
    try { g = await grabar((v) => { if (mio === turno) nivel(v); }); } catch (e) {
      if (mio !== turno) return;
      limpiar();
      return pasar("quieto", AVISOS[e.name] || "El micrófono no arranca. Abrí el link en Chrome, o escribilo.");
    }
    if (mio !== turno) return g.cancelar(); // mientras tanto se fue al inicio
    limpiar();
    grabacion = g; empezo = ultimaVoz = Date.now();
    pasar("escuchando", toque);
    poner(MAXIMO, cortar);
  }

  function cortar() {
    if (estado !== "escuchando") return;
    const mio = turno, g = grabacion;
    limpiar(); grabacion = null;
    pasar("cerrando");
    poner(COLA, async () => {
      let wav = null;
      try { wav = await g.terminar(); } catch {}
      if (mio !== turno) return;
      pasar("quieto", wav ? "" : NO_TE_ESCUCHE);
      if (wav) alMandar(wav);
    });
  }

  return {
    apretar() {
      if (estado === "quieto") abrir();
      else if (estado === "escuchando" && toque) cortar(); // segundo toque: mandar
    },
    soltar() {
      // Un toque corto, o soltó antes de que el micrófono abriera (el cartel del permiso): se sigue escuchando.
      if (estado === "abriendo") toque = true;
      else if (estado === "escuchando" && !toque) {
        if (Date.now() - t0 >= TOQUE) return cortar();
        toque = true;
        pasar("escuchando", true);
      }
    },
    interrumpir() { // el celular se quedó con el dedo (una notificación): se sigue escuchando
      if (estado === "abriendo") toque = true;
      else if (estado === "escuchando" && !toque) { toque = true; pasar("escuchando", true); }
    },
    cancelar() {
      turno++;
      limpiar();
      grabacion?.cancelar(); grabacion = null;
      pasar("quieto", "");
    },
  };
}

// ---- La grabación de verdad (solo en el navegador) ----
export const hayMicro = () => Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

export async function grabar(alNivel) {
  const pista = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const cinta = new MediaRecorder(pista), partes = [];
  cinta.ondataavailable = (e) => { if (e.data.size) partes.push(e.data); };
  // El medidor de volumen. Si el navegador no lo deja, se graba igual y se manda con otro toque.
  let ctx = null, medidor = 0;
  try {
    ctx = new AudioContext();
    ctx.resume?.().catch(() => {});
    const a = ctx.createAnalyser(); a.fftSize = 2048;
    ctx.createMediaStreamSource(pista).connect(a);
    const m = new Float32Array(a.fftSize);
    medidor = setInterval(() => { a.getFloatTimeDomainData(m); alNivel(volumen(m)); }, 80);
  } catch {}
  // Se suelta siempre el micrófono: abierto, el celular baja el volumen de la voz del patovica.
  const soltar = () => { clearInterval(medidor); pista.getTracks().forEach((t) => t.stop()); ctx?.close().catch(() => {}); };
  cinta.start(250);
  return {
    async terminar() {
      await new Promise((ok) => { cinta.onstop = ok; setTimeout(ok, 1500); try { cinta.stop(); } catch { ok(); } });
      soltar();
      if (!partes.length) return null;
      const datos = await new Blob(partes, { type: cinta.mimeType }).arrayBuffer();
      const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(datos); // lo deja en 16 kHz
      return aWav(audio.getChannelData(0));
    },
    cancelar() { try { cinta.stop(); } catch {} soltar(); },
  };
}

function volumen(m) { let s = 0; for (const x of m) s += x * x; return Math.sqrt(s / m.length); }

// De muestras a WAV en base64. Si no hay nada que se parezca a una voz, null: ni se gasta el pedido.
export function aWav(m, hz = 16000) {
  let pico = 0;
  for (let i = 0; i < m.length; i += 800) pico = Math.max(pico, volumen(m.subarray(i, i + 800)));
  if (m.length < hz * 0.3 || pico < 0.004) return null;
  const v = new DataView(new ArrayBuffer(44 + m.length * 2));
  const letras = (p, t) => [...t].forEach((c, i) => v.setUint8(p + i, c.charCodeAt(0)));
  letras(0, "RIFF"); v.setUint32(4, 36 + m.length * 2, true); letras(8, "WAVEfmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, hz, true); v.setUint32(28, hz * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  letras(36, "data"); v.setUint32(40, m.length * 2, true);
  m.forEach((x, i) => v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, x)) * 32767, true));
  const b = new Uint8Array(v.buffer);
  let s = "";
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return btoa(s);
}
