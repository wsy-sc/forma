"""Package a tested tree. Exclude local caches, SDKs, virtual environments and raw traces."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

root = Path(__file__).resolve().parents[1]
top = ["LICENSE", "THIRD_PARTY_NOTICES", ".moonignore", "CORE.md", "moon.pkg", "moon.mod", "pkg.generated.mbti", "README.md", ".gitignore", "Forma.html"]
dirs = ["cmd", "contour", "design", "docs", "examples", "fem", "scripts", "tests", "third_party", "web"]
files = [root / path for path in top]
files += list(root.glob("*.mbt"))
for directory in dirs:
    for path in (root / directory).rglob("*"):
        if path.is_symlink():
            raise SystemExit(f"Unexpected symlink at {path}")
        if {"__pycache__", "node_modules", "_build"}.intersection(path.parts):
            continue
        if path.is_file() and not path.name.startswith(".") and path.suffix != ".pyc":
            files.append(path)
dest = root / "Forma-source.zip"
with ZipFile(dest, "w") as archive:
    for file in sorted(files):
        entry = ZipInfo("forma-topopt/" + file.relative_to(root).as_posix())
        entry.external_attr = (0o100755 if file.suffix == ".sh" else 0o100644) << 16
        archive.writestr(entry, file.read_bytes(), compress_type=ZIP_DEFLATED, compresslevel=9)
with ZipFile(dest) as archive:
    assert archive.testzip() is None
checksum = sha256(dest.read_bytes()).hexdigest()
(root / "Forma-source.zip.sha256").write_text(f"{checksum}  {dest.name}\n", encoding="ascii")
print(f"{dest.name}   {len(files)} files   {dest.stat().st_size} bytes   {checksum}")
