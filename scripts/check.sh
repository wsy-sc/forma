#!/usr/bin/env bash
# Run from anywhere. The extended suite additionally uses NumPy and SciPy.
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 -B scripts/docs_check.py
moon fmt --check
for target in native wasm-gc js; do
  echo "== MoonBit $target =="
  moon check --target "$target" --frozen --deny-warn
  moon build --target "$target" --release --frozen --deny-warn
  moon test --target "$target" --release --frozen --deny-warn
done
moon run examples/quickstart --frozen --deny-warn
bash scripts/build.sh
for script in web/*.js tests/{bridge.mjs,study.mjs,reinforce.mjs,stress.mjs,browser.cjs}; do node --check "$script"; done
node tests/bridge.mjs
node tests/study.mjs
node tests/reinforce.mjs
node tests/stress.mjs
python3 -B scripts/package_check.py
mkdir -p _build/check
bin=_build/native/release/build/cmd/forma/forma.exe
for preset in reference30 reference60 mbb; do
  "$bin" "$preset" > "_build/check/$preset.jsonl"
done
traces=(_build/check/reference{30,60}.jsonl)
python3 -B tests/check.py "${traces[@]}"
python3 -B tests/strict.py _build/check/mbb.jsonl
python3 -B tests/reject.py "${traces[@]}"
python3 -B tests/server.py
if [[ "${1:-}" == "--full" || "${1:-}" == "--e2e" ]]; then
  "${PYTHON:-python3}" -B tests/remesh.py _build/check/remesh.json --svg _build/check/remesh.svg --extra --mutate
  "${PYTHON:-python3}" -B tests/remesh.py _build/check/remesh-repair.json --extra --mutate
  "${PYTHON:-python3}" -B tests/remesh.py _build/check/remesh-eight.json
  "${PYTHON:-python3}" -B tests/remesh_matrix.py > _build/check/remesh-matrix.json
  "${PYTHON:-python3}" -B tests/remesh_generalization.py > _build/check/remesh-generalization.json
  python3 -c 'import json, sys
for path in sys.argv[1:]:
    print(path, json.load(open(path))["summary"])' _build/check/remesh-{matrix,generalization}.json
  for panel in single pair; do
    "${PYTHON:-python3}" -B tests/mesh.py "_build/check/mesh-$panel.json" --mutate
  done
  for preset in reference30 reference60; do
    moon run cmd/forma --target wasm-gc --release --frozen -- "$preset" > "_build/check/wasm-$preset.jsonl"
  done
  python3 -B tests/check.py _build/check/wasm-reference{30,60}.jsonl
  "${PYTHON:-python3}" -B tests/audit.py "${traces[@]}"
  "${PYTHON:-python3}" -B tests/reinforce.py _build/check/reinforce.json --svg _build/check/reinforce.svg --exhaustive --mutate
  "${PYTHON:-python3}" -B tests/refine.py _build/check/refine.json --svg _build/check/refine.svg --mutate
  "${PYTHON:-python3}" -B tests/refine.py examples/repair-result.json --svg examples/repair.svg --mutate
  "${PYTHON:-python3}" -B tests/stress.py _build/check/stress.json --probes _build/check/probes.json --mutate
  "${PYTHON:-python3}" -B tests/stress.py _build/check/stress-eight.json --mutate
  "${PYTHON:-python3}" -B tests/sweep.py > _build/check/sweep-additions.json
  "${PYTHON:-python3}" -B tests/refine.py --matrix > _build/check/sweep-refine.json
  "${PYTHON:-python3}" -B tests/holdout.py > _build/check/holdout.json
  python3 -c 'import json, sys
for path in sys.argv[1:]:
    print(path, json.load(open(path))["summary"])' _build/check/sweep-{additions,refine}.json _build/check/holdout.json
  "${PYTHON:-python3}" -B tests/snapshot.py examples/two-loads.snapshot.json
  "${PYTHON:-python3}" -B tests/cuts.py _build/check/study.json --svg _build/check/study.svg --mutate
  "${PYTHON:-python3}" -B tests/cuts.py examples/two-loads.study.json --svg examples/two-loads.solid.svg
fi
if [[ "${1:-}" == "--e2e" ]]; then
  "${PYTHON:-python3}" -B scripts/browser_check.py
fi
echo "All requested numerical and transport checks passed."
