param(
    [string]$QuartusBin = ''
)

$ErrorActionPreference = 'Stop'

if ([string]::IsNullOrWhiteSpace($QuartusBin)) {
    $mapCommand = Get-Command quartus_map.exe -ErrorAction SilentlyContinue
    $simCommand = Get-Command quartus_sim.exe -ErrorAction SilentlyContinue
    if ($mapCommand -and $simCommand) {
        $QuartusBin = Split-Path -Parent $mapCommand.Source
    }
    else {
        $knownPath = 'D:\quartus\QuartusII91\QuartusII91\quartus\bin64'
        if (Test-Path -LiteralPath $knownPath) {
            $QuartusBin = $knownPath
        }
    }
}

$quartusBin = $QuartusBin
$mapExe = Join-Path $quartusBin 'quartus_map.exe'
$simExe = Join-Path $quartusBin 'quartus_sim.exe'

if (-not (Test-Path -LiteralPath $mapExe) -or -not (Test-Path -LiteralPath $simExe)) {
    throw 'Quartus II simulator was not found. Add its bin64 directory to PATH or pass -QuartusBin.'
}

Push-Location $PSScriptRoot
try {
    node .\generate_stimuli.js

    $cases = @(
        @{ Directory = 'game_ctrl'; Project = 'sim_game_ctrl'; Input = 'game_ctrl_input.vcd'; Result = 'game_ctrl.vcd' },
        @{ Directory = 'score_ctrl'; Project = 'sim_score_ctrl'; Input = 'score_ctrl_input.vcd'; Result = 'score_ctrl.vcd' },
        @{ Directory = 'piece_core'; Project = 'sim_piece_core'; Input = 'piece_core_input.vcd'; Result = 'piece_core.vcd' },
        @{ Directory = 'layout_loader'; Project = 'sim_layout_loader'; Input = 'layout_loader_input.vcd'; Result = 'layout_loader.vcd' }
    )

    foreach ($case in $cases) {
        Push-Location $case.Directory
        try {
            & $mapExe $case.Project --generate_functional_sim_netlist
            if ($LASTEXITCODE -ne 0) { throw "Functional netlist generation failed: $($case.Project)" }

            & $simExe $case.Project --mode=functional --vector_source=$($case.Input) --simulation_results_format=VCD --overwrite_waveform=on
            if ($LASTEXITCODE -ne 0) { throw "Functional simulation failed: $($case.Project)" }

            Copy-Item -LiteralPath ".\db\$($case.Project).sim.vcd" -Destination "..\results\$($case.Result)" -Force
        }
        finally {
            Pop-Location
        }
    }

    node .\verify_results.js
    node .\render_waveforms.js
}
finally {
    Pop-Location
}
