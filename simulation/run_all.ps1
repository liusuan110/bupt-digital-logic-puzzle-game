param(
    [string]$QuartusBin = '',
    [switch]$CoreOnly,
    [switch]$SkipPlots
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
    node .\verify_source_contracts.js
    if ($LASTEXITCODE -ne 0) { throw 'Source contract verification failed.' }
    node ..\verify_goal_solutions.js
    if ($LASTEXITCODE -ne 0) { throw 'Complete target-solution ROM verification failed.' }

    node .\generate_stimuli.js
    if ($LASTEXITCODE -ne 0) { throw 'Stimulus generation failed.' }

    $cases = @(
        @{ Directory = 'game_ctrl'; Project = 'sim_game_ctrl'; Input = 'stimulus_game_ctrl.vcd'; Result = 'game_ctrl.vcd' },
        @{ Directory = 'score_ctrl'; Project = 'sim_score_ctrl'; Input = 'stimulus_score_ctrl.vcd'; Result = 'score_ctrl.vcd' },
        @{ Directory = 'keypad_ctrl'; Project = 'sim_keypad_ctrl'; Input = 'stimulus_keypad_ctrl.vcd'; Result = 'keypad_ctrl.vcd' },
        @{ Directory = 'buzzer_ctrl'; Project = 'sim_buzzer_ctrl'; Input = 'stimulus_buzzer_ctrl.vcd'; Result = 'buzzer_ctrl.vcd' },
        @{ Directory = 'piece_core'; Project = 'sim_piece_core'; Input = 'stimulus_piece_core.vcd'; Result = 'piece_core.vcd' },
        @{ Directory = 'layout_loader'; Project = 'sim_layout_loader'; Input = 'stimulus_layout_loader.vcd'; Result = 'layout_loader.vcd' }
    )

    foreach ($case in $cases) {
        Push-Location $case.Directory
        try {
            & $mapExe $case.Project --generate_functional_sim_netlist
            if ($LASTEXITCODE -ne 0) { throw "Functional netlist generation failed: $($case.Project)" }

            & $simExe $case.Project --mode=functional --vector_source=$($case.Input) --simulation_results_format=VCD --overwrite_waveform=on
            if ($LASTEXITCODE -ne 0) { throw "Functional simulation failed: $($case.Project)" }

            Copy-Item -LiteralPath ".\db\$($case.Project).sim.vcd" -Destination "..\results\$($case.Result)" -Force
            $resultPath = (Resolve-Path -LiteralPath "..\results\$($case.Result)").Path
            $resultText = [System.IO.File]::ReadAllText($resultPath)
            $resultText = [System.Text.RegularExpressions.Regex]::Replace(
                $resultText,
                '[ \t]+(?=\r?$)',
                '',
                [System.Text.RegularExpressions.RegexOptions]::Multiline)
            [System.IO.File]::WriteAllText(
                $resultPath,
                $resultText,
                [System.Text.UTF8Encoding]::new($false))
        }
        finally {
            Pop-Location
        }
    }

    node .\verify_results.js
    if ($LASTEXITCODE -ne 0) { throw 'Simulation assertion verification failed.' }
    if (-not $SkipPlots) {
        node .\render_waveforms.js
        if ($LASTEXITCODE -ne 0) { throw 'Waveform rendering failed.' }
    }

    if (-not $CoreOnly) {
        & .\run_multisolution.ps1 -QuartusBin $quartusBin
        if (-not $?) { throw 'Exhaustive multi-solution regression failed.' }
        & .\tick_gen\run_tick_gen.ps1 -QuartusBin $quartusBin
        if (-not $?) { throw 'Shared-divider regression failed.' }
        & .\run_board_ui.ps1 -QuartusBin $quartusBin
        if (-not $?) { throw 'Board direction and victory-bitmap regression failed.' }
        & .\run_preview_display.ps1 -QuartusBin $quartusBin
        if (-not $?) { throw 'Exact preview timing and blank-digit regression failed.' }
    }

    Write-Host 'All functional simulations verified.'
}
finally {
    Pop-Location
}
