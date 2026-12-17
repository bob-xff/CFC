# CFC · 足球职业生涯模拟器

从 16 岁的青训球员踢起，或接过一家俱乐部的教鞭。CFC 是一款以中国足球为起点的单人模拟游戏，支持离线游玩。

**[下载 V3.0.0 测试版](https://github.com/bob-xff/CFC/releases/tag/v3.0.0)**　·　[更新日志](CHANGELOG.md)　·　[玩法与版本说明](V3.0.0.md)　·　[反馈问题](https://github.com/bob-xff/CFC/issues/new/choose)

![CFC 桌面首页，分别新建或继续球员与教练生涯](docs/screenshots/careers.png)

## 选择平台

| 平台 | 下载 | 启动方式 |
| --- | --- | --- |
| Windows | [桌面版 EXE](https://github.com/bob-xff/CFC/releases/download/v3.0.0/CFC-V3.0.0.exe) | 下载后直接运行。程序未做 Windows 代码签名，系统可能提示未知发布者。 |
| Android | [安装包 APK](https://github.com/bob-xff/CFC/releases/download/v3.0.0/CFC-V3.0.0.apk) | 安装签名 APK。已有同签名旧版时直接覆盖安装，保留应用数据。 |
| 浏览器 | [网页离线包 ZIP](https://github.com/bob-xff/CFC/releases/download/v3.0.0/CFC-V3.0.0-Web.zip) | 完整解压，保留同目录的 `assets` 文件夹，打开 `football-career-simulator.html`。 |

[SHA-256 校验清单](https://github.com/bob-xff/CFC/releases/download/v3.0.0/SHA256SUMS.txt)　·　[Android 商店分发包 AAB](https://github.com/bob-xff/CFC/releases/download/v3.0.0/CFC-V3.0.0.aab)　·　[全部版本](https://github.com/bob-xff/CFC/releases)

## 第一个赛季

### 球员模式

选择位置和 U17 球队，再从三项专训中选一项。八条训练路线各有两次关键球机会。求稳能拿 1 分，冒险成功能拿 2 分，失手会损失状态。

想提升专精，赛季出场要达到预计场次的 60%，专训至少拿到 3 分。可以在成长页查看进度。**快进会跳过尚未完成的挑战**，第一次玩建议逐步推进。

### 教练模式

从三份邀约中选队。打开比赛日，比较三套策略的攻守预估，在战术板上点选两名球员交换位置。转会时同时留意转会费和年薪，还价只有一次机会。

在第三场联赛结束前，可以向董事会承诺精简薪资、培养青年或冲击上游。选“青春风暴”时，记得让 U21 球员首发。达标可获得声望，留任还能拿到下赛季的预算奖励。

<p align="center">
  <img src="docs/screenshots/training.png" width="30%" alt="手机端球员专训">
  <img src="docs/screenshots/matchday.png" width="30%" alt="手机端教练比赛日">
  <img src="docs/screenshots/halftime.png" width="30%" alt="手机端中场调整">
</p>

## 存档与升级

- 球员和教练各有三个本机存档槽。选好槽位后自动保存，两种身份的同号槽互相独立。
- 桌面版、浏览器和 Android 各自保存进度，设备之间不会自动同步。卸载应用、清理浏览器数据或更换浏览器配置可能丢失进度。
- 旧球员档从下一次开季起可选专训。旧教练档本赛季尚未签承诺时不会被追罚。
- 首页右上角可切换主题和音乐。按 Esc 或 Android 返回键可退回上一级。

## 反馈与开发

[报告游戏问题](https://github.com/bob-xff/CFC/issues/new?template=bug_report.yml)　·　[提交玩法建议](https://github.com/bob-xff/CFC/issues/new?template=feature_request.yml)　·　[运行、测试与打包](CONTRIBUTING.md)

仓库中的 `football-career-simulator.html` 是三端共用的游戏入口。当前数据快照包含 240 支球队、5,501 条球员记录，部分跨队同名记录仍待核实。详见[版本验收记录](V3.0.0.md)。

## 数据与致谢

本项目为非商业个人项目。球队队徽版权归各俱乐部所有，部分队徽来自 TheSportsDB。球员姓名与身价数据来自 Transfermarkt 公开页面，仅供学习使用。界面设计参考 EA FC 系列，背景音乐使用 Web Audio API 生成。
