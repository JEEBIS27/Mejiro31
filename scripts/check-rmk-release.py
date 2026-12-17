#!/usr/bin/env python3
"""Verify the Studio bundle against an RMK release tag and its GitHub assets."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tomllib

BUNDLE = Path(__file__).resolve().parents[1] / "site" / "firmware"
REPOSITORY = "JEEBIS27/Mejiro31-Firmware"


def github(endpoint, *, raw=False):
    command = ["gh", "api", f"repos/{REPOSITORY}/{endpoint}"]
    if raw:
        command.extend(["-H", "Accept: application/vnd.github.raw+json"])
    result = subprocess.check_output(command)
    return result if raw else json.loads(result)


def check_release(candidate=None):
    manifest = json.loads((BUNDLE / "manifest.json").read_text())
    tag = manifest.get("version", "")
    if (manifest.get("format") != "mejiro31-firmware-v2"
            or manifest.get("repository") != "Mejiro31-Firmware"
            or not re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", tag)):
        raise ValueError("Expected a stable RMK version in the Studio manifest")
    if candidate is not None and candidate != tag:
        raise ValueError(f"Proposed tag {candidate} differs from Studio {tag}")

    revision = github(f"commits/{tag}")["sha"]
    if revision != manifest["revision"]:
        raise ValueError(f"Git tag {tag} does not point to the Studio source revision")

    def source(name):
        return github(f"contents/{name}?ref={revision}", raw=True)

    package = tomllib.loads(source("Cargo.toml").decode())["package"]
    packages = tomllib.loads(source("Cargo.lock").decode())["package"]
    versions = [p["version"] for p in packages if p["name"] == "mejiro31-rmk"]
    if package["name"] != "mejiro31-rmk" or package["version"] != tag[1:] or versions != [tag[1:]]:
        raise ValueError(f"Cargo.toml and Cargo.lock must both specify {tag[1:]}")

    sums = source("SHA256SUMS")
    hashes = {}
    for line in sums.decode().splitlines():
        digest, name = line.split()
        if name in hashes or not re.fullmatch(r"[a-f0-9]{64}", digest):
            raise ValueError(f"Invalid checksum entry for {name}")
        hashes[name] = digest
    for profile, original in (("jp", "mejiro31-rmk.uf2"), ("en", "mejiro31-rmk-en.uf2")):
        name = f"mejiro31_{profile}.uf2"
        data = (BUNDLE / name).read_bytes()
        digest = hashlib.sha256(data).hexdigest()
        entries = [asset for asset in manifest["assets"] if asset["filename"] == name]
        if (len(entries) != 1 or entries[0]["size"] != len(data)
                or entries[0]["sha256"] != digest or hashes.get(original) != digest
                or (BUNDLE / (name + ".sha256")).read_text().split() != [digest, name]):
            raise ValueError(f"Studio file or metadata differs from {tag} for {name}")

    if candidate is None:
        release = github(f"releases/tags/{tag}")
        if (release["draft"] or release["prerelease"] or release["tag_name"] != tag
                or release["name"] != f"Mejiro31 RMK {tag}"):
            raise ValueError(f"Expected a published stable GitHub release named Mejiro31 RMK {tag}")
        assets = {asset["name"]: asset.get("digest") for asset in release["assets"]}
        hashes["SHA256SUMS"] = hashlib.sha256(sums).hexdigest()
        for name, digest in hashes.items():
            if assets.get(name) != f"sha256:{digest}":
                raise ValueError(f"Missing or mismatched GitHub asset for {tag}: {name}")
    print(f"Verified RMK {tag} at {revision}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--candidate", metavar="TAG", help="Check a proposed release before publication")
    check_release(parser.parse_args().candidate)
