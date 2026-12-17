# 开发与发布

[返回首页](README.md) · [游戏规则与兼容性](V3.0.0.md) · [历史版本](CHANGELOG.md)

## 运行和修改

在仓库根目录打开 `football-career-simulator.html` 即可离线运行。图片和队徽位于 `assets/`。Windows 可通过 `game_window.py` 预览，发行版使用 `build/cfc_game_app.py` 打包。Android 通过 `mobile/sync.py` 同步网页和资源。请直接修改源文件，生成的 `mobile/www` 会在同步时被覆盖。

球员和教练分别维护存档和赛季状态。改动存档结构时请覆盖旧档加载、保存、刷新和重放事件的情形，确认同号槽位互相独立。提交界面变化时请附桌面与手机截图。

## 验证

使用 Node.js 24，从根目录执行完整回归。该命令包含数据检查、旧档迁移、双生涯、整季结算、世界杯路径和教练冒烟测试，无需安装移动端依赖。

```sh
node build/tests/run_all.js
```

若需单独排查教练流程，执行 `node build/cm_smoke_test.js`。浏览器测试需要安装移动端依赖，并将 `CHROME_PATH` 指向本机 Chrome 可执行文件。可选设置 `CFC_SCREENSHOTS` 保存截图。

```sh
npm ci --prefix mobile
node mobile/tools/v3_browser.cjs
```

## Windows 打包

在 Windows 上使用 Python 3.12 虚拟环境和 WebView2 运行时。以下命令在已激活的虚拟环境中运行。

```powershell
python -m pip install pywebview "pyinstaller>=6,<7"
python game_window.py
Set-Location build
python -m PyInstaller --noconfirm 'CFC足球职业生涯模拟器.spec'
Copy-Item 'dist/CFC足球职业生涯模拟器.exe' ..
Set-Location ..
```

## Android 打包

使用 JDK 21、Android SDK 35 和 Capacitor 7。将 `JAVA_HOME` 设为 JDK 目录，使用 `ANDROID_HOME` 或本机 `mobile/android/local.properties` 指定 SDK 路径。网页或资源变化后重新同步。

```powershell
npm ci --prefix mobile
python mobile/sync.py
Set-Location mobile/android
.\gradlew.bat :app:assembleDebug
Set-Location ../..
```

发布签名从本机 `mobile/android/keystore.properties` 读取。也可在 Gradle 命令中用 `-PcfcSigningRoot=路径` 指向含该文件和 `app` 目录的原工程。签名文件、密码、密钥和个人存档不得提交。调试包与正式包签名可能不同，请用独立测试设备或模拟器。

```powershell
Set-Location mobile/android
.\gradlew.bat :app:assembleRelease :app:bundleRelease
Set-Location ../..
python build/verify_release.py
```

最后一步需要两份 Windows EXE 和签名 APK、AAB 都已生成。脚本比较各包中的游戏 HTML 和首页插画，并检查 APK 版本与源码是否一致。

## 发版检查

1. 同步游戏版本、启动页、Android 的 `versionName` 与递增的 `versionCode`，更新首页下载入口与更新日志。
2. 运行完整回归和浏览器测试，核对桌面与竖屏布局、旧档续玩和新档保存。
3. 打包并验证三端。网页离线包须同时包含 HTML 和完整的 `assets/`。对最终下载文件计算 SHA-256。
4. 在验证过的提交创建带注释的 `vX.Y.Z` 标签。把 EXE、APK、AAB、网页 ZIP 和 `SHA256SUMS.txt` 附到 GitHub Release。逐一核对上传后的摘要再公开发布，测试版本勾选预发布。
