# Builds the three signed release APKs and Play Store bundles (AAB) one after another (low priority, little memory) into releases/.
#   powershell -ExecutionPolicy Bypass -File scripts\build-release-apks.ps1            all three
#   powershell -ExecutionPolicy Bypass -File scripts\build-release-apks.ps1 UserApk    only one
#   ... -Skip aab   (or apk)   leaves that kind out. The version comes from each app's android/app/build.gradle: raise versionCode for every Play Store upload.
# Signing keys: keystores/*.jks, passwords in ~/.gradle/gradle.properties (APNAZO_*). Logs: releases/logs.
param([string[]]$Only, [string[]]$Skip)
$R = Split-Path $PSScriptRoot -Parent
$logs = "$R\releases\logs"
New-Item -ItemType Directory -Force $logs | Out-Null
(Get-Process -Id $PID).PriorityClass = 'BelowNormal' # child processes inherit it
# The PC must not go to sleep half-way (it stopped a build for an hour). Lasts only as long as this script; closing the lid still sleeps.
$awake = Add-Type -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);' -Name Power -Namespace Build -PassThru
[void]$awake::SetThreadExecutionState([uint32]'0x80000001')
$apps = [ordered]@{ UserApk = 'Apnazo'; RestuarntApk = 'Apnazo-Partner'; DeliveryApk = 'Apnazo-Rider' }
foreach ($a in $apps.Keys) {
    if ($Only -and $Only -notcontains $a) { continue }
    $t = Get-Date
    $ver = [regex]::Match((Get-Content "$R\$a\android\app\build.gradle" -Raw), 'versionName "([^"]+)"').Groups[1].Value
    # the old files of this app go first, so releases/ never offers an outdated one ('Apnazo-v*' does not match Partner or Rider)
    Remove-Item "$R\releases\$($apps[$a])-v*.apk", "$R\releases\$($apps[$a])-v*.aab" -Force -ErrorAction SilentlyContinue
    Set-Location "$R\$a\android"
    $common = '--max-workers=2 --no-parallel --no-daemon "-Dorg.gradle.jvmargs=-Xmx2560m -XX:MaxMetaspaceSize=768m" -Pkotlin.compiler.execution.strategy=in-process -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease --console=plain'
    # APK: for installing by hand (64-bit phones). AAB: for the Play Store, which hands each phone its own part, so 32-bit phones are in it too.
    $jobs = @(
        @{ kind = 'apk'; task = ':app:assembleRelease'; abi = 'arm64-v8a'; out = 'app\build\outputs\apk\release\app-release.apk' },
        @{ kind = 'aab'; task = ':app:bundleRelease'; abi = 'armeabi-v7a,arm64-v8a'; out = 'app\build\outputs\bundle\release\app-release.aab' }
    )
    foreach ($j in $jobs) {
        if ($Skip -contains $j.kind) { continue }
        Remove-Item $j.out -Force -ErrorAction SilentlyContinue # never copy the result of an earlier build
        cmd /c ".\gradlew.bat $($j.task) `"-PreactNativeArchitectures=$($j.abi)`" $common > `"$logs\$a-$($j.kind).log`" 2>&1 < NUL"
        $code = $LASTEXITCODE
        if ($code -eq 0 -and (Test-Path $j.out)) { Copy-Item $j.out "$R\releases\$($apps[$a])-v$ver-release.$($j.kind)" -Force }
        '{0} {1} exit {2} at {3:N1} min' -f $a, $j.kind, $code, ((Get-Date) - $t).TotalMinutes
    }
}
