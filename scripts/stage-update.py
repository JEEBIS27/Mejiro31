#!/usr/bin/env python3
"""Assemble a local Studio preview using the firmware candidate's recorded binaries."""
import argparse
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PROFILES = {"jp": "mejiro31-rmk.uf2", "en": "mejiro31-rmk-en.uf2"}
spec = importlib.util.spec_from_file_location("builder", ROOT / "scripts/build-firmware.py")
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def stage(source):
    def git(*args):
        return subprocess.check_output(["git", "-C", source, *args], text=True).strip()

    revision = git("rev-parse", "HEAD")
    checksums = {}
    for line in git("show", f"{revision}:SHA256SUMS").splitlines():
        digest, filename = line.split()
        if filename in checksums:
            raise ValueError(f"Duplicate checksum for {filename}")
        checksums[filename] = digest
    files = {}
    assets = []
    for profile, original in PROFILES.items():
        raw = (source / original).read_bytes()
        digest = builder.verify_image(raw, b"Mejiro31 RMK", 0x101D6000)
        if digest != checksums.get(original):
            raise ValueError(f"{original} does not match SHA256SUMS in {revision}")
        name = f"mejiro31_{profile}.uf2"
        files[name] = raw
        files[name + ".sha256"] = f"{digest}  {name}\n".encode()
        assets.append({"filename": name, "size": len(raw), "sha256": digest})

    manifest = {
        "format": "mejiro31-firmware-v2",
        "repository": "Mejiro31-Firmware",
        "revision": revision,
        "assets": assets,
    }
    files["manifest.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
    builds = ROOT / ".build"
    builds.mkdir(exist_ok=True)
    preview = Path(tempfile.mkdtemp(prefix="firmware-update-", dir=builds))
    shutil.copytree(ROOT / "site", preview, dirs_exist_ok=True, ignore=shutil.ignore_patterns("firmware"))
    firmware = preview / "firmware"
    firmware.mkdir()
    for name, contents in files.items():
        (firmware / name).write_bytes(contents)
    return preview


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="Local firmware repo containing the candidate JP and EN UF2")
    print(stage(parser.parse_args().source.resolve()))
