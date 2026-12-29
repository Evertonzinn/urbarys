#!/usr/bin/env python3
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path, PurePosixPath

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path.home() / "Downloads" / "pwa"
TARGET = ROOT / "assets" / "city3d"
CATEGORIES = {
    "house": (r"house|home|residen|suburb|villa|cottage|bungalow", 4),
    "tower": (r"apartment|tower|skyscraper|highrise|residential|condo", 4),
    "shop": (r"shop|store|market|commercial|retail|restaurant|cafe", 3),
    "factory": (r"factory|industry|industrial|warehouse|plant", 3),
    "workshop": (r"workshop|garage|construction|building_site", 2),
    "power": (r"power|electric|generator|energy", 2),
    "water": (r"water_tower|water_plant|waterworks", 2),
    "sewage": (r"sewage|wastewater|treatment", 2),
}
STOP = re.compile(r"road|street|traffic|wheel|lamp|tree|person|character|fence|sign|prop|bench|floor|wall|trim|roof|column|brick|window|door|rail", re.I)
def safe_name(name):
    return re.sub(r"[^a-z0-9_-]+", "_", Path(name).stem.lower()).strip("_")

def main():
    packs = sorted(SOURCE.glob("kit-cidade-lowpoly*.zip"))
    if not packs:
        packs = sorted((ROOT / "assets" / "importados").glob("kit-cidade-lowpoly*.zip"))
    if not packs:
        raise SystemExit("Não encontrei kit-cidade-lowpoly-main.zip em ~/Downloads/pwa ou assets/importados.")
    archive = packs[0]
    files = []
    with zipfile.ZipFile(archive) as z:
        for entry in z.infolist():
            p = PurePosixPath(entry.filename)
            if entry.is_dir() or p.suffix.lower() != ".glb" or entry.file_size > 15_000_000:
                continue
            name = safe_name(p.name)
            if not name or STOP.search(name):
                continue
            files.append((entry, name))
        files.sort(key=lambda item: (len(item[1]), item[1]))
        selected = {}
        for category, (pattern, count) in CATEGORIES.items():
            candidates = [(item,name) for item,name in files if re.search(pattern, name, re.I)]
            selected[category] = candidates[:count]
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
    print(f"Total: {current/1_000_000:.1f} MB · nenhum arquivo existente do jogo foi sobrescrito.")
    if not catalog:
        print("Nenhum nome de modelo correspondeu às categorias. Envie a lista de nomes .glb para seleção.")
if __name__ == "__main__":
    main()
