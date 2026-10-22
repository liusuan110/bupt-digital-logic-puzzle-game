#!/bin/sh
# Rebuild from the repository's original figures, waveform macros and RTL.
set -eu
# Do not attempt to generate legacy TFM files for unavailable system fonts.
export MKTEXTFM=0
# Make locally installed TrueType fonts discoverable to XeTeX by filename.
export OSFONTDIR="$HOME/Library/Fonts//:${OSFONTDIR:-}"
TASK_ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
BUILD_DIR="$TASK_ROOT/tmp/mac_report"
OUTPUT_DIR="$TASK_ROOT/mac_work/output"
mkdir -p "$BUILD_DIR" "$OUTPUT_DIR"
TASK_NODE="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
TASK_PYTHON="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/python/bin/python3"
"$TASK_PYTHON" "$TASK_ROOT/mac_work/tools/refine_diagram_layout.py" > "$BUILD_DIR/diagram-layout-verification.json"
"$TASK_NODE" "$TASK_ROOT/mac_work/tools/render_report_diagrams.cjs" > "$BUILD_DIR/diagram-rendering.txt"
"$TASK_NODE" "$TASK_ROOT/mac_work/tools/generate_legal_replays.cjs" "$TASK_ROOT" "$TASK_ROOT/mac_work/data/legal_replays" > "$BUILD_DIR/replay-verification.txt"
"$TASK_PYTHON" "$TASK_ROOT/mac_work/tools/generate_process_figures.py" --replays "$TASK_ROOT/mac_work/data/legal_replays" --output "$TASK_ROOT/mac_work/latex/puzzle_process_figures.tex" > "$BUILD_DIR/process-figures.txt"
"$TASK_PYTHON" "$TASK_ROOT/mac_work/tools/generate_annotated_waves.py" > "$BUILD_DIR/wave-annotation-verification.txt"
cd "$TASK_ROOT/mac_work/latex"
for PASS in 1 2 3; do
  xelatex -interaction=nonstopmode -halt-on-error -output-directory="$BUILD_DIR" final_lab_report.tex > "$BUILD_DIR/build-pass-$PASS.txt" 2>&1
done
cp "$BUILD_DIR/final_lab_report.pdf" "$OUTPUT_DIR/题目4课程实验报告_Mac修订.pdf"
