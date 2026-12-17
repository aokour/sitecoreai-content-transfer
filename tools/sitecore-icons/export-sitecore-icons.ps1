<#
  Exports Sitecore's theme icons at one size (default 16x16) from a Sitecore
  XM/XP/AI into a single small zip, for when you have Sitecore PowerShell
  Extensions (SPE) but no access to the server's file system.

  Run it in SPE (Desktop > PowerShell ISE): paste the whole script and run.
  It reads <webroot>\sitecore\shell\themes\standard (one zip per icon set, plus
  any plain folders), copies only the requested size into
  sitecore-icons-16x16.zip as <Set>/16x16/<name>, and offers that zip as a
  download. It only reads the themes folder; the one file it writes is the
  export zip, in the Sitecore data folder (not web-served).

  Then replace assets\sitecore-icons-16x16.zip in the app repo with the
  download and commit it; `npm run dev` / `npm run build` unpack it into
  public\sitecore-icons automatically.

  With direct file access to a themes folder (no SPE), run it in Windows
  PowerShell with explicit paths:
    .\tools\sitecore-icons\export-sitecore-icons.ps1 -Source <themes\standard> -Target .\assets\sitecore-icons-16x16.zip

  Afterwards you can delete the export zip from the server (its path is
  printed at the end).
#>
param(
  [string]$Size = "16x16",
  [string]$Source = [Sitecore.IO.FileUtil]::MapPath("/sitecore/shell/themes/standard"),
  [string]$Target = (Join-Path ([Sitecore.IO.FileUtil]::MapPath([Sitecore.Configuration.Settings]::DataFolder)) "sitecore-icons-$Size.zip")
)

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

if (-not (Test-Path -LiteralPath $Source -PathType Container)) {
  throw "Icon themes folder not found: $Source"
}
if (Test-Path -LiteralPath $Target) { Remove-Item -LiteralPath $Target -Force }

# Everything after the size segment is the icon name; the set is the zip or
# folder name (how Sitecore resolves "<Set>/<size>/<name>" icon paths).
$sizePattern = "(^|[\\/])" + [regex]::Escape($Size) + "[\\/](.+)$"
$seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
$perSet = @{}

$out = [System.IO.Compression.ZipFile]::Open($Target, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  foreach ($zipFile in Get-ChildItem -LiteralPath $Source -Filter *.zip -File) {
    $set = $zipFile.BaseName
    $zip = [System.IO.Compression.ZipFile]::OpenRead($zipFile.FullName)
    try {
      foreach ($entry in $zip.Entries) {
        if (-not $entry.Name -or $entry.FullName -notmatch $sizePattern) { continue }
        $name = "$set/$Size/" + ($Matches[2] -replace '\\', '/')
        if (-not $seen.Add($name)) { continue }
        $in = $entry.Open()
        $copy = $out.CreateEntry($name, [System.IO.Compression.CompressionLevel]::Optimal).Open()
        try { $in.CopyTo($copy) } finally { $copy.Dispose(); $in.Dispose() }
        $perSet[$set] = 1 + [int]$perSet[$set]
      }
    } finally {
      $zip.Dispose()
    }
  }

  foreach ($folder in Get-ChildItem -LiteralPath $Source -Directory) {
    $set = $folder.Name
    foreach ($file in Get-ChildItem -LiteralPath $folder.FullName -Recurse -File) {
      $relativePath = $file.FullName.Substring($folder.FullName.Length).TrimStart('\', '/')
      if ($relativePath -notmatch $sizePattern) { continue }
      $name = "$set/$Size/" + ($Matches[2] -replace '\\', '/')
      if (-not $seen.Add($name)) { continue }
      [void][System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($out, $file.FullName, $name)
      $perSet[$set] = 1 + [int]$perSet[$set]
    }
  }
} finally {
  $out.Dispose()
}

$perSet.GetEnumerator() | Sort-Object Name | ForEach-Object { "{0,-24} {1,6} icons" -f $_.Name, $_.Value }
$total = ($perSet.Values | Measure-Object -Sum).Sum
"`n$total $Size icons in $($perSet.Count) sets, {0:N1} MB -> $Target" -f ((Get-Item -LiteralPath $Target).Length / 1MB)

if ($total -eq 0) {
  Write-Warning "No $Size icons found in $Source"
} elseif (Get-Command Send-File -ErrorAction SilentlyContinue) {
  Send-File -Path $Target
}
