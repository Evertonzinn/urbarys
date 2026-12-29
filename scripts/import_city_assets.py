#!/usr/bin/env python3
import json
import re
import shutil
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path.home() / "Downloads" / "pwa"
TARGET = ROOT / "assets" / "city3d"
CATEGORIES = {
    "house": ["casa_economica", "casa_media", "casa_alto_padrao", "predio_apartamentos"],
    "tower": ["predio_economico", "predio_apartamentos", "predio_alto", "predio_misto"],
    "shop": ["loja_simples", "loja_esquina", "mercado", "shopping"],
    "factory": ["fabrica", "galpao", "serraria"],
    "workshop": ["oficina", "marmoraria", "olaria"],
    "power": ["subestacao", "termeletrica", "usina_solar"],
    "water": ["caixa_dagua", "eta", "reservatorio"],
    "sewage": ["ete", "biodigestor"],
    "park": ["parque", "praca", "parquinho"],
    "construction": ["canteiro_obras", "canteiro_obras_grande"],
    "police": ["policia"],
    "school": ["escola"],
    "hospital": ["hospital"],
    "fire": ["bombeiros"],
    "streetlight": ["poste_luz", "poste_solar", "poste_energia"],
    "bus_stop": ["ponto_onibus"],
    "bus_terminal": ["rodoviaria"],
    "terrain": ["grama", "arvores_mata", "arbustos", "morro"],
}
def safe_name(name):
    return re.sub(r"[^a-z0-9_-]+", "_", Path(name).stem.lower()).strip("_")

def main():
    packs = sorted(SOURCE.glob("kit-cidade-lowpoly*.zip"))
    if not packs:
        packs = sorted((ROOT / "assets" / "importados").glob("kit-cidade-lowpoly*.zip"))
    if not packs:
        raise SystemExit("Não encontrei kit-cidade-lowpoly-main.zip em ~/Downloads/pwa ou assets/importados.")
    archive = packs[0]
    with zipfile.ZipFile(archive) as z:
        available = {}
        for entry in z.infolist():
            if entry.is_dir() or PurePosixPath(entry.filename).suffix.lower() != ".glb":
                continue
            if entry.file_size > 15_000_000:
                continue
            available[safe_name(PurePosixPath(entry.filename).name)] = entry
        selected = {}
        for category, names in CATEGORIES.items():
            selected[category] = [(available[name], name) for name in names if name in available]
        TOTAL_LIMIT = 70_000_000
        current = 0
        catalog = {}
        TARGET.mkdir(parents=True, exist_ok=True)
        for category, candidates in selected.items():
            paths = []
            for item, name in candidates:
                if current + item.file_size > TOTAL_LIMIT: continue
                dest = TARGET / (category + "-" + name + ".glb")
                if not dest.exists() or dest.stat().st_size != item.file_size:
                    with z.open(item) as source, dest.open("wb") as output:
                        shutil.copyfileobj(source, output)
                current += item.file_size
                paths.append("./assets/city3d/" + dest.name)
            if paths:
                catalog[category] = paths
        licenses = [x for x in z.infolist() if PurePosixPath(x.filename).name.lower() in ("license","license.txt","licence.txt")]
        for lic in licenses:
            text = z.read(lic)[:100000]
            (TARGET / "LICENSE-source.txt").write_bytes(text)
            break
    manifest = ROOT / "assets" / "city3d" / "catalog.json"
    manifest.write_text(json.dumps({"version":1,"models":catalog},ensure_ascii=False,indent=2) + "\n",encoding="utf-8")
    print("Catálogo:", manifest)
    for category, paths in catalog.items():
        print(f"  {category}: {len(paths)} modelo(s)")
    print(f"Total: {current/1_000_000:.1f} MB · arquivos existentes preservados.")
    if not catalog:
        print("Nenhum nome de modelo correspondeu às categorias. Envie a lista de nomes .glb para seleção.")
if __name__ == "__main__":
    main()
