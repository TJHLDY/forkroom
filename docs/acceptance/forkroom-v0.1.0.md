# 分岔室 v0.1.0 个人安装版验收

- 状态：**PASS**
- 日期：2026-07-13
- 范围：源码、浏览器流程、Tauri 桌面生命周期、NSIS 安装、真实快捷方式与最终关闭

## 交付物

| 交付物 | SHA-256 |
| --- | --- |
| `src-tauri/target/release/bundle/nsis/分岔室_0.1.0_x64-setup.exe` | `2f8c35d30f93a36aa03ab97b2c6c467c5ea98d23a50d343b223b922e94358893` |
| `src-tauri/target/release/forkroom.exe` | `bc1612e6068a6c40c7afe89befa2d304ca52b87ba8e78ebbbace9ad727c21c7a` |
| `%LOCALAPPDATA%/分岔室/forkroom.exe` | `d8a114c8593860cbba700bc95daef9de10535a8a90f5eb3ce6bf8f0b82241d18` |
| `%LOCALAPPDATA%/分岔室/uninstall.exe` | `c0f2f8d4d96297fd0ccf2733a9fd7d68c24c5de8d40f224c77772e846a5b97e9` |

安装器状态为 `NotSigned`，这是个人版的明确边界。release 与 installed EXE 长度同为 8,557,056 字节；字节级比较只发现偏移 `6443058–6443060` 的三字节差异，内置标记由 `__TAURI_BUNDLE_TYPE_VAR_UNK` 变为 `__TAURI_BUNDLE_TYPE_VAR_NSS`。这与 Tauri 的 NSIS bundle type 标记一致，因此三个产物分别固定并验证，而不笼统要求主 EXE 哈希相等。

## 自动化验收

- Vitest：6 个文件、31 个测试，全部通过；包含本地存储写入失败时的可见告警回归。
- TypeScript：`npm run typecheck` 通过。
- Vite：`npm run build` 通过；1576 个模块，JS 230.29 kB（gzip 72.45 kB），CSS 63.42 kB（gzip 30.18 kB）。
- Playwright：37 个断言、14 张截图，全部通过；额外覆盖三路径与四路径的真实列布局、SVG 路径数和横向溢出。
- Playwright viewport：1440×900、Tauri 默认 1280×820、1280×800、1024×720。
- 浏览器控制台/页面错误：0。
- 外部网络请求：0。
- Playwright 报告：`output/playwright/report.json`，2026-07-13 18:09:17Z–18:09:31Z。
- Playwright 报告 SHA-256：`23c1d9e8ff0ea195a7945137a0f8da58f9fd501b747ac040b754d5dffa867f1f`。

视觉回归同时固定了默认 Tauri 尺寸下的标题换行：`光下。` 必须保持在同一行，避免出现孤立的“下。”。

## 真实桌面验收

- NSIS `/S` 当前用户静默安装退出码：0。
- 桌面快捷方式与开始菜单快捷方式都指向 `%LOCALAPPDATA%/分岔室/forkroom.exe`。
- 从桌面快捷方式冷启动成功，窗口响应正常，标题为「分岔室 / FORK」。
- 默认窗口 1280×820 真实视觉检查通过。
- 配置的最小窗口为 960×680；Windows 外框实际观测为 976×719，定义页、阶段轨、底部操作和自有放弃确认层均可用。
- 两路径完整流程从空白状态走到不可变收据；三路径与四路径的列布局、SVG 路径数和横向溢出另有浏览器断言。
- 放弃确认层在最小窗口中完整可见，`Escape` 取消与确认放弃均通过。
- 单实例检查：第二次启动进程退出码 0，运行中实例数保持 1。
- 模拟 `localStorage.setItem` 失败时，当前窗口保留内存中的工作内容，并持续显示「尚未保存、不要关闭、先复制重要内容」的可见告警。
- 最终从真实窗口执行 `Alt+F4` 后，`forkroom` 进程数为 0。
- 验收后已清除样例决定，安装态保持空白。

## 可追溯证据

- 验收 JSON：`output/acceptance/forkroom-v0.1.0-installed-20260713T181549118Z.json`
- 验收 JSON SHA-256：`ed7a130688d677d92747a21adf0bc49cccef15c3b7e5e5c53fa5a269f67b39ce`
- Playwright 报告：`output/playwright/report.json`

`output/` 是本机验收证据目录，不进入源码提交；本文件固定其关键数值和哈希。

## 安全与边界

- 空 capability 仅允许主窗口，不调用 Shell、文件系统、sidecar 或远程 API。
- CSP 为本地自包含资源设置，运行不依赖外部网络。
- 数据只保存在版本化 `localStorage`；损坏数据进入可导出/重置的恢复门。
- 没有账号、云端同步、遥测、AI 判断或自动备份。
- 当前版本仅为个人本机使用，未签名，不适合公开分发。

## 产品判定

分岔室与黎明台没有重复建设：黎明台是持续积累与执行的日常工作台；分岔室是单问题、低频、高不确定性的决策仪器。它不读取 Obsidian，不管理项目，也不生成待办，完成一张收据后即结束一次使用。
