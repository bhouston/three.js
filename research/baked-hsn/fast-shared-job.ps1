param([Parameter(Mandatory=$true)][string]$SpecPath)
$ErrorActionPreference = 'Stop'
$spec = Get-Content -LiteralPath $SpecPath -Raw | ConvertFrom-Json
try {
 Add-Type -Path ([string]$spec.source)
 $result = [SwarmJob]::Run([string]$spec.exe,[string[]]$spec.args,[string]$spec.cwd,[string]$spec.stdout,[string]$spec.stderr,[int]$spec.timeoutMs)
 [System.IO.File]::WriteAllText([string]$spec.result, $result + "`n", [System.Text.UTF8Encoding]::new($false))
} catch {
 [System.IO.File]::WriteAllText([string]$spec.result, (@{error=$_.Exception.ToString()} | ConvertTo-Json -Compress) + "`n", [System.Text.UTF8Encoding]::new($false))
 exit 1
}


