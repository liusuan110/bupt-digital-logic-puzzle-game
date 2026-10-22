$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path -Parent $PSScriptRoot
$runtimeRoot = Join-Path $env:USERPROFILE '.cache\codex-runtimes\codex-primary-runtime\dependencies'
$taskPython = Join-Path $runtimeRoot 'python\python.exe'
$taskNode = Join-Path $runtimeRoot 'node\bin\node.exe'
if (-not (Test-Path -LiteralPath $taskPython) -or -not (Test-Path -LiteralPath $taskNode)) {
    throw 'Codex bundled Python/Node runtime is unavailable.'
}
& $taskPython -X utf8 (Join-Path $PSScriptRoot 'tools\rebuild_report.py') --render
if ($LASTEXITCODE -ne 0) { throw 'Report build failed; previous output preserved.' }
& $taskNode (Join-Path $PSScriptRoot 'slides\build_defense_deck.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Presentation build failed; inspect tmp build diagnostics.' }
Write-Output 'Report and PPT rebuilt in mac_work/output. Review the rendered pages before submission.'
