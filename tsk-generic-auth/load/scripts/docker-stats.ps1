# Samples "docker stats" for one compose project into a CSV until a stop file appears. Started by run-load.cmd.
param(
    [Parameter(Mandatory = $true)][string]$Project,
    [Parameter(Mandatory = $true)][string]$OutFile,
    [Parameter(Mandatory = $true)][string]$StopFile,
    [int]$EverySeconds = 5
)
"epochSeconds,container,cpuPercent,memUsage,memPercent,netIO,blockIO,pids" | Out-File -FilePath $OutFile -Encoding ascii
$format = '{{.Name}},{{.CPUPerc}},{{.MemUsage}},{{.MemPerc}},{{.NetIO}},{{.BlockIO}},{{.PIDs}}'
while (-not (Test-Path $StopFile)) {
    $ids = @(docker ps -q --filter "label=com.docker.compose.project=$Project")
    if ($ids.Count -gt 0) {
        $now = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
        docker stats --no-stream --format $format @ids 2>$null |
            ForEach-Object { "$now,$_" } |
            Out-File -FilePath $OutFile -Append -Encoding ascii
    }
    Start-Sleep -Seconds $EverySeconds
}
Remove-Item $StopFile -ErrorAction SilentlyContinue
