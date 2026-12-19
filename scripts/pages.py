"""Stage only the self-contained workbench and its licenses for GitHub Pages."""
from base64 import b64decode
from codecs import BOM_UTF8
import json
from pathlib import Path
from tempfile import TemporaryDirectory

from release import ROOT, check_distribution


def site_files():
    check_distribution()
    files = {"index.html": (ROOT / "Forma.html").read_bytes()}
    for name in ("LICENSE", "THIRD_PARTY_NOTICES"):
        files[name] = (ROOT / name).read_bytes()
    for name, data in files.items():
        if data.startswith(BOM_UTF8):
            raise SystemExit(f"Unexpected UTF-8 BOM in {name}")
        data.decode("utf-8")

    html = files["index.html"].decode("utf-8")
    marker = "<script>window.FORMA_BUNDLE="
    if html.count(marker) != 1 or "<script src=" in html or 'rel="stylesheet"' in html:
        raise SystemExit("Expected a self-contained workbench")
    bundle, _ = json.JSONDecoder().raw_decode(html.split(marker, 1)[1])
    web = ROOT / "web"
    if (bundle["source"] != (web / "worker.js").read_text(encoding="utf-8")
            or bundle["assets"]["js"] != (web / "engine/forma.mjs").read_text(encoding="utf-8")
            or b64decode(bundle["assets"]["wasm"], validate=True) != (web / "engine/forma.wasm").read_bytes()):
        raise SystemExit("Offline worker or engine differs from the distributed files")
    return files


def main():
    files = site_files()
    build = ROOT / "_build"
    site = build / "pages"
    if build.is_symlink() or site.is_symlink():
        raise SystemExit("Refusing a linked staging directory")
    site.mkdir(parents=True, exist_ok=True)
    for path in site.iterdir():
        if path.name not in files or path.is_symlink() or not path.is_file():
            raise SystemExit(f"Unexpected entry in the Pages directory: {path.name}")

    with TemporaryDirectory(dir=build) as stage:
        for name, data in files.items():
            path = Path(stage) / name
            path.write_bytes(data)
            path.replace(site / name)
    for name, data in files.items():
        if (site / name).read_bytes() != data:
            raise SystemExit(f"Pages copy differs from source: {name}")
        print(f"{name}  {len(data)} bytes")


if __name__ == "__main__":
    main()
