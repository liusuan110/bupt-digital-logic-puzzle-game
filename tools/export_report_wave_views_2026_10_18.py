"""Select original VCD ports for report screenshots, without redrawing signals.

Only split-bit bus merging and a trailing display boundary are permitted.
Every output transition and event time is compared back to its source.
"""
from pathlib import Path
import argparse
import importlib
import json
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "simulation"))
exporter = importlib.import_module("export_current_raw_views")
reader = importlib.import_module("render_current_waveforms")

CASES = dict(exporter.CASES)
CASES["game"] = ("game_ctrl.vcd", 460, exporter.CASES["game"][2] + [("ce_game_1s_o", 1)])
CASES["buzzer"] = ("buzzer_ctrl.vcd", 1500, exporter.CASES["buzzer"][2])
CASES["preview"] = ("preview_display_timer.vcd", 20000, [
    ("clk_i", 1), ("reset_n_i", 1), ("key_valid_i", 1),
    ("key_code_i", 4), ("ce_1s_i", 1), ("state_o", 3),
    ("level_o", 2), ("time_tens_o", 4), ("time_ones_o", 4),
    ("ce_game_1s_o", 1), ("score_tens_o", 4), ("score_ones_o", 4),
])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("cases", nargs="*", choices=list(CASES))
    parser.add_argument("--source", type=Path,
                        default=ROOT / "simulation" / "results" / "2026-10-18")
    args = parser.parse_args()
    exporter.RESULTS = args.source
    reader.RESULTS = args.source
    exporter.OUTPUT = ROOT / "figures" / "quartus_2026-10-18" / "raw_views"
    exporter.OUTPUT.mkdir(parents=True, exist_ok=True)
    manifest_path = exporter.OUTPUT.parent / "waveform_sources.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8")) if manifest_path.exists() else {}
    for name in args.cases or CASES:
        filename, end, ports = CASES[name]
        result = exporter.export_case(name, filename, end, ports)
        destination = Path(result["view"])
        result["sourcePath"] = str((args.source / filename).resolve())
        header = destination.read_text(encoding="utf-8").replace(
            f"Source: simulation/results/{filename}",
            f"Source: {result['sourcePath']}",
        )
        destination.write_text(header, encoding="utf-8")
        source = reader.Vcd(filename)
        result["portsSelected"] = [{"name": p, "width": w} for p, w in ports]
        result["nonClockTransitions"] = {
            p: source.timeline(p, w, 0, end + 0.0001)
            for p, w in ports if p != "clk_i"
        }
        result["sourceExportDate"] = header.split("$date\n", 1)[1].split("\n$end", 1)[0]
        manifest[name] = result
        print(json.dumps({k: v for k, v in result.items() if k != "nonClockTransitions"}, ensure_ascii=False))
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
