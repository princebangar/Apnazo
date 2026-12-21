# Builds the three signed release APKs one after another (low priority, little memory) into releases/.
#   powershell -ExecutionPolicy Bypass -File scripts\build-release-apks.ps1            all three
#   powershell -ExecutionPolicy Bypass -File scripts\build-release-apks.ps1 UserApk    only one
# Signing keys: keystores/*.jks, passwords in ~/.gradle/gradle.properties (APNAZO_*). Logs: releases/logs.
param([string[]]$Only)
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
    # the old APK of this app goes first, so releases/ never offers an outdated one ('Apnazo-v*' does not match Partner or Rider)
    Remove-Item "$R\releases\$($apps[$a])-v*.apk" -Force -ErrorAction SilentlyContinue
    Set-Location "$R\$a\android"
    $build = '.\gradlew.bat :app:assembleRelease -PreactNativeArchitectures=arm64-v8a --max-workers=2 --no-parallel --no-daemon "-Dorg.gradle.jvmargs=-Xmx2560m -XX:MaxMetaspaceSize=768m" -Pkotlin.compiler.execution.strategy=in-process -x lintVitalAnalyzeRelease -x lintVitalReportRelease -x lintVitalRelease --console=plain'
    cmd /c "$build > `"$logs\$a.log`" 2>&1 < NUL"
    $code = $LASTEXITCODE
    $apk = 'app\build\outputs\apk\release\app-release.apk'
    if ($code -eq 0 -and (Test-Path $apk)) { Copy-Item $apk "$R\releases\$($apps[$a])-v1.0-release.apk" -Force }
    '{0} exit {1} in {2:N1} min' -f $a, $code, ((Get-Date) - $t).TotalMinutes
}
