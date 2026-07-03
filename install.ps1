# Instala o plugin SoundPad Controller no Ulanzi Studio local.
# Uso: powershell -ExecutionPolicy Bypass -File install.ps1 [-Restart]
param(
    [switch]$Restart  # fecha e reabre o Ulanzi Studio automaticamente
)

$ErrorActionPreference = 'Stop'

$pluginName = 'com.ulanzi.soundpad.ulanziPlugin'
$src = Join-Path $PSScriptRoot $pluginName
$dstRoot = Join-Path $env:APPDATA 'Ulanzi\UlanziDeck\Plugins'
$dst = Join-Path $dstRoot $pluginName

if (-not (Test-Path $src)) { throw "Pasta do plugin nao encontrada: $src" }
if (-not (Test-Path $dstRoot)) { throw "Ulanzi Studio nao encontrado em $dstRoot. Instale o Ulanzi Studio primeiro." }

$ulanzi = Get-Process -Name UlanziDeck -ErrorAction SilentlyContinue
$ulanziPath = if ($ulanzi) { $ulanzi.Path } else { $null }

if ($ulanzi -and $Restart) {
    Write-Host 'Fechando o Ulanzi Studio...'
    $ulanzi | Stop-Process -Force
    Start-Sleep -Seconds 2
}

Write-Host "Copiando plugin para $dst"
if (Test-Path $dst) { Remove-Item -Recurse -Force $dst }
Copy-Item -Recurse -Force $src $dst

# logs/ e gerado em tempo de execucao; garante que nao vai lixo de dev
if (Test-Path (Join-Path $dst 'logs')) { Remove-Item -Recurse -Force (Join-Path $dst 'logs') }

if ($Restart -and $ulanziPath) {
    Write-Host 'Reabrindo o Ulanzi Studio...'
    Start-Process $ulanziPath
} elseif ($ulanzi) {
    Write-Host 'ATENCAO: reinicie o Ulanzi Studio para carregar o plugin.'
}

Write-Host 'Instalacao concluida.'
