[CmdletBinding()]
param(
	[string]$GameDir = ""
)

$ErrorActionPreference = "Stop"
. (Join-Path $PSScriptRoot "AsarTools.ps1")

function Copy-ModFiles {
	param([string]$Source, [string]$Destination)
	if (-not (Test-Path -LiteralPath $Source)) { throw "The mod folder is missing: $Source" }
	New-Item -ItemType Directory -Path $Destination -Force | Out-Null
	Copy-Item -Path (Join-Path $Source "*") -Destination $Destination -Recurse -Force
}

try {
	$packageRoot = Split-Path -Parent $PSScriptRoot
	$modSource = Join-Path $packageRoot "mod"
	$loaderTemplate = Join-Path $PSScriptRoot "main.inject.js"
	$game = Get-NoobsGameDir -RequestedDir $GameDir
	$asar = Join-Path $game "resources\app.asar"
	$modsRoot = Join-Path $game "resources\mods"
	$modTarget = Join-Path $modsRoot "noobs-allshop"
	$installDir = Join-Path $modTarget ".install"
	$backupPath = Join-Path $installDir "index.js.original"
	$metaPath = Join-Path $installDir "install.json"
	$targetRelativePath = "src/index.js"
	$modVersion = "1.1.0"

	Assert-NoobsNotRunning
	if (-not (Test-Path -LiteralPath $loaderTemplate)) { throw "The installer is incomplete: main.inject.js is missing." }
	Write-Host ""
	Write-Host "Noobs Are Coming - All Shop installer" -ForegroundColor Magenta
	Write-Host "Game: $game"
	Write-Host "Archive: $asar"

	$target = Read-NoobsAsarTarget -AsarPath $asar -RelativePath $targetRelativePath
	$originalBytes = Read-FileSlice -Path $asar -Offset $target.Offset -Count $target.Size
	$originalText = [System.Text.Encoding]::UTF8.GetString($originalBytes)
	$alreadyPatched = $originalText.Contains($script:NoobsAllShopLoaderMarker)

	if ($alreadyPatched) {
		if (-not (Test-Path -LiteralPath $backupPath)) {
			throw "All Shop's loader is already present in app.asar, but its backup file is missing. Use Steam's 'Verify integrity of game files' to restore the game, then run the installer again."
		}
		Copy-ModFiles -Source $modSource -Destination $modTarget
		if (Test-Path -LiteralPath $metaPath) {
			try {
				$existingMeta = Get-Content -LiteralPath $metaPath -Raw | ConvertFrom-Json
				$existingMeta.modVersion = $modVersion
				$existingMeta | ConvertTo-Json | Set-Content -LiteralPath $metaPath -Encoding UTF8
			} catch {
				Write-Host "Warning: mod files were refreshed, but the version field in install.json could not be updated." -ForegroundColor Yellow
			}
		}
		Write-Host "All Shop is already installed. Mod files were refreshed; the game archive was left unchanged." -ForegroundColor Green
		exit 0
	}

	# The bundled main script is mostly formatted source. Removing indentation
	# and blank lines frees plenty of bytes for the small, external loader.
	$stripped = [regex]::Replace($originalText, "(?m)^[ \t]+", "")
	$stripped = [regex]::Replace($stripped, "(?m)^\r?\n", "")
	$stripped = [regex]::Replace($stripped, "(?m)[ \t]+$", "")
	$loaderText = [System.IO.File]::ReadAllText($loaderTemplate, [System.Text.Encoding]::UTF8).Trim()
	$patchedText = $stripped + "`n`n" + $loaderText + "`n"
	$patchedBytes = [System.Text.Encoding]::UTF8.GetBytes($patchedText)
	if ($patchedBytes.Length -gt $target.Size) {
		throw "The game's main process script does not have enough formatting slack for this loader. This game build may be unsupported."
	}

	$finalBytes = New-Object byte[] $target.Size
	[Array]::Copy($patchedBytes, $finalBytes, $patchedBytes.Length)
	for ($i = $patchedBytes.Length; $i -lt $finalBytes.Length; $i++) { $finalBytes[$i] = 0x20 }

	Copy-ModFiles -Source $modSource -Destination $modTarget
	if (-not (Test-Path -LiteralPath $installDir)) { New-Item -ItemType Directory -Path $installDir -Force | Out-Null }
	[System.IO.File]::WriteAllBytes($backupPath, $originalBytes)

	$metadata = [ordered]@{
		mod = "noobs-allshop"
		modVersion = $modVersion
		installedAtUtc = [DateTime]::UtcNow.ToString("o")
		gameDir = $game
		targetPath = $targetRelativePath
		targetOffset = $target.Offset
		targetSize = $target.Size
		archiveSizeAtInstall = $target.ArchiveSize
		originalHash = (Get-ByteArrayHash $originalBytes)
		patchedHash = (Get-ByteArrayHash $finalBytes)
	}
	$metadata | ConvertTo-Json | Set-Content -LiteralPath $metaPath -Encoding UTF8

	try {
		Write-FileSlice -Path $asar -Offset $target.Offset -Bytes $finalBytes
	} catch {
		# Best-effort rollback if writing the archive slice failed.
		try { Write-FileSlice -Path $asar -Offset $target.Offset -Bytes $originalBytes } catch { }
		throw
	}

	Write-Host "Installed successfully." -ForegroundColor Green
	Write-Host "Mod files: $modTarget"
	Write-Host "A backup of the original main-process script was saved so uninstall.ps1 can restore it."
	Write-Host ""
	Write-Host "Launch Noobs Are Coming normally through Steam, then open the shop between waves." -ForegroundColor Cyan
	Write-Host "In co-op each local player gets an independent All Shop panel."
	Write-Host ""
} catch {
	Write-Host ""
	Write-Host "INSTALL FAILED: $($_.Exception.Message)" -ForegroundColor Red
	Write-Host "No game files were intentionally replaced if the error happened before the archive write."
	exit 1
}
