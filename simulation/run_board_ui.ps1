param([string]$QuartusBin = '')
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($QuartusBin)) {
    $mapCommand = Get-Command quartus_map.exe -ErrorAction SilentlyContinue
    if ($mapCommand) { $QuartusBin = Split-Path -Parent $mapCommand.Source }
    else { $QuartusBin = 'D:\quartus\QuartusII91\QuartusII91\quartus\bin64' }
}
$mapExe = Join-Path $QuartusBin 'quartus_map.exe'
$simExe = Join-Path $QuartusBin 'quartus_sim.exe'
if (-not (Test-Path -LiteralPath $mapExe) -or -not (Test-Path -LiteralPath $simExe)) { throw 'Quartus functional simulator not found.' }
Push-Location $PSScriptRoot
try {
    node .\board_ui\generate_board_ui_stimuli.js
    if ($LASTEXITCODE -ne 0) { throw 'Board UI stimulus generation failed.' }
    $manifest = Get-Content -LiteralPath '.\board_ui\expected_board_ui.json' -Raw | ConvertFrom-Json
    foreach ($group in $manifest.groups) {
        $directory = Join-Path (Join-Path $PSScriptRoot 'board_ui') $group.id
        $project = "sim_board_ui_$($group.id)"
        Push-Location $directory
        try {
            & $mapExe $project --generate_functional_sim_netlist
            if ($LASTEXITCODE -ne 0) { throw "Functional map failed: $project" }
            & $simExe $project --mode=functional --vector_source=stimulus_board_ui.vcd --simulation_results_format=VCD --overwrite_waveform=on
            if ($LASTEXITCODE -ne 0) { throw "Functional simulation failed: $project" }
            $resultPath = Join-Path $PSScriptRoot "results\$($group.resultFile)"
            Copy-Item -LiteralPath "db\$project.sim.vcd" -Destination $resultPath -Force
            $text = [System.IO.File]::ReadAllText($resultPath)
            $text = [System.Text.RegularExpressions.Regex]::Replace($text, '[ \t]+(?=\r?$)', '', [System.Text.RegularExpressions.RegexOptions]::Multiline)
            [System.IO.File]::WriteAllText($resultPath, $text, [System.Text.UTF8Encoding]::new($false))
        }
        finally { Pop-Location }
    }
    node .\board_ui\verify_board_ui_results.js
    if ($LASTEXITCODE -ne 0) { throw 'Board UI assertions failed.' }
}
finally { Pop-Location }
