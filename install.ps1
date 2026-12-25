[CmdletBinding()]
param([string]$Serial)
$ErrorActionPreference = 'Stop'
$package = "com.tingmian.sleep"
$apk = Join-Path $PSScriptRoot 'output\android\tingmian-1.1.0.apk'
$expected = (Get-Content -LiteralPath "$apk.sha256" -Raw).Trim().Split(" ")[0]
if ((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -ne $expected) {
    throw '安装包校验失败，请检查文件。'
}
$adb = (Get-Command adb.exe -ErrorAction SilentlyContinue).Source
if (-not $adb) {
    $adb = @($env:ANDROID_HOME,$env:ANDROID_SDK_ROOT,"$env:LOCALAPPDATA\Android\Sdk","D:\Android\Sdk") |
        Where-Object { $_ } | ForEach-Object {Join-Path $_ 'platform-tools\adb.exe'} |
        Where-Object {Test-Path -LiteralPath $_ -PathType Leaf} | Select-Object -First 1
}
if (-not $adb) {throw '未找到 Android SDK 中的 adb.exe，请指定 ANDROID_HOME。'}
function Invoke-DeviceAdb {
    $result = & $adb -s $Serial @args
    if ($LASTEXITCODE -ne 0) {throw ("设备操作失败。"+($result -join " "))}
    $result -join [Environment]::NewLine
}
$available = @(& $adb devices | ForEach-Object { if ($_ -match '^(\S+)\s+device\s*$') {$Matches[1]} })
if (-not $Serial) {
    if ($available.Count -eq 0) {throw '尚未识别到手机。请连接数据线，解锁并允许 USB 调试。'}
    if ($available.Count -ne 1) {throw '发现多台设备，请用 -Serial 指定手机序列号。'}
    $Serial = $available[0]
    if ((Invoke-DeviceAdb shell getprop ro.product.model).Trim() -ne 'RMX5200') {
        throw '这台设备的型号与之前的真我 GT8 Pro 不同。请用 -Serial 明确指定目标。'
    }
}
if ($Serial -notin $available) {throw '指定的手机没有连接或未授权 USB 调试。'}
$services = Invoke-DeviceAdb shell dumpsys activity services $package
if ($services -notmatch 'ACTIVITY MANAGER SERVICES') {throw '无法检查收音状态，未安装。'}
if ($services -match 'NightService') {throw '听眠正在记录。请结束后再升级。'}
Write-Output "正在覆盖安装听眠 1.1.0，将保留应用数据。"
$installed = Invoke-DeviceAdb install -r $apk
if ($installed -notmatch 'Success') {throw $installed}
$meta = Invoke-DeviceAdb shell dumpsys package $package
if ($meta -notmatch 'versionName=1\.1\.0\b') {throw '手机上的版本不是 1.1.0，请检查安装结果。'}
$packagePath = Invoke-DeviceAdb shell pm path $package
if ($packagePath -notmatch '(?m)^package:(/\S+/base\.apk)\s*$') {throw '无法核对安装路径。'}
$packageHash = Invoke-DeviceAdb shell sha256sum $Matches[1]
if ($packageHash.Split(" ")[0] -ne $expected) {throw '设备文件与本机安装包不一致。'}
$started = Invoke-DeviceAdb shell am start -W -n "$package/.MainActivity"
if ($started -notmatch 'Status:\s*ok') {throw $started}
Write-Output '已校验并启动听眠 1.1.0。未开启麦克风。'
