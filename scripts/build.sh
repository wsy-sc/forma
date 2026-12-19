#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p web/engine
cp LICENSE THIRD_PARTY_NOTICES web/engine/
for target in wasm-gc js; do
  moon build cmd/worker --target "$target" --release --frozen --deny-warn
done
cp _build/wasm-gc/release/build/cmd/worker/worker.wasm web/engine/forma.wasm
cp _build/js/release/build/cmd/worker/worker.js web/engine/forma.mjs
moon build cmd/forma --target native --release --frozen --deny-warn
python3 -B scripts/pack.py
