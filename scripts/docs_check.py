"""Check the compiler floor, documentation paths and local section links."""
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]


def check_version():
    version = subprocess.check_output(["moonc", "-v"], stderr=subprocess.STDOUT, text=True).strip()
    m = re.match(r"v?(\d+)\.(\d+)\.(\d+)([^+\s]*)", version)
    if not m:
        raise SystemExit("Unknown compiler version")
    number = tuple(map(int, m.groups()[:3]))
    if number < (1, 0, 0) or (number == (1, 0, 0) and m[4] and
                             not re.fullmatch(r"-rc[1-9][0-9]*", m[4])):
        raise SystemExit("Requires moonc 1.0.0-rc1 or newer")
    print("Compiler:", version)


def check_links():
    count = 0
    for path in [*ROOT.glob("*.md"), *(ROOT/"docs").glob("*.md"),
                 ROOT/"fem/README.mbt.md", ROOT/"tests/README.md"]:
        content = path.read_text(encoding="utf-8")
        if "\ufffd" in content or "\ufeff" in content:
            raise SystemExit(f"Invalid text in {path.name}")
        for target in re.findall(r"\]\(([^)]+)\)", content):
            url = urlsplit(target)
            if url.scheme or url.netloc:
                prefix = "https://github.com/wsy-sc/forma/blob/main/"
                raw = "https://raw.githubusercontent.com/wsy-sc/forma/main/"
                if not target.startswith((prefix, raw)):
                    continue
                dest = ROOT / unquote(target.split("/main/", 1)[1].split("#")[0])
            else:
                dest = path.parent/unquote(url.path) if url.path else path
            if not dest.resolve().is_relative_to(ROOT) or not dest.exists():
                raise SystemExit(f"Broken link in {path.name}: {target}")
            if url.fragment:
                text = dest.read_text(encoding="utf-8")
                anchors = [re.sub(r"[^\w -]", "", h.lower()).replace(" ", "-")
                           for h in re.findall(r"^#+ (.+)$", text, re.M)]
                if unquote(url.fragment) not in anchors:
                    raise SystemExit(f"Missing section in {path.name}: {target}")
            count += 1
    print(f"Documentation: {count} local paths and sections resolved.")


if __name__ == "__main__":
    check_version()
    check_links()
