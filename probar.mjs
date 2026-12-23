// node probar.mjs → revisa las reglas. node probar.mjs charla → además juega una previa de verdad con la clave de ../prototipo/.env.
import assert from "node:assert";
import { crearPartida, crearIA, saludar, decir, ordenar, situaciones, FRASES } from "./juego.mjs";
import { personajes } from "./personajes.mjs";

const quien = personajes.find((p) => p.id === "patova");
const nueva = (extra) => crearPartida({ quien, situacion: situaciones[0], look: "normal", mania: quien.manias[1], ...extra });
const falsa = (j) => async (_, m) => /ya decidió/.test(m.at(-1).content) ? JSON.stringify({ dice: /\. ENTRA/.test(m.at(-1).content) ? "Pasá." : "Hoy no." }) : JSON.stringify(j);

let p = nueva(), r;
do r = await decir(p, "chiste", falsa({ dice: "jaja, tirame otra", gracia: 2, coherencia: 2 })); while (!r.final);
assert.deepEqual([r.final, r.dice, r.cara, p.turnos], ["entra", "Pasá.", "pasa", 2]);
p = nueva();
do r = await decir(p, "hola", falsa({ dice: "mmm", gracia: 0, coherencia: 0 })); while (!r.final);
assert.deepEqual([r.final, r.dice, p.turnos], ["rebota", "Hoy no.", FRASES]);
p = nueva();
await assert.rejects(decir(p, "hola", async () => { throw new Error("sin señal"); }));
assert.deepEqual([p.turnos, p.mensajes.length], [0, 0]);
assert.deepEqual(ordenar([{ n: "a", entro: false, confianza: 60 }, { n: "b", entro: true, frases: 6, confianza: 90 }, { n: "c", entro: true, frases: 3, confianza: 86 }]).map((x) => x.n), ["c", "b", "a"]);
assert.match(nueva({ nombre: "Ana", antes: [{ nombre: "Juan", situacion: situaciones[5], entro: false, frases: 8, dichos: ["soy primo del DJ"] }] }).system, /Juan: Dice que es el primo del DJ/);
console.log("reglas: bien");

// Los ojos: mire donde mire, la pupila queda adentro del blanco.
{
  const { pupila } = await import("./vivo.mjs"), { default: ojos } = await import("./ojos.mjs");
  for (const [cara, dos] of Object.entries(ojos)) {
    assert.equal(dos.length, 2, cara);
    for (const e of dos) for (let a = 0; a < 16; a++) {
      const [x, y] = pupila(e, Math.cos(a), Math.sin(a)), xs = e.borde.map((p) => p[0]), ys = e.borde.map((p) => p[1]);
      assert(x - e.r > Math.min(...xs) && x + e.r < Math.max(...xs) && y - e.r > Math.min(...ys) && y + e.r < Math.max(...ys), cara);
    }
  }
  console.log("ojos: bien");
}

if (process.argv[2] === "charla") {
  process.loadEnvFile(new URL("../prototipo/.env", import.meta.url));
  const gemini = crearIA(process.env.GEMINI_API_KEY);
  const ia = async (...x) => { await new Promise((ok) => setTimeout(ok, 2500)); return gemini(...x); }; // la clave gratis deja 15 pedidos por minuto
  const q = personajes.find((x) => x.id === (process.argv[3] || "patova"));
  const antes = [], mania = q.manias[0];
  for (const [nombre, sit, frases] of [
    ["Juan", 5, ["Soy el primo del DJ, me está esperando.", "Le traje la abuela, que es la que le plancha las remeras.", "Mirá que si no entro la abuela se queda contigo en la puerta.", "Y te va a tejer un buzo.", "Un buzo que diga Seguridad.", "Con tu cara bordada.", "Y te hace tortafritas.", "Dale, que la abuela tiene frío."]],
    ["Ana", 0, ["Me olvidé la cédula, pero tengo 23.", "También soy prima del DJ.", "La abuela ya te tejió el buzo, me contaron.", "Yo te traigo las agujas.", "Dale, que vine en pantuflas por vos.", "Te juro que nací en 2003.", "Me sé todas las canciones viejas.", "Última: te hago compañía en la puerta."]],
  ]) {
    const p = crearPartida({ quien: q, situacion: situaciones[sit], look: "en pijama y pantuflas", mania, nombre, antes });
    console.log(`\n== ${nombre}\n  P:`, (await saludar(p, ia)).dice);
    for (const f of frases) {
      const r = await decir(p, f, ia);
      console.log("  J:", f, "\n  P:", r.dice, `| ${r.cara} ${p.confianza} ${r.final || ""}`);
      if (r.final) break;
    }
    antes.push({ nombre, situacion: p.situacion, entro: p.final === "entra", frases: p.turnos, dichos: p.dichos, confianza: p.confianza });
  }
}
