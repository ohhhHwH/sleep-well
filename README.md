# 听眠 1.1.0 · Android 睡眠声音日记

支持夜眠与午休，按时段查看动作声、环境音、疑似鼾声和摩擦声。经当次同意后，可在报告中回听本机加密保存的关键录音。睡眠深浅只提供实验性线索。应用包名为 `com.tingmian.sleep`，支持 ARM64 手机。

![听眠 1.1 午休与报告预览，使用模拟数据](doc/preview-1.1.png)

- [产品设计方案](doc/tingmian-design.pdf) 与 [最初的界面原型](doc/prototype.html) 记录了设计目标和一晚示例。原型不访问麦克风。
- [应用使用、实现和实机验证](doc/android.md) 说明实际交付范围和待验证事项。
- [离线声音模型](doc/audio-model.md) 列出模型来源、阈值和已知限制。

## 构建与验证

需要 JDK 17、Android SDK 35、Build Tools 34 和 Android Platform Tools。指定 `ANDROID_HOME` 或在未纳入版本管理的 `local.properties` 填写 `sdk.dir`。项目内含 Gradle 8.7 Wrapper、模型和推理运行库。首次构建需要获取 Android Gradle Plugin、JUnit 等构建依赖。

Windows 上在项目根目录执行以下命令。macOS 或 Linux 请使用 `./gradlew`。构建成功后，APK 位于 `app/build/outputs/apk/local/app-local.apk`。仓库不包含预编译 APK 或签名密钥。

```powershell
.\gradlew.bat testDebugUnitTest assembleLocal
```

JavaScript 测试使用 Node.js。两组界面测试还需要 Playwright 与 Chromium，可通过 `PW_CHROME` 设置浏览器路径。界面测试在电脑上模拟原生接口，不访问手机。可选环境变量 `SCREENSHOTS` 指定截图目录。

```powershell
node --test tests/sleep-cues.test.cjs
node --test tests/report-flow.cjs tests/nap-flow.cjs
```

## 连接手机安装

先结束进行中的收音，再连接手机并允许 USB 调试。将下方的 `设备序列号` 换成第一条命令列出的目标设备序列号。

```powershell
adb devices -l
adb -s 设备序列号 install -r app/build/outputs/apk/local/app-local.apk
adb -s 设备序列号 shell am start -W -n com.tingmian.sleep/.MainActivity
```

`local` 变体使用开发机的 Android 调试签名证书，关闭应用调试。覆盖升级需使用相同证书。请勿卸载旧版本来处理签名冲突，卸载会清除本机私有记录。安装与启动命令不会自动授权录音或开启收音。

若本机已有原始交付文件 `output/android/tingmian-1.1.0.apk` 及其 `.sha256` 校验文件，也可以用 `.\install.ps1` 升级真我 GT8 Pro。脚本会检查收音服务和安装包，安装后核对手机版本和文件校验值。多台设备或其他机型请用 `-Serial` 指定目标。

## 源码入口

| 模块 | 作用 |
| --- | --- |
| [MainActivity](app/src/main/java/com/tingmian/sleep/MainActivity.java) | 本机资源加载、权限申请、录音控制、片段回听 |
| [NightService](app/src/main/java/com/tingmian/sleep/NightService.java) | 前台服务、定时结束、收音状态、暂停恢复、片段筛选 |
| [SoundEngine](app/src/main/java/com/tingmian/sleep/SoundEngine.java) | LiteRT 本地推理、类别筛选和音量降级 |
| [NightLog](app/src/main/java/com/tingmian/sleep/NightLog.java) | 事件合并、分钟音量、有效时长和中断区间 |
| [SessionTiming](app/src/main/java/com/tingmian/sleep/SessionTiming.java) | 夜间固定结束时间与午休时长 |
| [HighlightRecorder](app/src/main/java/com/tingmian/sleep/HighlightRecorder.java) | 保留事件前后的短片段、分散同类事件、限制总数 |
| [Vault](app/src/main/java/com/tingmian/sleep/Vault.java) | Android Keystore 加密、记录与片段管理、旧版片段过期 |
| [睡眠线索](app/src/main/assets/ui/sleep.js) | 按时段对照动作声、呼吸声、干扰与自报醒来时间 |
| [本机界面](app/src/main/assets/ui) | 睡前、夜眠、午休、报告、七天趋势、近邻建议与行动计划 |
| [自动测试](app/src/test/java/com/tingmian/sleep) | 分类边界、八小时跨日统计、中断与时间合并 |

原型 `index.html` 单独保留。安装包只加载 `app/src/main/assets/ui` 中的应用界面，不包含原型的模拟数据。
