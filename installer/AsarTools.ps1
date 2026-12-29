# Shared helpers for the Noobs Are Coming - All Shop installer.
# Kept compatible with Windows PowerShell 5.1 and PowerShell 7+.

$script:NoobsAllShopLoaderMarker = "/*NoobsAllShop*/"

function Get-NoobsGameDir {
	param([string]$RequestedDir)

	if ($RequestedDir) {
		$resolved = (Resolve-Path -LiteralPath $RequestedDir -ErrorAction Stop).Path
		if (Test-Path -LiteralPath (Join-Path $resolved "resources\app.asar")) {
			return $resolved
		}
		$nested = Join-Path $resolved "Noobs Are Coming"
		if (Test-Path -LiteralPath (Join-Path $nested "resources\app.asar")) {
			return $nested
		}
		throw "The folder does not look like a Noobs Are Coming installation: $resolved"
	}

	$steamRoots = New-Object System.Collections.Generic.List[string]
	$registryKeys = @(
		"HKCU:\Software\Valve\Steam",
		"HKLM:\SOFTWARE\WOW6432Node\Valve\Steam",
		"HKLM:\SOFTWARE\Valve\Steam"
	)
	foreach ($key in $registryKeys) {
		try {
			$props = Get-ItemProperty -Path $key -ErrorAction Stop
			foreach ($name in @("SteamPath", "InstallPath")) {
				$value = $props.$name
				if ($value) {
					$steamRoots.Add($value.Replace("/", "\"))
				}
			}
		} catch {
			# This registry view is not present. Try the next one.
		}
	}
	$steamRoots.Add("C:\Program Files (x86)\Steam")
	$steamRoots.Add("C:\Program Files\Steam")

	$libraries = New-Object System.Collections.Generic.List[string]
	foreach ($root in $steamRoots) {
		if (-not $root) { continue }
		$root = $root.TrimEnd("\")
		if (-not $libraries.Contains($root)) { $libraries.Add($root) }
		$vdf = Join-Path $root "steamapps\libraryfolders.vdf"
		if (Test-Path -LiteralPath $vdf) {
			$text = Get-Content -LiteralPath $vdf -Raw -ErrorAction SilentlyContinue
			foreach ($match in [regex]::Matches($text, '"path"\s+"([^"]+)"')) {
				$path = $match.Groups[1].Value.Replace("\\", "\")
				if ($path -and -not $libraries.Contains($path)) { $libraries.Add($path) }
			}
		}
	}

	foreach ($library in $libraries) {
		$candidate = Join-Path $library "steamapps\common\Noobs Are Coming"
		if (Test-Path -LiteralPath (Join-Path $candidate "resources\app.asar")) {
			return $candidate
		}
	}

	throw "Noobs Are Coming was not found. Pass its folder with -GameDir, for example: -GameDir 'D:\SteamLibrary\steamapps\common\Noobs Are Coming'"
}

function Read-NoobsAsarTarget {
	param(
		[string]$AsarPath,
		[string]$RelativePath = "src/index.js"
	)

	if (-not (Test-Path -LiteralPath $AsarPath)) { throw "app.asar was not found: $AsarPath" }
	$fileInfo = Get-Item -LiteralPath $AsarPath
	$stream = [System.IO.File]::Open($AsarPath, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
	try {
		$reader = New-Object System.IO.BinaryReader($stream)
		$sizeBuf = $reader.ReadBytes(8)
		if ($sizeBuf.Length -ne 8) { throw "app.asar is too small." }
		$headerPickle = [BitConverter]::ToUInt32($sizeBuf, 4)
		if ($headerPickle -lt 16 -or $headerPickle -gt 64MB) { throw "app.asar has an unexpected header size." }
		$headerBuf = $reader.ReadBytes([int]$headerPickle)
		if ($headerBuf.Length -ne $headerPickle) { throw "app.asar header is truncated." }
	} finally {
		$stream.Close()
	}

	$jsonLength = [BitConverter]::ToUInt32($headerBuf, 4)
	if ($jsonLength -le 0 -or (8 + $jsonLength) -gt $headerPickle) { throw "app.asar header JSON is invalid." }
	$jsonText = [System.Text.Encoding]::UTF8.GetString($headerBuf, 8, [int]$jsonLength)
	$root = $jsonText | ConvertFrom-Json
	$segments = $RelativePath.Replace("/", "\").Split("\")
	$node = $root
	foreach ($segment in $segments) {
		$property = $node.files.PSObject.Properties[$segment]
		if (-not $property) { throw "This game build does not contain $RelativePath." }
		$node = $property.Value
	}
	if (-not $node.offset -or -not $node.size) { throw "$RelativePath is not a regular file in app.asar." }

	$relativeOffset = [int64]::Parse([string]$node.offset)
	$headerEnd = 8 + [int64]$headerPickle
	return [pscustomobject]@{
		Offset = $headerEnd + $relativeOffset
		Size = [int]$node.size
		RelativePath = $RelativePath
		HeaderPickle = [int64]$headerPickle
		ArchiveSize = [int64]$fileInfo.Length
		Root = $root
	}
}

function Read-FileSlice {
	param([string]$Path, [int64]$Offset, [int]$Count)
	$bytes = New-Object byte[] $Count
	$stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
	try {
		[void]$stream.Seek($Offset, [System.IO.SeekOrigin]::Begin)
		$read = 0
		while ($read -lt $Count) {
			$n = $stream.Read($bytes, $read, $Count - $read)
			if ($n -le 0) { throw "Unexpected end of file while reading app.asar." }
			$read += $n
		}
	} finally {
		$stream.Close()
	}
	return ,$bytes
}

function Write-FileSlice {
	param([string]$Path, [int64]$Offset, [byte[]]$Bytes)
	$stream = [System.IO.File]::Open($Path, [System.IO.FileMode]::Open, [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None)
	try {
		[void]$stream.Seek($Offset, [System.IO.SeekOrigin]::Begin)
		$stream.Write($Bytes, 0, $Bytes.Length)
		$stream.Flush($true)
	} finally {
		$stream.Close()
	}
}

function Get-ByteArrayHash {
	param([byte[]]$Bytes)
	$sha = [System.Security.Cryptography.SHA256]::Create()
	try {
		$hash = $sha.ComputeHash($Bytes)
	} finally {
		$sha.Dispose()
	}
	return ([BitConverter]::ToString($hash).Replace("-", "").ToLowerInvariant())
}

function Get-TextHash {
	param([string]$Text)
	return (Get-ByteArrayHash ([System.Text.Encoding]::UTF8.GetBytes($Text)))
}

function Assert-NoobsNotRunning {
	$processes = @(Get-Process -Name "Noobs Are Coming" -ErrorAction SilentlyContinue)
	if ($processes.Count -gt 0) {
		throw "Please close Noobs Are Coming before installing or uninstalling the mod."
	}
}
