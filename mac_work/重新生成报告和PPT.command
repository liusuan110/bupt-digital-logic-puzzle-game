#!/bin/zsh
set -eu
TASK_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TASK_NODE="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node"
export PATH="/Library/TeX/texbin:$PATH"
cd "$TASK_ROOT"
if [[ ! -x "$TASK_NODE" ]]; then
  print -u2 '未找到 Codex 捆绑运行环境，请在 Codex 中重新检查工作区依赖。'
  exit 1
fi
print '正在生成课程报告…'
sh mac_work/tools/rebuild_report.sh
print '正在生成答辩 PPT…'
"$TASK_NODE" mac_work/slides/build_defense_deck.mjs
print '已生成到 mac_work/output。修改文字或字体后，请重新逐页检查。'
