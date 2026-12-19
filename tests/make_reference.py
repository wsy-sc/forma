"""Pack the previously instrumented DTU data. Never execute external code."""
import argparse
import csv
import gzip
import hashlib
import json
from pathlib import Path

import numpy as np


INPUT_SHA256 = {
    "topopt.txt": "9768bc638f452f1864500c8db3e3779f73f27fdcece74e4d67b27f48dbf0295f",
    "mbb30_input.json": "79c03ebb6386a0f23a1b86f959bf94383e25e57b56fba0581a0921fcaf357782",
    "mbb30_pre.csv": "d5ce9f683bc250c1016c311dbbf8b7534686fdee5f3f1d97b389d67d17ab894a",
    "mbb30_frames.npz": "ac5df9f8eb52c1e7c04bb600662fe67780c84e55e7fdd871327bb970a4c3b0c5",
    "mbb30_fd.csv": "edc387f70ceb4956d0fddb96c6e9f21df096fc93141cc80973db945aebdc4ca2",
    "mbb60_input.json": "bac15ff24d99b913e48c0bee9cb3a0aacbf5a61785e1863eb25366c101ee18e9",
    "mbb60_pre.csv": "4fc5e0aab4d8d445fbf532e7fbb6d983249b8d07c6a6b8821020701348f26d48",
    "mbb60_frames.npz": "ea2301cd2215633cfc901d9731148898e52d81f6bc2d3fd6843b03e3b15f92e8",
    "mbb60_fd.csv": "1b779e386043abb96d539ef0a7f8c6ef5deaca39f0659c2263784db9d2f221b4",
}


def pack(src: Path, dst: Path, nx: int) -> None:
    ny = nx // 3
    stem = f"mbb{nx}"
    setup = json.loads((src / (stem + "_input.json")).read_text())
    if setup != dict(nelx=nx, nely=ny, volfrac=0.4, penal=3, rmin=1.5, ft=1):
        raise ValueError(f"{stem} input mismatch")
    with (src / (stem + "_pre.csv")).open() as stream:
        trace = list(csv.DictReader(stream))
    with np.load(src / (stem + "_frames.npz"), allow_pickle=False) as data:
        # DTU stores top-down columns. Forma exposes left-to-right rows.
        rho = data["physical"].reshape(-1, nx, ny).transpose(0, 2, 1)
        design = np.vstack((data["design"], data["post_design"]))
        changes = np.abs(np.diff(design, axis=0)).max(axis=1)
        np.testing.assert_array_equal(data["objective"], [float(r["dtuc"]) for r in trace])
        np.testing.assert_allclose(rho.mean(axis=(1, 2)), [float(r["vol"]) for r in trace],
                                   rtol=1e-14)
    with (dst / (stem + ".csv")).open("w", newline="") as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(["iteration", "compliance", "volume", "change"])
        for row, change in zip(trace, changes, strict=True):
            out.writerow([row["iter"], row["dtuc"], row["vol"], repr(float(change))])
    with (dst / (stem + ".f32.gz")).open("wb") as stream:
        with gzip.GzipFile(filename="", fileobj=stream, mode="wb", mtime=0) as packed:
            packed.write(rho.astype("<f4").tobytes(order="C"))
    with (src / (stem + "_fd.csv")).open() as raw, (dst / (stem + "_fd.csv")).open(
        "w", newline=""
    ) as stream:
        out = csv.writer(stream, lineterminator="\n")
        out.writerow(["iteration", "cell", "h", "dc_dx", "dvolume_dx"])
        for row in csv.DictReader(raw):
            cell = (ny - 1 - int(row["ycell_from_bottom"])) * nx + int(row["xcell"])
            out.writerow([row["iter"], cell, row["h"], row["dc"], row["dv"]])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="directory of the audited DTU run")
    parser.add_argument("output", type=Path, help="directory for compact fixtures")
    opts = parser.parse_args()
    for name, digest in INPUT_SHA256.items():
        if hashlib.sha256((opts.source / name).read_bytes()).hexdigest() != digest:
            parser.error(f"wrong reference bytes for {name}")
    opts.output.mkdir(exist_ok=True, parents=True)
    for width in (30, 60):
        pack(opts.source, opts.output, width)
