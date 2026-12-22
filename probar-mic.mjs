// El micrófono, con un reconocedor de mentira y el reloj a mano: node probar-mic.mjs
import assert from "node:assert";
import { mock } from "node:test";
import { crearMic } from "./mic.mjs";

mock.timers.enable({ apis: ["setTimeout", "Date"] });
const pasa = (ms) => mock.timers.tick(ms);
const armar = (android) => {
  const s = { sesiones: [], mandado: [], estado: "", aviso: "", fallaStart: 0 };
  class Reconocer {
    constructor() { s.sesiones.push(this); }
    start() { if (s.fallaStart) { s.fallaStart--; throw new Error("InvalidStateError"); } }
    stop() { this.parado = true; }
    abort() {}
    oye(...t) { this.onresult({ results: t.map((x) => [{ transcript: x }]) }); }
  }
  s.mic = crearMic({ Reconocer, android, alEstado: (e, x) => { s.estado = e; s.aviso = x; }, alOir: () => {}, alMandar: (t) => s.mandado.push(t) });
  s.ult = () => s.sesiones.at(-1);
  return s;
};

// Mantener y soltar; el celular nunca da el texto final ni avisa que terminó. Y se puede volver a usar.
let s = armar(true);
s.mic.apretar(); s.ult().onstart(); assert.equal(s.estado, "escuchando");
s.ult().oye("soy el primo"); pasa(1000); s.ult().oye("soy el primo del DJ"); s.mic.soltar(); pasa(2000);
assert.deepEqual([s.mandado, s.estado], [["soy el primo del DJ"], "quieto"]);
s.mic.apretar(); s.ult().onstart(); s.ult().oye("dale"); pasa(500); s.mic.soltar(); pasa(300); s.ult().onend();
assert.deepEqual(s.mandado, ["soy el primo del DJ", "dale"]);

// Android corta en una pausa mientras sigue apretado: junta las dos partes y no manda antes.
s = armar(true);
s.mic.apretar(); s.ult().onstart(); s.ult().oye("traje a mi abuela"); pasa(900); s.ult().onend(); pasa(100);
assert.deepEqual([s.sesiones.length, s.mandado.length], [2, 0]);
s.ult().onstart(); s.ult().oye("y a mi perro"); s.mic.soltar(); pasa(250); s.ult().onend();
assert.deepEqual(s.mandado, ["traje a mi abuela y a mi perro"]);

// Un toque corto: escucha y manda solo al callarse.
s = armar(false);
s.mic.apretar(); pasa(100); s.mic.soltar(); s.ult().onstart(); s.ult().oye("hola"); pasa(1000);
s.ult().oye("hola", "me olvidé la cédula"); pasa(1700); assert.equal(s.mandado.length, 0);
pasa(150); pasa(250); s.ult().onend(); assert.deepEqual(s.mandado, ["hola me olvidé la cédula"]);

// El navegador no deja arrancar porque el anterior no terminó: insiste.
s = armar(true);
s.fallaStart = 1; s.mic.apretar(); pasa(250); assert.equal(s.sesiones.length, 2);
s.ult().onstart(); s.ult().oye("ahora sí"); pasa(300); s.mic.soltar(); pasa(2000); assert.deepEqual(s.mandado, ["ahora sí"]);

// Aparece el cartel de permiso y se pierde el dedo: sigue escuchando.
s = armar(true);
s.mic.apretar(); pasa(600); s.mic.interrumpir(); s.ult().onstart(); s.ult().oye("permiso"); pasa(2100); s.ult().onend();
assert.deepEqual(s.mandado, ["permiso"]);

// Tarda 12 segundos en aceptar el permiso con un toque: igual escucha y manda.
s = armar(true);
s.mic.apretar(); pasa(100); s.mic.soltar(); pasa(12000); s.ult().onstart(); assert.equal(s.estado, "escuchando");
pasa(3000); s.ult().oye("al fin"); pasa(2100); s.ult().onend(); assert.deepEqual(s.mandado, ["al fin"]);

// Lo que no tiene arreglo, se avisa.
s = armar(true); s.mic.apretar(); pasa(4100); assert.deepEqual([s.estado, /Permitir/.test(s.aviso)], ["abriendo", true]);
pasa(16000); assert.equal(s.estado, "quieto"); assert.match(s.aviso, /no arranca/);
s = armar(true); s.mic.apretar(); s.ult().onerror({ error: "not-allowed" }); s.ult().onend(); assert.match(s.aviso, /bloqueado/);
s = armar(true); s.mic.apretar(); s.ult().onstart(); pasa(800); s.mic.soltar(); pasa(2000);
assert.match(s.aviso, /No te escuché/); assert.equal(s.mandado.length, 0);

// Volver al inicio mientras escucha: no manda nada después.
s = armar(true); s.mic.apretar(); const vieja = s.ult(); vieja.onstart(); vieja.oye("fantasma"); s.mic.cancelar(); vieja.onend(); pasa(5000);
assert.equal(s.mandado.length, 0);

mock.timers.reset();
console.log("micrófono: bien");
