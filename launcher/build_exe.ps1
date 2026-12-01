$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$LauncherDir = $PSScriptRoot
$HtmlPath = Join-Path $RootDir "高级计算器.html"
$IconPath = Join-Path $LauncherDir "app.ico"
$SourcePath = Join-Path $LauncherDir "Launcher.cs"
$OutExe = Join-Path $RootDir "高级计算器.exe"

if (!(Test-Path $HtmlPath)) {
    Push-Location $RootDir
    node build.js
    if ($LASTEXITCODE -ne 0) { throw "build.js failed" }
    Pop-Location
}

$Csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (!(Test-Path $Csc)) {
    $Csc = "C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"
}
if (!(Test-Path $Csc)) {
    throw ".NET Framework 4.0 csc.exe not found"
}

Write-Host "Compiling standalone Windows launcher with embedded HTML..."
& $Csc `
    /nologo `
    /target:winexe `
    /optimize+ `
    /utf8output `
    "/win32icon:$IconPath" `
    "/resource:$HtmlPath,AdvCalc.AppHtml" `
    "/out:$OutExe" `
    /reference:System.Windows.Forms.dll `
    "$SourcePath"

if ($LASTEXITCODE -ne 0) { throw "csc.exe compilation failed" }

$info = Get-Item $OutExe
Write-Host ("SUCCESS! Built standalone EXE: {0} ({1:N1} KB)" -f $info.FullName, ($info.Length / 1KB))
