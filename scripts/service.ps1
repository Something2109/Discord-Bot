# Install or remove the bot as a Windows service with NSSM (https://nssm.cc).
# Run it in an administrator PowerShell, from anywhere:
#   .\scripts\service.ps1 install    # after npm run compile
#   .\scripts\service.ps1 remove
# Then: Start-Service DiscordBot, Stop-Service DiscordBot, Get-Service DiscordBot.
param(
  [Parameter(Mandatory)][ValidateSet("install", "remove")][string]$Action,
  [string]$Name = "DiscordBot"
)
$ErrorActionPreference = "Stop"

$nssm = (Get-Command nssm -ErrorAction SilentlyContinue).Source
if (-not $nssm) { throw "nssm is not in the PATH, download it from https://nssm.cc" }

if ($Action -eq "remove") {
  & $nssm stop $Name
  & $nssm remove $Name confirm
  return
}

$root = Split-Path $PSScriptRoot -Parent
$node = (Get-Command node).Source
if (-not (Test-Path (Join-Path $root "dist\app.js"))) { throw "Run npm run compile first" }

& $nssm install $Name $node "dist\app.js"
& $nssm set $Name AppDirectory $root
& $nssm set $Name Description "Discord bot with the Minecraft server"
& $nssm set $Name Start SERVICE_AUTO_START
# Stop with Ctrl+C, so the bot stops the Minecraft server and saves the world.
# The bot waits at most 2 minutes for it, before NSSM kills it.
& $nssm set $Name AppStopMethodSkip 6
& $nssm set $Name AppStopMethodConsole 130000
# Start it again 10 seconds after a crash, not after a clean exit
& $nssm set $Name AppExit Default Restart
& $nssm set $Name AppExit 0 Exit
& $nssm set $Name AppRestartDelay 10000
# What the bot prints, the log folder keeps its own log too
& $nssm set $Name AppStdout (Join-Path $root "log\service.log")
& $nssm set $Name AppStderr (Join-Path $root "log\service.log")
& $nssm set $Name AppRotateFiles 1
& $nssm set $Name AppRotateBytes 10485760

Write-Host "Installed $Name, start it with: Start-Service $Name"
