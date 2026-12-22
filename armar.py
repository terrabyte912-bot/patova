# Prepara la web: caras en WebP, el fondo y los personajes que ya tienen fotos.
# Correr de nuevo cada vez que un personaje estrena fotos: python -I armar.py
import pathlib, shutil
from PIL import Image
web = pathlib.Path(__file__).resolve().parent
labia = web.parent
caras = ["neutro", "sospecha", "sonrisa", "risa", "enojado", "pasa"]
(web / "caras").mkdir(exist_ok=True)
listos = []
for f in sorted((labia / "arte/web").glob("*.png")):
    parte, cara = f.stem.rsplit("-", 1)
    quien = "patova" if parte.isdigit() else parte  # las del Patova se llaman 01-neutro…
    if cara not in caras: continue
    Image.open(f).save(web / "caras" / f"{quien}-{cara}.webp", quality=82, method=6)
    listos.append((quien, cara))
ids = sorted({q for q, _ in listos if all((q, c) in listos for c in caras)})
shutil.copy(labia / "arte/fondos/puerta-boliche.svg", web / "fondo.svg")
shutil.copy(labia / "prototipo/personajes.mjs", web / "personajes.mjs")
(web / "listos.mjs").write_text(f"// Lo escribe armar.py: los que tienen las 6 caras.\nexport default {ids!r};\n", encoding="utf8")
print(ids, round(sum(f.stat().st_size for f in (web / "caras").iterdir()) / 1e6, 1), "MB")
