# 硒康 · 硒与人体健康智能助手（Android + iOS App）

把单文件网页智能体「硒康」封装成可联网、可下载安装的移动 App（安卓 APK + iOS 未签名 IPA）。仓库只保存壳工程与构建脚本，应用本体在构建时从线上页面取回，因此仓库始终是轻的。

## 应用能力

- **发硒（头发硒）专业判读**：输入 µg/kg 或 mg/kg，输出六段式结构化报告——结论摘要、风险分层徽章、两层口径对照（文献五级 + 机构目标 600–1800 µg/kg）、区间定位表、处置与随访、样品有效性核查、就医红线、参考文献。
- **129 条循证知识库**：本地内置，支持关键词与语义检索，离线可读。
- **语音交互**：原生语音识别（中文连续听写，静音 1.1 秒自动结束）与原生 TTS 朗读。
- **大模型对话**：支持豆包方舟 / DeepSeek / OpenRouter 自填 Key，另提供免 Key 体验通道。
- **报告分享**：App 内把报告导出为 txt 并经系统分享面板发送到微信、邮件、「文件」等。

## 目录结构

```
scripts/fetch-app.mjs     构建期从线上页面反向取回干净的应用 HTML -> www/index.html
scripts/make-assets.mjs   由 resources/*.svg 生成安卓启动器图标、自适应图标、启动图
scripts/make-ios-assets.mjs 由 resources/icon.svg 生成 iOS AppIcon 全套尺寸与启动图
scripts/patch-android.py  给 cap add android 的工程打补丁：权限、<queries>、Release 签名、版本号
scripts/patch-ios.py      给 cap add ios 的工程打补丁：录音/语音识别用途说明、文件共享、版本号、加密声明
resources/icon.svg               摊平图标
resources/icon-round.svg         圆形图标
resources/icon-foreground.svg    自适应图标前景层
.github/workflows/android.yml    构建并发布 APK + IPA 的 CI
```

## 构建

推到 `main` 即自动构建；也可在 Actions 页手动 `Run workflow`。两条流水线：

| job | runner | 触发 | 产物 |
| --- | --- | --- | --- |
| `apk` | ubuntu-latest | 每次 push / 手动 | `sekang-<版本>.apk`（已签名，可直接安装） |
| `ios` | macos-latest | 仅手动（勾选 `build_ios`） | `sekang-ios-<版本>-unsigned.ipa`（未签名，需自行签名后安装） |

两个产物都挂在同一个 GitHub Release（tag `v<版本号>`）下。`ios` job 依赖 `apk` job，避免同时创建 release 冲突。

> **为什么 iOS job 要手动触发**：本账号下的 GitHub 免费 macOS runner 会在排队阶段被立即取消（`macos-14` 与 `macos-latest` 都试过，job 状态为 `cancelled`、0 个步骤、没有分配到 runner），这不是 workflow 写错，而是 macOS 运行器不可用。等账号的 runner 权限恢复后，在 Actions 页 `Run workflow` 勾选 `build_ios` 即可出 IPA。

## 安卓签名

首次构建会用 `keytool` 生成 `signing/sekang.jks` 并自动提交回仓库，口令写在 workflow 的环境变量里。
**同一个证书必须一直保留**，否则新版本无法覆盖安装（会提示「应用未安装」或要求先卸载，卸载会丢配置）。
若要换口令或换证书，需同时修改 `env` 中的 `SEKANG_STORE_PASS` / `SEKANG_KEY_PASS`。

## iOS 分发说明

iOS 不允许下载安装包直接安装，IPA 必须有有效签名。本仓库 CI 用 `CODE_SIGNING_ALLOWED=NO` 构建 **未签名** IPA，用途是提供一个可复现、可直接签名的成品包：

- **免费 Apple ID 侧载**：电脑装 Sideloadly / AltStore，把 IPA 拖进去用 Apple ID 签名装机；证书 7 天过期需重签。
- **付费开发者账号**：在 CI 里注入 `Apple Distribution` 证书与 provisioning profile 后可产出可安装 IPA，或接 `fastlane pilot` 上 TestFlight。
- **零成本替代**：Safari 打开网页版 → 分享 → 添加到主屏幕。页面对 iOS 做了完整适配（`viewport-fit=cover`、16px 字号防聚焦放大、`100dvh` 布局、添加到主屏幕引导、导出走系统分享、语音首次触摸解锁自动播放策略），体验接近原生。

**在任何一台 Mac 上本地出 IPA**（不需要开发者账号，`CODE_SIGNING_ALLOWED=NO`）：

```bash
npm install && node scripts/fetch-app.mjs
npx cap add ios && node scripts/make-ios-assets.mjs
APP_VERSION=1.0.1 python3 scripts/patch-ios.py
npx cap sync ios
cd ios/App && xcodebuild -workspace App.xcworkspace -scheme App -configuration Release \
  -sdk iphoneos -destination 'generic/platform=iOS' -derivedDataPath build \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
mkdir -p Payload && cp -R build/Build/Products/Release-iphoneos/App.app Payload/
zip -qry sekang-ios-1.0.1-unsigned.ipa Payload
```

也可以把这套步骤搬到 Codemagic / Bitrise 等提供免费 macOS 时长的 CI 上跑。

`patch-ios.py` 写入的关键键：`NSMicrophoneUsageDescription`、`NSSpeechRecognitionUsageDescription`（缺这两个，真机上语音识别会静默失败）、`UIFileSharingEnabled` + `LSSupportsOpeningDocumentsInPlace`（导出的报告能在「文件」App 里看到）、`ITSAppUsesNonExemptEncryption=false`（免每次上传的出口合规问询）、`CFBundleShortVersionString` / `CFBundleVersion`（由 `APP_VERSION` 推导，`1.0.1 -> 10001`）。

## 与网页版的关系

网页版仍发布在 `PUBLISH_URL`。App 构建时会拉取该页面并按固定规则重建为干净 HTML：

1. 从第一个 `<meta charset="UTF-8">` 开始截取（前面是宿主运行时）；
2. 截到最后一个 `</html>`；
3. 剔除宿主注入的 `data-inspector-id` 属性；
4. 补回 `<!DOCTYPE html>` 与 `<html lang="zh-CN"><head>`。

重建结果与本地源文件归一化后完全一致，`fetch-app.mjs` 会用关键标记与体积做双重校验，防止取到残缺页面。

因此**改网页版 → 重新发布 → 重跑 CI**，就能同步出新版 App，不需要在仓库里维护那份 500 多 KB 的 HTML。

## 免责声明

本应用为健康科普与检测解读工具，判读结论不构成医疗诊断，异常结果请就医复核。
