param(
    [string]$KeystorePass = $env:ADVCALC_KS_PASS,
    [string]$KeyPass = $env:ADVCALC_KEY_PASS,
    [string]$KeyAlias = $(if ($env:ADVCALC_KEY_ALIAS) { $env:ADVCALC_KEY_ALIAS } else { "advcalc" }),
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $PSScriptRoot
$AndroidDir = $PSScriptRoot
$WorkDir = Join-Path $env:TEMP "advcalc_apk_work"
$BuildDir = Join-Path $WorkDir "build"
$AssetsDir = Join-Path $WorkDir "assets"
$ResDir = Join-Path $WorkDir "res"
$SrcDir = Join-Path $WorkDir "src"
$ManifestPath = Join-Path $WorkDir "AndroidManifest.xml"

$SdkRoot = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { Join-Path $env:LOCALAPPDATA "Android\Sdk" }
$BuildTools = Join-Path $SdkRoot "build-tools\34.0.0"
$AndroidJar = Join-Path $SdkRoot "platforms\android-34\android.jar"

$Aapt2 = Join-Path $BuildTools "aapt2.exe"
$D8 = Join-Path $BuildTools "d8.bat"
$ZipAlign = Join-Path $BuildTools "zipalign.exe"
$ApkSigner = Join-Path $BuildTools "apksigner.bat"

if (!(Test-Path $Aapt2) -or !(Test-Path $AndroidJar)) {
    throw "Android SDK build-tools 34.0.0 or platforms/android-34 not found at $SdkRoot"
}

if (-not $SkipTests) {
    Write-Host "[0/6] Running automated unit tests (release gate)..."
    Push-Location $RootDir
    try {
        node tests/math.test.js
        if ($LASTEXITCODE -ne 0) { throw "math.test.js failed" }
        node tests/editor.test.js
        if ($LASTEXITCODE -ne 0) { throw "editor.test.js failed" }
        node tests/calculus_ext.test.js
        if ($LASTEXITCODE -ne 0) { throw "calculus_ext.test.js failed" }
    } finally {
        Pop-Location
    }
}

if ([string]::IsNullOrWhiteSpace($KeystorePass)) {
    $sec = Read-Host -AsSecureString "Enter Android release keystore password (or set env ADVCALC_KS_PASS)"
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
    try {
        $KeystorePass = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    }
}
if ([string]::IsNullOrWhiteSpace($KeystorePass)) {
    throw "Keystore password is required. Pass -KeystorePass or set ADVCALC_KS_PASS."
}
if ([string]::IsNullOrWhiteSpace($KeyPass)) {
    $KeyPass = $KeystorePass
}

Write-Host "[1/6] Building latest standalone web bundle..."
Push-Location $RootDir
node build.js
if ($LASTEXITCODE -ne 0) { throw "build.js failed" }
Pop-Location

if (Test-Path $WorkDir) { Remove-Item -Recurse -Force $WorkDir }
New-Item -ItemType Directory -Force -Path $WorkDir, $AssetsDir, "$BuildDir\gen", "$BuildDir\classes", "$BuildDir\dex" | Out-Null

# Stage sources in ASCII temp directory so aapt2/d8 never hit Windows non-ASCII path issues
Copy-Item (Join-Path $RootDir "高级计算器.html") (Join-Path $AssetsDir "index.html") -Force
Copy-Item (Join-Path $AndroidDir "res") $ResDir -Recurse -Force
Copy-Item (Join-Path $AndroidDir "src") $SrcDir -Recurse -Force
Copy-Item (Join-Path $AndroidDir "AndroidManifest.xml") $ManifestPath -Force

Write-Host "[2/6] Compiling & linking Android resources (aapt2)..."
& $Aapt2 compile --dir $ResDir -o "$BuildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 compile failed" }

& $Aapt2 link `
    -I $AndroidJar `
    --manifest $ManifestPath `
    -A $AssetsDir `
    --java "$BuildDir\gen" `
    --auto-add-overlay `
    -o "$BuildDir\unaligned.apk" `
    "$BuildDir\res.zip"
if ($LASTEXITCODE -ne 0) { throw "aapt2 link failed" }

Write-Host "[3/6] Compiling Java sources (javac)..."
$javaFiles = @(
    (Get-ChildItem "$BuildDir\gen" -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName),
    (Get-ChildItem $SrcDir -Recurse -Filter "*.java" | Select-Object -ExpandProperty FullName)
)
& javac --release 8 -encoding UTF-8 -classpath $AndroidJar -d "$BuildDir\classes" @javaFiles
if ($LASTEXITCODE -ne 0) { throw "javac failed" }

Write-Host "[4/6] Converting bytecode to DEX (d8)..."
$classFiles = Get-ChildItem "$BuildDir\classes" -Recurse -Filter "*.class" | Select-Object -ExpandProperty FullName
& $D8 --release --min-api 24 --lib $AndroidJar --output "$BuildDir\dex" @classFiles
if ($LASTEXITCODE -ne 0) { throw "d8 failed" }

# Add classes.dex to APK cleanly
python -c "
import zipfile, sys
apk, dex = sys.argv[1], sys.argv[2]
with zipfile.ZipFile(apk, 'a', compression=zipfile.ZIP_DEFLATED) as zf:
    zf.write(dex, 'classes.dex')
" "$BuildDir\unaligned.apk" "$BuildDir\dex\classes.dex"
if ($LASTEXITCODE -ne 0) { throw "Adding classes.dex failed" }

Write-Host "[5/6] Aligning & signing APK (zipalign + apksigner)..."
& $ZipAlign -f -p 4 "$BuildDir\unaligned.apk" "$BuildDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "zipalign failed" }

$JavaHomeLine = (cmd /c "java -XshowSettings:properties -version 2>&1" | Select-String "java\.home\s*=" | Select-Object -First 1).ToString()
$RealJavaHome = ($JavaHomeLine -split "=", 2)[1].Trim()
$Keytool = Join-Path $RealJavaHome "bin\keytool.exe"

$KeystorePersistent = Join-Path $AndroidDir "release.keystore"
$KeystoreWork = Join-Path $WorkDir "release.keystore"
if (Test-Path $KeystorePersistent) {
    Copy-Item $KeystorePersistent $KeystoreWork -Force
} else {
    & $Keytool -genkeypair `
        -keystore $KeystoreWork `
        -storepass $KeystorePass `
        -keypass $KeyPass `
        -alias $KeyAlias `
        -keyalg RSA -keysize 2048 -validity 10950 `
        -dname "CN=AdvCalculator, OU=Mobile, O=AdvCalc, L=Shanghai, ST=Shanghai, C=CN"
    if ($LASTEXITCODE -ne 0) { throw "keytool failed" }
    Copy-Item $KeystoreWork $KeystorePersistent -Force
}

$SignedWorkApk = Join-Path $BuildDir "signed.apk"
& $ApkSigner sign --ks $KeystoreWork --ks-pass "pass:$KeystorePass" --key-pass "pass:$KeyPass" --ks-key-alias $KeyAlias --out $SignedWorkApk "$BuildDir\aligned.apk"
if ($LASTEXITCODE -ne 0) { throw "apksigner sign failed" }

Write-Host "[6/6] Verifying APK signature..."
& $ApkSigner verify --verbose $SignedWorkApk
if ($LASTEXITCODE -ne 0) { throw "apksigner verify failed" }

$FinalApk = Join-Path $RootDir "高级计算器.apk"
Copy-Item $SignedWorkApk $FinalApk -Force

# Clean temp directory
Remove-Item -Recurse -Force $WorkDir -ErrorAction SilentlyContinue

$info = Get-Item $FinalApk
Write-Host ""
Write-Host ("SUCCESS! Built signed APK: {0} ({1:N1} KB)" -f $info.FullName, ($info.Length / 1KB))
