"""Validate the local MoonBit release archive using only Python and the installed SDK."""

import json
import re
import stat
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
MODULE = "wsy-sc/forma"
VERSION = "0.6.0"
ARCHIVE = ROOT / "_build" / "publish" / f"{MODULE.replace('/', '-')}-{VERSION}.zip"
PACKAGES = ("", "design", "fem", "contour")
INTERFACE = "pkg.generated.mbti"


def require(condition, reason):
    if not condition:
        raise SystemExit(f"Package check failed: {reason}")


def moon(directory, command, *args):
    cmd = ["moon", command, "--frozen", *args]
    print("+", *cmd, flush=True)
    subprocess.run(cmd, check=True, cwd=directory)


def expected_files():
    files = {"moon.mod", "CORE.md", "README.mbt.md", "LICENSE", "THIRD_PARTY_NOTICES"}
    for package in PACKAGES:
        base = ROOT / package
        require(base.is_dir() and not base.is_symlink(), f"bad package directory {base}")
        files.update((Path(package) / name).as_posix() for name in ("moon.pkg", INTERFACE))
        for file in base.iterdir():
            suffix = r"\.mbt(?:\.md)?" if package else r"\.mbt"
            if re.fullmatch(r"[A-Za-z0-9_][A-Za-z0-9_.-]*" + suffix, file.name):
                files.add(file.relative_to(ROOT).as_posix())
    for name in files:
        file = ROOT / name
        require(file.is_file() and not file.is_symlink(), f"missing or linked file {name}")
    return files


def unpack(directory, expected):
    with ZipFile(ARCHIVE) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "duplicate ZIP entries")
        require(set(names) == expected,
                f"unexpected {sorted(set(names) - expected)}, missing {sorted(expected - set(names))}")
        for member in archive.infolist():
            name = member.filename
            kind = stat.S_IFMT(member.external_attr >> 16)
            require(name == member.orig_filename and kind in (0, stat.S_IFREG),
                    f"invalid ZIP entry {name!r}")
            # Only materialize known local source paths, after checking the
            # uncompressed size and bytes against the current checkout.
            source = (ROOT / name).read_bytes()
            require(member.file_size == len(source), f"wrong size for {name}")
            data = archive.read(member)
            require(data == source, f"stale or altered file {name}")
            path = directory / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(data)


def check_dependencies(directory):
    # Read the resolved graph of the frozen build, including test imports.
    build = directory / "_build"
    active = json.loads((build / "packages.json").read_text(encoding="utf-8"))
    graph = build / active["backend"] / active["opt_level"] / "check" / "packages.json"
    project = json.loads(graph.read_text(encoding="utf-8"))
    require(project["name"] == MODULE and Path(project["source_dir"]) == directory,
            "compiler did not load the extracted module")
    require(not project["deps"], f"external modules: {project['deps']}")
    packages = project["packages"]
    require(sorted(p["rel"] for p in packages) == sorted(PACKAGES), "wrong package set")
    allowed = {MODULE + "/" + name if name else MODULE for name in PACKAGES}
    for pkg in packages:
        require(not pkg["is-third-party"] and pkg["root"] == MODULE,
                f"unexpected module {pkg['root']}")
        for key in ("deps", "test-deps", "wbtest-deps"):
            for dependency in pkg[key]:
                path = dependency["path"]
                require(path in allowed or path.startswith("moonbitlang/core/"),
                        f"external package import {path}")


def check_interfaces(directory):
    originals = {}
    for package in PACKAGES:
        path = directory / package / INTERFACE
        originals[path] = path.read_bytes()
        path.unlink()  # Only the temporary copy, forcing fresh generation.
    moon(directory, "info")
    changed = [path.relative_to(directory).as_posix() for path, before in originals.items()
               if not path.is_file() or path.read_bytes() != before]
    require(not changed, f"regenerate interfaces with moon info --frozen: {changed}")


def check_documentation(directory):
    """Verify the same root readme field consumed by the public documentation site."""
    moon(directory, "doc")
    root = directory / "_build" / "doc" / MODULE
    for package in ("", "fem"):
        source = (directory / package / "README.mbt.md").read_bytes()
        require(not source.startswith(b"\xef\xbb\xbf"), "unexpected UTF-8 BOM")
        content = source.decode("utf-8")
        rendered = json.loads((root / package / "resource.json").read_text(encoding="utf-8"))
        require(content.strip() and rendered.get("readme_content", "").strip() == content.strip(),
                f"module documentation missing or truncated in {package or MODULE}")
        for target in re.findall(r"\]\(([^)]+)\)", content):
            require(target == "https://wsy-sc.github.io/forma/" or
                    target.startswith(("https://github.com/wsy-sc/forma",
                                       "https://raw.githubusercontent.com/wsy-sc/forma/")),
                    f"unresolved documentation link {target}")
    print("Module and FEM introductions are present in the extracted documentation.")


def check_examples(directory):
    """Run all documented snippets against the extracted public API."""
    readme = (directory / "CORE.md").read_text(encoding="utf-8")
    examples = re.findall(r"(?ms)^~~~mbt\n(.*?)^~~~$", readme)
    require(len(examples) == 6, "expected six public API examples")
    intro = (directory / "README.mbt.md").read_text(encoding="utf-8")
    snippets = re.findall(r"(?ms)^~~~mbt nocheck\n(.*?)^~~~$", intro)
    require(len(snippets) == 1, "expected a getting-started snippet")
    examples.extend(snippets)
    demo = directory / "usage"
    demo.mkdir()
    (demo / "moon.pkg").write_text(
        'import { "wsy-sc/forma", }\npkgtype(kind: "executable")\n', encoding="utf-8")
    code = "\n".join("fn demo%d() -> Unit {\n%s}\n" % (i, snippet)
                     for i, snippet in enumerate(examples))
    (demo / "main.mbt").write_text(
        code + "\nfn main {\n  demo0()\n  demo1()\n  demo2()\n  demo3()\n  demo4()\n  demo5()\n  demo6()\n}\n", encoding="utf-8")
    run = subprocess.run(["moon", "run", "usage", "--target", "native", "--frozen",
                          "--release", "--deny-warn"], cwd=directory,
                         stdout=subprocess.PIPE, check=True, text=True)
    lines = run.stdout.splitlines()
    require(len(lines) >= 6, "examples produced no trajectory")
    require(lines[-6] == "3", "expected three verified additions")
    require(lines[-4] == "true", "expected a bounded load response")
    require(abs(float(lines[-3]) - 16.10873711) < 1e-6,
            "unexpected fitted opening stress")
    require(lines[-2] == "true", "expected verified remesh closure and rounded SVG")
    require(int(lines[-1]) >= -1, "invalid cut index")
    print("All seven documentation examples ran against the extracted archive.")


def main():
    local = ROOT / ".local"
    require(not local.is_symlink(), "temporary workspace must stay under the project")
    local.mkdir(exist_ok=True)
    manifest = (ROOT / "moon.mod").read_text(encoding="utf-8")
    require(re.search(rf'(?m)^\s*version\s*=\s*"{re.escape(VERSION)}"\s*$', manifest),
            f"expected version {VERSION}")
    require(not re.search(r"(?m)^\s*(?:import|deps)\b", manifest),
            "module must have no third-party dependencies")
    require('repository = "https://github.com/wsy-sc/forma"' in manifest, "incorrect repository")
    expected = expected_files()
    moon(ROOT, "package")
    require(ARCHIVE.is_file() and not ARCHIVE.is_symlink(), f"missing archive {ARCHIVE.name}")
    with tempfile.TemporaryDirectory(prefix="package-check-", dir=local) as tmp:
        directory = Path(tmp)
        unpack(directory, expected)
        moon(directory, "check", "--deny-warn")
        check_dependencies(directory)
        moon(directory, "test", "--target", "native")
        check_interfaces(directory)
        check_documentation(directory)
        check_examples(directory)
    print(f"{ARCHIVE.name}: {len(expected)} files, {len(PACKAGES)} matching interfaces, "
          "no third-party dependencies. Extracted Native tests passed.")


if __name__ == "__main__":
    main()
