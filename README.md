# 硒康 · 硒与人体健康智能助手（Android App）

把单文件网页智能体「硒康」封装成可联网、可下载安装的安卓 App。仓库只保存壳工程与构建脚本，应用本体在构建时从线上页面取回，因此仓库始终是轻的。

## 应用能力

- **发硒（头发硒）专业判读**：输入 µg/kg 或 mg/kg，输出六段式结构化报告——结论摘要、风险分层徽章、两层口径对照（文献五级 + 机构目标 600–1800 µg/kg）、区间定位表、处置与随访、样品有效性核查、就医红线、参考文献。
- **129 条循证知识库**：本地内置，支持关键词与语义检索，离线可读。
- **语音交互**：原生语音识别（中文连续听写，静音 1.1 秒自动结束）与原生 TTS 朗读。
- **大模型对话**：支持豆包方舟 / DeepSeek / OpenRouter 自填 Key，另提供免 Key 体验通道。
- **报告分享**：App 内把报告导出为 txt 并经系统分享面板发送到微信、邮件等。

## 目录结构

```
scripts/fetch-app.mjs    构建期从线上页面反向取回干净的应用 HTML -> www/index.html
scripts/make-assets.mjs  由 resources/*.svg 生成启动器图标、自适应图标、启动图
scripts/patch-android.py 给 cap add android 的工程打补丁：权限、<queries>、Release 签名、版本号
resources/icon.svg               摊平图标
resources/icon-round.svg         圆形图标
resources/icon-foreground.svg    自适应图标前景层
.github/workflows/android.yml    构建并发布 APK 的 CI
```

## 构建

推到 `main` 即自动构建；也可在 Actions 页手动 `Run workflow`。

产出的 APK 会挂到 GitHub Release（tag `v<版本号>`），手机直接下载安装即可。

## 签名

首次构建会用 `keytool` 生成 `signing/sekang.jks` 并自动提交回仓库，口令写在 workflow 的环境变量里。
**同一个证书必须一直保留**，否则新版本无法覆盖安装（会提示「应用未安装」或要求先卸载，卸载会丢配置）。
若要换口令或换证书，需同时修改 `env` 中的 `SEKANG_STORE_PASS` / `SEKANG_KEY_PASS`。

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
