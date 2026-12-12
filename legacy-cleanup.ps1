# Removes what the old zip-based updater (v2.x) registered: the eric-update command,
# its folder, its user PATH entry and its App Paths entry. Other PATH entries are left as they are.
$ErrorActionPreference = 'SilentlyContinue'
$bin = Join-Path $env:LOCALAPPDATA 'EricTracker\bin'
$k = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
if ($k) {
  $p = [string]$k.GetValue('Path', '', [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
  $n = (($p -split ';') | Where-Object { $_ -and ($_.Trim().TrimEnd('\') -ne $bin.TrimEnd('\')) }) -join ';'
  if ($n -ne $p.Trim(';')) { $k.SetValue('Path', $n, [Microsoft.Win32.RegistryValueKind]::ExpandString) }
  $k.Close()
}
[Environment]::SetEnvironmentVariable('ERIC_TRACKER_BIN', $null, 'User')
Remove-Item 'HKCU:\Software\Microsoft\Windows\CurrentVersion\App Paths\eric-update.exe' -Recurse -Force
Remove-Item (Join-Path $env:LOCALAPPDATA 'EricTracker') -Recurse -Force
Remove-Item (Join-Path $env:LOCALAPPDATA 'Microsoft\WindowsApps\eric-update.cmd') -Force
exit 0
