#!/usr/bin/env python3
"""Read-only integrity check for the frozen hardware and Mac handoff artifacts.

Run from any directory with Python 3.9+; only the standard library is needed.
The default root is this script's repository.  ``--root`` also accepts an
extracted ``git archive``: without a .git entry only file hashes are checked.
No simulator, compiler, hardware tool, or artifact-generating verifier is run.
Historical build manifests are deliberately not compared with current RTL.
"""
from __future__ import annotations

import argparse
from collections import Counter
import hashlib
import json
from pathlib import Path, PurePosixPath, PureWindowsPath
import re
import subprocess
import sys


BUILD = "evidence/preview_display_fix_build_2026-10-12.json"
RELEASE = "evidence/design_scheme_release_2026-10-19.json"
RERUN = "evidence/simulation_rerun_2026-10-18.json"
WAVES = "figures/quartus_2026-10-18/waveform_sources.json"
COURSE_RELEASE = "evidence/course_wrapup_release_2026-10-19.json"
CURRENT_WORK_RELEASE = "mac_work/latest_release.json"
REPORT_ARCHIVE = "evidence/final_build_2026-10-12/"
RERUN_RESULTS = "simulation/results/2026-10-18/"
RAW_VIEWS = "figures/quartus_2026-10-18/raw_views/"


class Verification:
    def __init__(self, root: Path):
        self.root = root.resolve()
        self.errors: list[str] = []
        self.required: set[str] = set()
        self.actual_hashes: dict[str, str] = {}
        self.expected_hashes: dict[str, str] = {}
        self.counts: Counter[str] = Counter()

    def path(self, relative: str) -> Path:
        # Treat manifest paths as portable repository paths, never host paths.
        portable = PurePosixPath(relative.replace("\\", "/"))
        if (portable.is_absolute() or PureWindowsPath(relative).is_absolute()
                or ".." in portable.parts or not portable.parts):
            raise ValueError(f"not a repository-relative path: {relative!r}")
        candidate = self.root.joinpath(*portable.parts)
        try:
            candidate.resolve().relative_to(self.root)
        except ValueError as exc:
            raise ValueError(f"path leaves repository: {relative!r}") from exc
        self.required.add(portable.as_posix())
        return candidate

    def read_json(self, relative: str) -> dict:
        result = json.loads(self.path(relative).read_text(encoding="utf-8-sig"))
        if not isinstance(result, dict):
            raise ValueError(f"expected JSON object: {relative}")
        return result

    def require(self, relative: str) -> None:
        if not self.path(relative).is_file():
            self.errors.append(f"missing file: {relative}")

    def check_hash(self, group: str, relative: str, expected: str) -> None:
        self.counts[group] += 1
        try:
            path = self.path(relative)
            if not isinstance(expected, str) or not re.fullmatch(r"[0-9a-fA-F]{64}", expected):
                raise ValueError(f"invalid SHA-256 for {relative}")
            expected = expected.upper()
            key = path.relative_to(self.root).as_posix()
            prior = self.expected_hashes.setdefault(key, expected)
            if prior != expected:
                self.errors.append(f"conflicting manifest hashes: {relative}")
            if key not in self.actual_hashes:
                digest = hashlib.sha256()
                with path.open("rb") as stream:
                    for chunk in iter(lambda: stream.read(1024 * 1024), b""):
                        digest.update(chunk)
                self.actual_hashes[key] = digest.hexdigest().upper()
            actual = self.actual_hashes[key]
            if actual != expected:
                self.errors.append(f"SHA-256 mismatch: {relative} (expected {expected}, got {actual})")
        except (OSError, ValueError) as exc:
            self.errors.append(f"{group}: {exc}")

    def hash_map(self, group: str, mapping: dict, prefix: str = "",
                 report_aliases: bool = False) -> None:
        if not isinstance(mapping, dict) or not mapping:
            raise ValueError(f"missing or empty hash map: {group}")
        for name, digest in mapping.items():
            relative = REPORT_ARCHIVE + name + ".txt" if report_aliases else prefix + name
            self.check_hash(group, relative, digest)

    def check_size(self, relative: str, expected: int) -> None:
        try:
            actual = self.path(relative).stat().st_size
            if actual != expected:
                self.errors.append(f"byte length mismatch: {relative} (expected {expected}, got {actual})")
        except OSError as exc:
            self.errors.append(str(exc))

    def verify(self) -> None:
        build = self.read_json(BUILD)
        release = self.read_json(RELEASE)
        rerun = self.read_json(RERUN)

        self.hash_map("hardware inputs", build["sourceSha256"])
        # Canonical reports have .txt aliases so generated-report ignores do not
        # remove them.  Ignored root .rpt files are neither needed nor trusted.
        self.hash_map("final build reports", build["reportSha256"], report_aliases=True)
        pof = build["pof"]
        self.check_hash("hardware image", pof["path"], pof["sha256"])
        self.check_size(pof["path"], pof["bytes"])
        self.hash_map("baseline summaries", build["simulation"]["summaryFiles"])
        self.hash_map("baseline waveforms", build["simulation"]["rawWaveformSha256"])
        for operation in ("programAndVerify", "independentVerify"):
            self.require(build["hardwareProgramming"][operation]["log"])

        self.hash_map("released artifacts", release["artifactSha256"])
        # These two authentic report captures are included by the released
        # TeX but have no individual hash entry in the release manifest.
        for relative in ("figures/quartus_final_compile_2026-10-18.png",
                         "figures/quartus_final_timing_2026-10-18.png"):
            self.require(relative)
        pdf = release["pdf"]
        self.check_hash("released PDF", pdf["path"], pdf["sha256"])
        self.check_size(pdf["path"], pdf["bytes"])
        self.check_hash("release hardware binding", pof["path"], release["pofSha256"])

        self.hash_map("rerun inputs", rerun["copiedInputSha256"])
        canonical = rerun["canonicalBuild"]
        self.hash_map("rerun hardware binding", canonical["sourceSha256"])
        for phase in ("pofSha256Before", "pofSha256After"):
            self.check_hash("rerun hardware image", canonical["pofPath"], canonical[phase])
        # The rerun binds the same 37 original artifacts; translate only the
        # four ignored root reports to their byte-identical archive aliases.
        for name, digest in canonical["unchangedPathsAndSha256"].items():
            relative = REPORT_ARCHIVE + name + ".txt" if name in build["reportSha256"] else name
            self.check_hash("rerun original evidence", relative, digest)
        self.hash_map("rerun outputs", rerun["outputFilesSha256"])
        self.hash_map("rerun waveform aliases", rerun["rawWaveformSha256"], prefix=RERUN_RESULTS)
        self.hash_map("rerun simulator reports", rerun["simulatorReportsSha256"])
        for key in ("executionLog", "postExportAssertionLog"):
            item = rerun[key]
            self.check_hash("rerun logs", item["path"], item["sha256"])

        # Captured manifests retain historical Windows absolute paths as
        # provenance.  Resolve their source/view basenames within the dated
        # repository directories, so this check also works on macOS.
        for name, item in self.read_json(WAVES).items():
            source = PureWindowsPath(item["source"]).name
            view = PureWindowsPath(item["view"]).name
            self.check_hash("wave capture sources", RERUN_RESULTS + source, item["sourceSha256"])
            self.require(RAW_VIEWS + view)

        # GeneratedFixtureSha256 is provenance for reproducible simulator
        # caches, some intentionally ignored.  It is not a handoff dependency.
        if (self.root / COURSE_RELEASE).is_file():
            course = self.read_json(COURSE_RELEASE)
            self.hash_map("course closing artifacts", course["artifactSha256"])
            for key in ("report", "presentation", "engineeringZip"):
                item = course[key]
                self.check_size(item["path"], item["bytes"])
        if (self.root / CURRENT_WORK_RELEASE).is_file():
            pointer = self.read_json(CURRENT_WORK_RELEASE)
            current = self.read_json(pointer["release"])
            self.hash_map("current report and slides", current["artifactSha256"])
            for key in ("report", "presentation"):
                item = current[key]
                self.check_size(item["path"], item["bytes"])
        self.check_tracking()

    def check_tracking(self) -> None:
        if not (self.root / ".git").exists():
            print("Mode: hash-only (archive without .git).")
            return
        try:
            process = subprocess.run(
                ["git", "-C", str(self.root), "ls-files", "-z"],
                check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            )
            tracked = set(process.stdout.decode("utf-8", errors="surrogateescape").split("\0"))
            missing = sorted(self.required - tracked)
            for relative in missing:
                self.errors.append(f"not tracked by Git: {relative}")
            self.counts["Git tracked dependencies"] = len(self.required)
        except (OSError, subprocess.CalledProcessError) as exc:
            self.errors.append(f"cannot check Git tracked files: {exc}")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1],
                        help="repository or extracted archive root (default: this script's repository)")
    args = parser.parse_args()
    verification = Verification(args.root)
    try:
        verification.verify()
    except (OSError, KeyError, TypeError, ValueError) as exc:
        verification.errors.append(f"invalid or unreadable manifest: {exc}")
    hash_count = sum(count for name, count in verification.counts.items()
                     if name != "Git tracked dependencies")
    if verification.errors:
        for error in dict.fromkeys(verification.errors):
            print(f"FAIL: {error}", file=sys.stderr)
        print(f"FAIL: {len(set(verification.errors))} issue(s); {hash_count} hash references checked.")
        return 1
    print(f"PASS: {hash_count} SHA-256 references, {len(verification.actual_hashes)} unique files.")
    if "Git tracked dependencies" in verification.counts:
        print(f"PASS: all {verification.counts['Git tracked dependencies']} required files are Git tracked.")
    print("Frozen hardware, released PDF, fresh simulations and waveform sources match their manifests.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
