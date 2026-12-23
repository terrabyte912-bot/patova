// Los ojos vivos: sobre la foto va otra capa que tapa la pupila dibujada, pinta una que se mueve y baja un párpado.
// La respiración es CSS (index.html). Los ojos de cada foto los encuentra arte/buscar-ojos.py; si una no está, queda quieta.
import ojos from "./ojos.mjs?v=9";

const entre = (a, b) => a + Math.random() * (b - a);

// Dónde va la pupila si mira para (x, y), de -1 a 1. (0, 0) es como la dibujaron: mirándote. Nunca se sale del ojo.
export function pupila(e, x, y) {
  const xs = e.borde.map((p) => p[0]), ys = e.borde.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.max(1, (x1 - x0) / 2 - e.r - 5), ry = Math.max(1, (y1 - y0) / 2 - e.r - 5);
  if (!x && !y) return [e.x, e.y];
  const px = e.x + x * rx, py = e.y + y * ry, lejos = Math.max(1, Math.hypot((px - cx) / rx, (py - cy) / ry));
  return [cx + (px - cx) / lejos, cy + (py - cy) / lejos];
}

export function vivo(svg) {
  let pedidas = 0, mostrada = 0, estos = [], hacia = [0, 0], fija = null;

  function mirar(x, y) {
    hacia = [x, y];
    svg.querySelectorAll(".pupila").forEach((g, i) => {
      const [px, py] = pupila(estos[i], x, y);
      g.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px)`;
    });
  }

  function dibujar(foto, w, h, clave) {
    estos = ojos[clave] || [];
    svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
    svg.innerHTML = `<image href="${foto}" width="${w}" height="${h}"/>` + estos.map((e, i) => {
      const borde = e.borde.join(" "), xs = e.borde.map((p) => p[0]), ys = e.borde.map((p) => p[1]);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), alto = y1 - y0 + 6, medio = y0 + alto * 0.55;
      return `<clipPath id="${svg.id}-ojo${i}"><polygon points="${borde}"/></clipPath>
        <g clip-path="url(#${svg.id}-ojo${i})">
          <circle cx="${e.x}" cy="${e.y}" r="${e.r + 2.5}" fill="${e.blanco}"/>
          <g class="pupila"><circle r="${e.r}" fill="#111"/>${e.luz ? `<circle r="${e.r * 0.34}" fill="#fff"/>` : ""}</g>
          <polygon class="parpado" points="${borde}" fill="${e.piel}" stroke="#1a1210" stroke-width="7" style="--alto:${-alto}px"/>
        </g>
        <g class="cerrado"><polygon points="${borde}" fill="${e.piel}" stroke="${e.piel}" stroke-width="${(x1 - x0) * 0.1}"/>
          <path d="M${x0 + 2} ${medio}Q${(x0 + x1) / 2} ${medio + alto * 0.45} ${x1 - 2} ${medio}" fill="none" stroke="#1a1210" stroke-width="${(x1 - x0) * 0.07}"/></g>`;
    }).join("");
    mirar(...hacia);
  }

  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    (function pestanear() {
      svg.classList.add("cierra");
      setTimeout(() => svg.classList.remove("cierra"), 130);
      setTimeout(pestanear, Math.random() < 0.15 ? 320 : entre(2000, 6000)); // a veces, dos seguidas
    })();
    (function pasear(teMira) {
      if (!fija) teMira ? mirar(0, 0) : mirar(entre(-1, 1), entre(-0.6, 0.6));
      setTimeout(pasear, teMira ? entre(1500, 4000) : entre(400, 1200), !teMira);
    })(true);
  }

  return {
    // Cambia la foto recién cuando está lista, así no parpadea en blanco. Si se piden varias, nunca vuelve a una más vieja.
    async poner(foto) {
      const n = ++pedidas;
      const img = new Image();
      img.src = foto;
      try { await img.decode(); } catch { return; }
      if (n < mostrada) return;
      mostrada = n;
      dibujar(foto, img.naturalWidth, img.naturalHeight, foto.split("/").pop().replace(".webp", ""));
    },
    fijar(x, y) { fija = true; mirar(x, y); }, // mira ahí hasta que lo suelten
    soltar() { fija = null; mirar(0, 0); },
  };
}
