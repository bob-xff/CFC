# CFC 足球职业生涯模拟器 · V3.0.0

一款以中国足球为起点的离线单人生涯游戏。选择成为球员或教练，每种身份各有三个本机存档槽。

| 身份 | 第一天 | 赛季中 | 季末 |
| --- | --- | --- | --- |
| 球员 | 16 岁加入 U17，按位置选择专训 | 决定关键球打法，处理剧情和转会，争取国家队席位 | 查看出场、专精、荣誉与晋升 |
| 教练 | 挑选合同，接手球队，选择董事会承诺 | 比较三种策略，调整首发和替补，临场指挥、续约、引援 | 结算声望、留任预算和下一份邀约 |

[查看 V3.0.0 方案、旧版问题、规则与兼容说明](V3.0.0.md)

## 开始游戏

- 浏览器版下载仓库并解压，保留 `assets` 目录，直接打开 `football-career-simulator.html`。音乐和主题按钮在首页右上角。
- Windows 发行包运行 `CFC足球职业生涯模拟器.exe`。源码也可以用安装了 pywebview 的 Python 运行 `game_window.py`。
- Android 安装签名 APK。覆盖更新需要同包名、同签名。AAB 供应用商店分发。二进制文件按仓库惯例单独打包。

进入主页后选“新建球员”或“新建教练”。选定存档槽后会自动保存。按 Esc 或安卓返回键可退回上一级。浏览器、窗口程序和安卓分开存储，换设备不会自动同步。

## 验证

Node.js 24 可运行完整回归。检查覆盖游戏脚本语法、设计变量、数据、历史存档迁移、两种生涯、赛季结算和世界杯路径。

```sh
node build/tests/run_all.js
node build/cm_smoke_test.js
```

浏览器测试依赖 `mobile` 中的 puppeteer-core。安装依赖并将环境变量 `CHROME_PATH` 指向本机 Chrome 可执行文件。可选设置 `CFC_SCREENSHOTS` 指定截图目录。

```sh
npm ci --prefix mobile
node mobile/tools/v3_browser.cjs
```

## 构建

桌面版使用 Python 3.12、pywebview 和 PyInstaller 6。Android 工程使用 JDK 21、SDK 35 和 Capacitor 7。请将 Gradle 的 JDK 路径设置为本机安装位置。正式包通过本机的 `mobile/android/keystore.properties` 提供签名配置，也可以用 Gradle 参数 `-PcfcSigningRoot` 指向保存该配置和 app 目录的原工程。签名材料不入库。

```powershell
Set-Location build
python -m PyInstaller --noconfirm 'CFC足球职业生涯模拟器.spec'
Copy-Item 'dist/CFC足球职业生涯模拟器.exe' ..
Set-Location ..
python mobile/sync.py
Set-Location mobile/android
.\gradlew.bat :app:assembleRelease :app:bundleRelease
Set-Location ../..
python build/verify_release.py
```

### 数据与存档

`build/data` 包含 V2.7 延续的数据快照、同名裁决和评分标定。队伍、球员和身价使用赛季快照与模拟数据，不实时联网。游戏中的金银铜分档由本作定义。更新数据后运行 `node build/validate_data.mjs football-career-simulator.html`。请勿运行已废弃的旧版重组脚本。

## CHANGELOG

### V3.0.0 · 双生涯

- 新增双入口、深浅色、手机分步建档与底部导航、桌面双栏比赛日和战术板。
- 新增 8 条球员专训路线、16 个关键球场景、赛季反馈和跨季专精。
- 新增三种董事会承诺、赛前策略预估、俱乐部来信、引援可行性排序与续约直达。
- 修复存档写入失败、串槽、重复转会、赛果重放、工资预算和离队替补。增加两个旧版共四份测试档和浏览器流程测试。

### V2.7 · 数据与测试

- 重建球员数据快照、分拆球员池并校准总评，新增数据验证和赛季回归。


### V2.6.5（2026-09-29）— 漫画风视觉重构 + 内核强化 + 剧情扩充
- **漫画风视觉体系**：新增 V2.6.5 覆盖层（米白斜纹底 / 墨绿粗描边 / 金黄主色 / 硬投影 / 大圆角），同时适配玩家模式 `:root`、`html[data-theme="light"]`、`html[data-theme="dark"]` 与教练模式 `--cm-*` 令牌；参考《冠军之心：足球生涯》的漫画表达
- **内核强化**：
  - 确定性积分榜 `simulateLeagueTable`（赛季种子驱动，替换原 `buildLeagueStandings`），赛果可复现
  - 球员停赛 / 伤停系统：事件新增 `suspend` / `injure` 字段，按周扣减出场与产量
  - 24 项成就系统 `ACHIEVEMENTS` + `checkAchievements`，含联赛冠军等荣誉回填
- **剧情扩充**：新增 14 个 STORY_EVENTS —— 队长袖标与领袖成长（`lead_armband` / `lead_halftime`）、媒体危机（`crisis_social` / `crisis_fans`）、转会拉锯与经纪人博弈（`nego_agent` / `nego_deadline`）、俱乐部动荡（`club_newboss` / `club_relegation`）、国家队派系与点球心理战（`nt_faction` / `nt_penalty`）、留洋文化冲突（`abroad_language` / `abroad_clash`）、告别巡礼（`farewell_tour` / `farewell_last`）
- **三路子代理并行 review**（架构 / UI / 玩法），P0/P1 全修复：标题渐变字不可见、四级卡色浅底可读性、浅色主题规则对冲、`meBoost` 权重过高、积分榜冠军荣誉缺失、剧情链断裂（`captain_deferred` / `refused_farewell`）
- 四套回归测试 0 失败（133 + 95 + 81 + 93 = 402 通过）
- 三件套交付：exe / APK / AAB，内嵌 HTML sha256 与主文件完全一致

### V2.6.4（2026-09-21）— 教练模式全面升级
- **智能球探**：基于本队阵型位置缺口（最薄弱位置优先 50%）+ 性价比 + 潜力多维推荐；UI 显示推荐理由标签（补位置缺口 / 高潜新星 / 性价比 / 对位加强 / 补深度）
- **教练模式续约系统**：合同剩余 ≤1 年的本队球员自动进入「待续约」清单；可按要价续约（涨薪 20-35%，延长 2-3 年，谈判式成功率）；可挂牌出售；教练主页顶部加「X 名球员合同即将到期」提醒卡
- **全球合同倒计时**：赛季推进（`cmOffseasonWorld`）时遍历所有球队扣减 `contract`，到期球员自动进入自由球员池
- **旧档兼容**：`cmMigrateSave` 自动补 `contract` 字段（默认 3 年）、`season.renewals` 数组（默认空）
- 三路独立审计：架构/算法/UI 全部 P0/P1 修复
- 四套回归测试 0 失败（~620 通过）

### V2.6.3（2026-09-21）— 德转真实球员/身价全面更新
- 75 支球队、约 1800 名球员真实替换（CSL16 + CL1 16 + J1/J2 16 + K1 8 + SAU 7 + QAT 6 + UAE 6）
- 中文名规范（日本汉字实名 / 韩国汉字姓名 / 外交通行译名）
- 球队升降级：水原三星→金泉尚武、大邱FC→大田韩亚市民、乌姆沙拉尔→阿拉比
- 3 位主帅联网核实（金泉尚武=朱承镇、大田韩亚民众=黄善洪、阿拉比=科斯明·孔特拉）

### V2.6.2（2026-09-15）— 美术风格优化 + BGM 系统
- 美术：球场网格氛围背景、触屏按压回弹、卡片悬浮抬升、标题渐变字
- BGM：Web Audio 程序化合成四首场景曲目（主菜单 92bpm / 球员 112bpm / 教练 84bpm / 比赛 140bpm）
- 自定义背景音乐：游戏内导入本机音频（mp3/ogg/m4a/wav），IndexedDB 持久化

### V2.6.1（2026-09-11）— 经济加固 + 全真实数据
- 经济漏洞封堵：免签即卖同窗套利、关窗后操作、AI 报价倒挂、预算膨胀、解约欠款
- 引擎修复：声望 88+ 传奇可获豪门邀约、声望谷底强制挂印
- 中超 16 队 + 欧洲豪门主帅 2026 年 9 月真实在任快照

## 许可证

本项目为非商业个人项目，所有球队队徽版权归原俱乐部所有。
游戏内球员姓名 / 身价数据来自 Transfermarkt 公开页面，仅供学习使用。

## 致谢

- Transfermarkt（德转）公开数据
- TheSportsDB（部分队徽来源）
- EA FC 系列（视觉风格参考）
- Web Audio API（程序化 BGM 引擎）

---

**GitHub**: https://github.com/bob-xff/CFC
**当前最新** V3.0.0
