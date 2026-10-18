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
    node .\preview_display\generate_preview_display_stimuli.js
    if ($LASTEXITCODE -ne 0) { throw 'Preview/display stimulus generation failed.' }
    $manifest = Get-Content -LiteralPath '.\preview_display\expected_preview_display.json' -Raw | ConvertFrom-Json
    foreach ($group in $manifest.groups) {
        $directory = Join-Path (Join-Path $PSScriptRoot 'preview_display') $group.id
        Push-Location $directory
        try {
            & $mapExe $group.project --generate_functional_sim_netlist
            if ($LASTEXITCODE -ne 0) { throw "Functional map failed: $($group.project)" }
            & $simExe $group.project --mode=functional --vector_source=stimulus_preview_display.vcd --simulation_results_format=VCD --overwrite_waveform=on
            if ($LASTEXITCODE -ne 0) { throw "Functional simulation failed: $($group.project)" }
            $resultPath = Join-Path $PSScriptRoot "results\$($group.resultFile)"
            Copy-Item -LiteralPath "db\$($group.project).sim.vcd" -Destination $resultPath -Force
            $text = [System.IO.File]::ReadAllText($resultPath)
            $text = [System.Text.RegularExpressions.Regex]::Replace($text, '[ \t]+(?=\r?$)', '', [System.Text.RegularExpressions.RegexOptions]::Multiline)
            [System.IO.File]::WriteAllText($resultPath, $text, [System.Text.UTF8Encoding]::new($false))
        }
        finally { Pop-Location }
    }
    node .\preview_display\verify_preview_display_results.js
    if ($LASTEXITCODE -ne 0) { throw 'Preview/display assertions failed.' }
}
finally { Pop-Location }
