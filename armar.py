# Prepara la web: caras en WebP, el fondo y los personajes que ya tienen fotos.
# Correr de nuevo cada vez que un personaje estrena fotos: python -I armar.py
import pathlib, shutil
from PIL import Image
web = pathlib.Path(__file__).resolve().parent
labia = web.parent


def centrar(im):
    """Agrega aire de un lado para que el cuerpo (no la lanza ni el brazo estirado) quede en el medio."""
    im = im.convert("RGBA")
    a, (w, h) = im.getchannel("A"), im.size
    def medio(desde, hasta):  # la columna que parte en dos lo pintado de esa franja
        fila = a.crop((0, int(h * desde), w, int(h * hasta))).resize((w, 1), Image.BOX).tobytes()
        total, suma = sum(fila), 0
        for x, v in enumerate(fila):
            suma += v
            if suma >= total / 2: return x
    eje = (medio(.02, .25) + medio(.3, .6)) // 2
    lado = max(eje, w - eje)
    nueva = Image.new("RGBA", (lado * 2, h))
    nueva.paste(im, (lado - eje, 0))
    return nueva


caras = ["neutro", "sospecha", "sonrisa", "risa", "enojado", "pasa"]
(web / "caras").mkdir(exist_ok=True)
listos = []
for f in sorted((labia / "arte/web").glob("*.png")):
    parte, cara = f.stem.rsplit("-", 1)
    quien = "patova" if parte.isdigit() else parte  # las del Patova se llaman 01-neutro…
    if cara not in caras: continue
    centrar(Image.open(f)).save(web / "caras" / f"{quien}-{cara}.webp", quality=82, method=2)
    listos.append((quien, cara))
ids = sorted({q for q, _ in listos if all((q, c) in listos for c in caras)})
shutil.copy(labia / "arte/fondos/puerta-boliche.svg", web / "fondo.svg")
shutil.copy(labia / "prototipo/personajes.mjs", web / "personajes.mjs")
(web / "listos.mjs").write_text(f"// Lo escribe armar.py: los que tienen las 6 caras.\nexport default {ids!r};\n", encoding="utf8")
print(ids, round(sum(f.stat().st_size for f in (web / "caras").iterdir()) / 1e6, 1), "MB")
