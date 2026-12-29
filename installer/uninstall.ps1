[CmdletBinding()]
param(
	[string]$GameDir = ""
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "AsarTools.ps1")

try {
	$game = Get-NoobsGameDir -RequestedDir $GameDir
	$asar = Join-Path $game "resources\app.asar"
	$modsRoot = Join-Path $game "resources\mods"
	$modTarget = Join-Path $modsRoot "noobs-allshop"
	$installDir = Join-Path $modTarget ".install"
	$backupPath = Join-Path $installDir "index.js.original"
	$metaPath = Join-Path $installDir "install.json"

	Assert-NoobsNotRunning
	Write-Host ""
	Write-Host "Noobs Are Coming - All Shop uninstaller" -ForegroundColor Magenta
	Write-Host "Game: $game"

	if (-not (Test-Path -LiteralPath $backupPath) -or -not (Test-Path -LiteralPath $metaPath)) {
		throw "No All Shop backup was found in the game folder. If the game still has the All Shop loader, use Steam's 'Verify integrity of game files' to restore app.asar."
	}

	$metadata = Get-Content -LiteralPath $metaPath -Raw | ConvertFrom-Json
	$targetRelativePath = "src/index.js"
	if ($metadata.targetPath) { $targetRelativePath = [string]$metadata.targetPath }
	$target = Read-NoobsAsarTarget -AsarPath $asar -RelativePath $targetRelativePath
	$offset = [int64]$metadata.targetOffset
	$size = [int]$metadata.targetSize
	if ($offset -ne $target.Offset -or $size -ne $target.Size) {
		throw "The game archive layout changed since All Shop was installed (probably a game update). Nothing was overwritten. Use Steam's 'Verify integrity of game files' to restore the game, then delete resources\mods\noobs-allshop."
	}

	$currentBytes = Read-FileSlice -Path $asar -Offset $offset -Count $size
	$currentHash = Get-ByteArrayHash $currentBytes
	$backupBytes = [System.IO.File]::ReadAllBytes($backupPath)
	$backupHash = Get-ByteArrayHash $backupBytes

	if ($currentHash -eq [string]$metadata.patchedHash) {
		Write-FileSlice -Path $asar -Offset $offset -Bytes $backupBytes
		Write-Host "Restored the original game script." -ForegroundColor Green
	} elseif ($currentHash -eq $backupHash) {
		Write-Host "The game script already matches the original. No archive write was needed." -ForegroundColor Yellow
	} else {
		throw "The game script no longer matches the All Shop patch. Nothing was overwritten. Use Steam's 'Verify integrity of game files' to restore the game."
	}

	Remove-Item -LiteralPath $modTarget -Recurse -Force
	# Remove the empty mods folder only when no other mods live there.
	if (Test-Path -LiteralPath $modsRoot) {
		$remaining = @(Get-ChildItem -LiteralPath $modsRoot -Force -ErrorAction SilentlyContinue)
		if ($remaining.Count -eq 0) { Remove-Item -LiteralPath $modsRoot -Force -ErrorAction SilentlyContinue }
	}

	Write-Host "All Shop was uninstalled successfully." -ForegroundColor Green
	Write-Host "Saves and achievements were not modified."
	Write-Host ""
} catch {
	Write-Host ""
	Write-Host "UNINSTALL FAILED: $($_.Exception.Message)" -ForegroundColor Red
	Write-Host "No game files were deleted or overwritten if the error happened before verification finished."
	exit 1
}
