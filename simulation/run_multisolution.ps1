param([string]$QuartusBin = '')
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($QuartusBin)) {
    $mapCommand = Get-Command quartus_map.exe -ErrorAction SilentlyContinue
    if ($mapCommand) { $QuartusBin = Split-Path -Parent $mapCommand.Source }
    else { $QuartusBin = 'D:\quartus\QuartusII91\QuartusII91\quartus\bin64' }
}
$mapExe = Join-Path $QuartusBin 'quartus_map.exe'
$simExe = Join-Path $QuartusBin 'quartus_sim.exe'
if (-not (Test-Path -LiteralPath $mapExe) -or -not (Test-Path -LiteralPath $simExe)) {
    throw 'Quartus II functional simulator not found; pass -QuartusBin.'
}
Push-Location $PSScriptRoot
try {
    node .\generate_multisolution_stimuli.js
    if ($LASTEXITCODE -ne 0) { throw 'Independent multi-solution stimulus generation failed.' }
    $manifest = Get-Content -LiteralPath '.\multisolution\expected_multisolution.json' -Raw | ConvertFrom-Json
    $running = @()
    foreach ($group in $manifest.groups) {
        $caseDirectory = Join-Path (Join-Path $PSScriptRoot 'multisolution') $group.id
        $project = "sim_multisolution_$($group.id)"
        # Reuse the established standalone core source list in separate DBs.
        $qsf = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'piece_core\sim_piece_core.qsf'))
        $qsf = $qsf.Replace('stimulus_piece_core.vcd', 'stimulus_multisolution.vcd').Replace('../../', '../../../')
        $qpf = [System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'piece_core\sim_piece_core.qpf')).Replace('sim_piece_core', $project)
        [System.IO.File]::WriteAllText((Join-Path $caseDirectory "$project.qsf"), $qsf, [System.Text.UTF8Encoding]::new($false))
        [System.IO.File]::WriteAllText((Join-Path $caseDirectory "$project.qpf"), $qpf, [System.Text.UTF8Encoding]::new($false))
        Push-Location $caseDirectory
        try {
            & $mapExe $project --generate_functional_sim_netlist
            if ($LASTEXITCODE -ne 0) { throw "Functional netlist generation failed: $project" }
        }
        finally { Pop-Location }
        $arguments = @($project, '--mode=functional', '--vector_source=stimulus_multisolution.vcd',
            '--simulation_results_format=VCD', '--overwrite_waveform=on')
        $process = Start-Process -FilePath $simExe -ArgumentList $arguments -WorkingDirectory $caseDirectory -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput (Join-Path $caseDirectory 'quartus_sim_stdout.log') `
            -RedirectStandardError (Join-Path $caseDirectory 'quartus_sim_stderr.log')
        # Cache the process handle while it exists so Windows PowerShell can
        # retrieve ExitCode even when a short group finishes before our wait.
        $null = $process.Handle
        $running += @{ Process = $process; Directory = $caseDirectory; Project = $project; Result = $group.vcdFile }
        Write-Host "Started $project with $($group.cases) cases (PID $($process.Id))."
    }
    foreach ($run in $running) {
        $run.Process.WaitForExit()
        $run.Process.Refresh()
        if ($run.Process.ExitCode -ne 0) {
            Get-Content -LiteralPath (Join-Path $run.Directory 'quartus_sim_stdout.log') -Tail 30
            Get-Content -LiteralPath (Join-Path $run.Directory 'quartus_sim_stderr.log') -Tail 30
            throw "Quartus functional simulation failed: $($run.Project)"
        }
        $resultPath = Join-Path $PSScriptRoot "results\$($run.Result)"
        Copy-Item -LiteralPath (Join-Path $run.Directory "db\$($run.Project).sim.vcd") -Destination $resultPath -Force
        $resultText = [System.IO.File]::ReadAllText($resultPath)
        $resultText = [System.Text.RegularExpressions.Regex]::Replace($resultText,
            '[ \t]+(?=\r?$)', '', [System.Text.RegularExpressions.RegexOptions]::Multiline)
        [System.IO.File]::WriteAllText($resultPath, $resultText, [System.Text.UTF8Encoding]::new($false))
        Write-Host "Completed $($run.Project)."
    }
    node .\verify_multisolution_results.js
    if ($LASTEXITCODE -ne 0) { throw 'Multi-solution VCD assertions failed.' }
}
finally { Pop-Location }
