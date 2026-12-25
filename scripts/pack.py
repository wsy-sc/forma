"""Bundle the UI, solver, fallback module and worker for offline file:// use."""
from pathlib import Path
from base64 import b64encode
import json

root = Path(__file__).resolve().parents[1]
web = root / "web"
def read(name):
    return (web/name).read_text(encoding="utf-8")

assets = {"source": read("worker.js"), "assets": {
    "wasm": b64encode((web/"engine/forma.wasm").read_bytes()).decode("ascii"),
    "js": read("engine/forma.mjs"),
}}
data = json.dumps(assets, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")
doc = read("index.html")
for name in ("style.css", "study.css", "reinforce.css", "trial.css", "refine.css", "compass.css", "mesh.css", "remesh.css"):
    doc = doc.replace(f'<link rel="stylesheet" href="{name}" />', '<style>\n'+read(name)+'</style>')
for name in ("render.js", "app.js", "study.js", "reinforce.js", "trial.js", "refine.js", "compass.js", "mesh.js", "remesh.js"):
    js = read(name)
    assert "</script" not in js.lower()
    doc = doc.replace(f'<script src="{name}"></script>', f'<script>\n{js}\n</script>')
doc = doc.replace("</head>", "<script>window.FORMA_BUNDLE="+data+"</script>\n</head>")
notice = "\n".join((root/name).read_text(encoding="utf8") for name in ("LICENSE", "THIRD_PARTY_NOTICES"))
assert "</script" not in notice.lower()
doc = doc.replace("</body>", '<script type="text/plain" id="moonbit-core-notices">\n'+notice+'</script>\n</body>')
assert 'rel="stylesheet"' not in doc and '<script src=' not in doc and "<style>" in doc
(root / "Forma.html").write_text(doc, encoding="utf-8")
print("Offline Forma.html", len(doc.encode("utf-8")), "bytes")
