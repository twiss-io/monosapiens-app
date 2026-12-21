param([switch]$BuildOnly)
$ErrorActionPreference='Stop'
$base=Join-Path $env:LOCALAPPDATA 'Monosapiens-Full'
$version='1.0.4402.50'
$cache=Join-Path $base "DesktopSDK\$version"
$output=Join-Path $base 'Desktop'
$compiler="$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
$portrait=(Resolve-Path -LiteralPath "$PSScriptRoot\..\..\..\cockpit\public\figure\F-home.png").Path
if (!(Test-Path -LiteralPath "$base\venv\Scripts\python.exe")) { throw 'Set up the Windows server first.' }
New-Item -ItemType Directory -Force -Path $output,$cache | Out-Null
if (!(Test-Path -LiteralPath "$cache\sdk.zip")) {
  Invoke-WebRequest -UseBasicParsing -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$version/microsoft.web.webview2.$version.nupkg" -OutFile "$cache\sdk.zip"
}
if ((Get-FileHash -LiteralPath "$cache\sdk.zip").Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') {
  throw 'Unexpected WebView2 package.'
}
Expand-Archive -LiteralPath "$cache\sdk.zip" -DestinationPath $cache -Force
$loader="$cache\runtimes\win-x64\native\WebView2Loader.dll"
$sig=Get-AuthenticodeSignature -LiteralPath $loader
if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notmatch '^CN=Microsoft Corporation,') { throw 'Verify the Microsoft WebView2 signature.' }
Add-Type -AssemblyName System.Drawing
$bmp=[Drawing.Bitmap]::new(128,128)
$g=[Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode='AntiAlias'
$pen=[Drawing.Pen]::new([Drawing.Color]::FromArgb(214,228,219,196),2)
$g.FillEllipse([Drawing.Brushes]::Black,0,0,128,128)
$g.TranslateTransform(64,64)
foreach ($n in 1..12) { $g.DrawEllipse($pen,-25,-54,50,108);$g.RotateTransform(15) }
$ico=[Drawing.Icon]::FromHandle($bmp.GetHicon())
$file=[IO.File]::Create("$cache\mark.ico")
try { $ico.Save($file) } finally { $file.Dispose(); $ico.Dispose(); $pen.Dispose(); $g.Dispose(); $bmp.Dispose() }
$core="$cache\lib\net462\Microsoft.Web.WebView2.Core.dll"
$forms="$cache\lib\net462\Microsoft.Web.WebView2.WinForms.dll"
& $compiler /nologo /platform:x64 /target:winexe /codepage:65001 "/out:$cache\Monosapien.exe" "/win32icon:$cache\mark.ico" "/resource:$portrait,F-home.png" /r:System.Windows.Forms.dll /r:System.Drawing.dll "/r:$core" "/r:$forms" "$PSScriptRoot\Monosapien.cs"
if ($LASTEXITCODE -ne 0) {throw 'The desktop build failed.'}
$exe=Join-Path $output 'Monosapien.exe'
if (Get-Process -Name Monosapien -ErrorAction SilentlyContinue | Where-Object Path -eq $exe) {throw 'Close the desktop app before updating.'}
Copy-Item -LiteralPath $loader,$core,$forms,"$cache\Monosapien.exe","$cache\LICENSE.txt" -Destination $output -Force
$bridge=(Resolve-Path -LiteralPath "$PSScriptRoot\..\desktop_bridge.py").Path
[IO.File]::WriteAllText("$output\bridge.txt",$bridge)
if (!$BuildOnly) {
  $shell=New-Object -ComObject WScript.Shell
  foreach ($name in 'DesktopDirectory','Programs') {
    $folder=[Environment]::GetFolderPath($name)
    $path=Join-Path $folder 'Monosapiens.lnk'
    $legacy=Join-Path $folder 'Monosapien.lnk'
    # Leave an existing shortcut to this executable in place without adding a duplicate.
    if ((Test-Path -LiteralPath $legacy) -and $shell.CreateShortcut($legacy).TargetPath -eq $exe) {
      Write-Output $legacy
      continue
    }
    $shortcut=$shell.CreateShortcut($path)
    if ($shortcut.TargetPath -and $shortcut.TargetPath -ne $exe) {throw "The shortcut already belongs to another program: $path"}
    $shortcut.TargetPath=$exe
    $shortcut.WorkingDirectory=$output
    $shortcut.Description='Open your private Monosapiens workspace on this PC'
    $shortcut.IconLocation="$exe,0"
    $shortcut.Save()
    Write-Output $path
  }
}
Write-Output $exe
