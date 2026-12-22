// El micrófono, con una grabación de mentira y el reloj a mano: node probar-mic.mjs
import assert from "node:assert";
import { mock } from "node:test";
import { crearMic, aWav } from "./mic.mjs";

mock.timers.enable({ apis: ["setTimeout", "Date"] });
const respiro = async () => { for (let i = 0; i < 10; i++) await null; };
const pasa = async (ms) => { mock.timers.tick(ms); await respiro(); };
const armar = ({ wav = "voz", error, demora = false } = {}) => {
  const s = { mandado: [], estado: "", aviso: "", abiertos: 0, veces: 0 };
  s.mic = crearMic({
    grabar: async (n) => {
      s.veces++; s.nivel = n;
      if (demora) await new Promise((ok) => { s.permitir = ok; });
      if (error) throw Object.assign(new Error(), { name: error });
      s.abiertos++;
      return { terminar: async () => { s.abiertos--; return wav; }, cancelar: () => { s.abiertos--; } };
    },
    alEstado: (e, x) => { s.estado = e; s.aviso = x; }, alMandar: (w) => s.mandado.push(w),
  });
  s.suena = async (v, ms) => { for (let t = 0; t < ms; t += 100) { s.nivel(v); await pasa(100); } };
  return s;
};

// Mantener y soltar, diez veces seguidas: siempre manda y siempre suelta el micrófono.
let s = armar();
for (let i = 1; i <= 10; i++) {
  s.mic.apretar(); await respiro(); assert.equal(s.estado, "escuchando");
  await s.suena(0.1, 1000); s.mic.soltar(); assert.equal(s.estado, "cerrando"); await pasa(300);
  assert.deepEqual([s.mandado.length, s.estado, s.abiertos], [i, "quieto", 0]);
}

// Un toque: manda solo al callarse, también con música de fondo. Un segundo toque manda en el momento.
for (const fondo of [0.001, 0.05]) {
  s = armar(); s.mic.apretar(); await respiro(); await pasa(100); s.mic.soltar();
  await s.suena(fondo, 500); await s.suena(0.2, 1500); await s.suena(fondo, 1200); assert.equal(s.mandado.length, 0);
  await s.suena(fondo, 700); assert.equal(s.mandado.length, 1);
}
s = armar(); s.mic.apretar(); await respiro(); await pasa(100); s.mic.soltar(); await s.suena(0.2, 600); s.mic.apretar(); await pasa(300); s.mic.soltar();
assert.deepEqual([s.mandado.length, s.estado], [1, "quieto"]);

// Suelta mientras está el cartel del permiso: cuando lo acepta, escucha.
s = armar({ demora: true }); s.mic.apretar(); await pasa(5000); assert.match(s.aviso, /Permitir/); s.mic.soltar();
s.permitir(); await respiro(); assert.deepEqual([s.estado, s.aviso], ["escuchando", true]);

// Se va al inicio, escuchando o con el cartel abierto: no manda nada y suelta el micrófono.
s = armar(); s.mic.apretar(); await respiro(); s.mic.cancelar(); await pasa(30000); assert.deepEqual([s.mandado.length, s.abiertos], [0, 0]);
s = armar({ demora: true }); s.mic.apretar(); s.mic.cancelar(); s.permitir(); await respiro(); assert.deepEqual([s.estado, s.abiertos], ["quieto", 0]);

// Lo que no tiene arreglo, se avisa, y se puede volver a intentar.
s = armar({ error: "NotAllowedError" }); s.mic.apretar(); await respiro(); assert.match(s.aviso, /bloqueado/); s.mic.apretar(); assert.equal(s.veces, 2);
s = armar({ wav: null }); s.mic.apretar(); await respiro(); await pasa(500); s.mic.soltar(); await pasa(300); assert.match(s.aviso, /No te escuché/); assert.equal(s.mandado.length, 0);
s = armar(); s.mic.apretar(); await respiro(); await pasa(20000); await pasa(300); assert.equal(s.mandado.length, 1); // tope de tiempo

// El WAV: silencio o demasiado corto no se manda.
const tono = Float32Array.from({ length: 16000 }, (_, i) => Math.sin(i / 8) * 0.2);
assert.equal(Buffer.from(aWav(tono), "base64").toString("latin1", 0, 4), "RIFF");
assert.equal(Buffer.from(aWav(tono), "base64").length, 32044);
assert.equal(aWav(new Float32Array(16000)), null); assert.equal(aWav(tono.subarray(0, 2000)), null);

mock.timers.reset();
console.log("micrófono: bien");
