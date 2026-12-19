"""Build a deterministic source archive. Optionally reconstruct it in a clean tree."""
import argparse
from hashlib import sha256
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
TOP = (".gitattributes", ".github/workflows/verify.yml", "LICENSE", "THIRD_PARTY_NOTICES", ".moonignore", "CORE.md", "moon.pkg", "moon.mod",
       "pkg.generated.mbti", "README.md", "README.mbt.md", ".gitignore", "Forma.html")
DIRS = ("cmd", "contour", "design", "docs", "examples", "fem", "scripts", "tests", "third_party", "web")
DEST = "Forma-source.zip"


def files():
    paths = [ROOT / path for path in TOP] + list(ROOT.glob("*.mbt"))
    for directory in DIRS:
        base = ROOT / directory
        if not base.is_dir() or base.is_symlink():
            raise SystemExit(f"Invalid source directory at {base}")
        for path in base.rglob("*"):
            if path.is_symlink():
                raise SystemExit(f"Unexpected symlink at {path}")
            parts = path.relative_to(ROOT).parts
            if {"__pycache__", "node_modules", "_build"}.intersection(parts):
                continue
            if path.is_file() and not any(p.startswith(".") for p in parts) and path.suffix != ".pyc":
                paths.append(path)
    for path in paths:
        if not path.is_file() or path.is_symlink():
            raise SystemExit(f"Invalid source file at {path}")
    return sorted(paths)


def check_distribution():
    html = (ROOT / "Forma.html").read_bytes()
    notices = (ROOT / "THIRD_PARTY_NOTICES").read_bytes()
    for name in ("LICENSE", "NOTICE"):
        text = (ROOT / "third_party/moonbit-core" / name).read_bytes()
        if not text or text not in notices:
            raise SystemExit(f"Missing upstream {name} in THIRD_PARTY_NOTICES")
    for name in ("LICENSE", "THIRD_PARTY_NOTICES"):
        text = (ROOT / name).read_bytes()
        if not text or text != (ROOT / "web/engine" / name).read_bytes() or text not in html:
            raise SystemExit(f"Missing or outdated {name} in browser distribution")
    for name in ("forma.wasm", "forma.mjs"):
        if not (ROOT / "web/engine" / name).stat().st_size:
            raise SystemExit(f"Empty browser engine {name}")


def verify(archive, directory):
    with ZipFile(archive) as package:
        package.extractall(directory)
    clean = directory / "forma-topopt"
    # Moon also reads the enclosing Git ignore rules. Without a fresh
    # boundary the outer checkout ignores .local/ and Moon can silently
    # package an empty ZIP. Only initialize the disposable extracted tree.
    subprocess.run(["git", "init", "-q", "--template=", "-b", "main"], check=True, cwd=clean)
    subprocess.run(["bash", "scripts/build.sh"], check=True, cwd=clean)
    for name in ("web/engine/forma.wasm", "web/engine/forma.mjs", "Forma.html"):
        if (clean / name).read_bytes() != (ROOT / name).read_bytes():
            raise SystemExit(f"Rebuilt {name} differs from checkout")
    subprocess.run([sys.executable, "-B", "scripts/package_check.py"], check=True, cwd=clean)
    subprocess.run([sys.executable, "-B", "scripts/release.py"], check=True, cwd=clean)
    if (clean / DEST).read_bytes() != archive.read_bytes():
        raise SystemExit("Archive differs after clean rebuild")
    print("Rebuilt Wasm-GC, JavaScript, offline HTML and source archive agree byte for byte.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--verify", action="store_true",
                        help="rebuild from the new archive and test the extracted core module")
    args = parser.parse_args()
    check_distribution()
    paths = files()
    local = ROOT / ".local"
    if local.is_symlink():
        raise SystemExit("Temporary release directory must stay under the project")
    local.mkdir(exist_ok=True)
    with TemporaryDirectory(prefix="release-", dir=local) as temp:
        dest = Path(temp) / DEST
        with ZipFile(dest, "w") as archive:
            for file in paths:
                entry = ZipInfo("forma-topopt/" + file.relative_to(ROOT).as_posix())
                entry.external_attr = (0o100755 if file.suffix == ".sh" else 0o100644) << 16
                archive.writestr(entry, file.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
        with ZipFile(dest) as archive:
            if archive.testzip() is not None:
                raise SystemExit("Corrupt source archive")
        if args.verify:
            verify(dest, Path(temp))
        checksum = sha256(dest.read_bytes()).hexdigest()
        stamp = dest.with_suffix(".zip.sha256")
        stamp.write_text(f"{checksum}  {DEST}\n", encoding="ascii")
        dest.replace(ROOT / DEST)
        stamp.replace(ROOT / stamp.name)
    print(f"{DEST}   {len(paths)} files   {(ROOT / DEST).stat().st_size} bytes   {checksum}")


if __name__ == "__main__":
    main()
