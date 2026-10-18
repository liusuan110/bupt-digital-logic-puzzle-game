param(
    [string]$QuartusBin = 'D:\quartus\QuartusII91\QuartusII91\quartus\bin64'
)

$ErrorActionPreference = 'Stop'
$mapExe = Join-Path $QuartusBin 'quartus_map.exe'
$simExe = Join-Path $QuartusBin 'quartus_sim.exe'
if (-not (Test-Path -LiteralPath $mapExe) -or -not (Test-Path -LiteralPath $simExe)) {
    throw 'Quartus II simulator was not found. Pass its bin directory with -QuartusBin.'
}

Push-Location $PSScriptRoot
try {
    node .\test_tick_gen.js generate
    if ($LASTEXITCODE -ne 0) { throw 'tick_gen stimulus generation failed.' }

    & $mapExe sim_tick_gen --generate_functional_sim_netlist
    if ($LASTEXITCODE -ne 0) { throw 'tick_gen functional netlist generation failed.' }

    & $simExe sim_tick_gen --mode=functional --vector_source=stimulus_tick_gen.vcd --simulation_results_format=VCD --overwrite_waveform=on
    if ($LASTEXITCODE -ne 0) { throw 'tick_gen functional simulation failed.' }

    node .\test_tick_gen.js verify
    if ($LASTEXITCODE -ne 0) { throw 'tick_gen exact-cycle assertions failed.' }

    $resultPath = Join-Path $PSScriptRoot '..\results\tick_gen.vcd'
    Copy-Item -LiteralPath '.\db\sim_tick_gen.sim.vcd' -Destination $resultPath -Force
    $resultText = [System.IO.File]::ReadAllText($resultPath)
    $resultText = [System.Text.RegularExpressions.Regex]::Replace(
        $resultText, '[ \t]+(?=\r?$)', '',
        [System.Text.RegularExpressions.RegexOptions]::Multiline)
    [System.IO.File]::WriteAllText($resultPath, $resultText, [System.Text.UTF8Encoding]::new($false))
    Write-Host 'tick_gen simulation passed and waveform archived in results/tick_gen.vcd.'
}
finally {
    Pop-Location
}
