#!/usr/bin/env python3
"""对 cap add android 生成的工程打补丁：权限、需要的 <queries>、Release 签名、版本号。

全部按「已存在就跳过」处理，可重复执行。
"""
import os
import re
import sys
from pathlib import Path

ROOT = Path(".")
MANIFEST = ROOT / "android/app/src/main/AndroidManifest.xml"
GRADLE = ROOT / "android/app/build.gradle"
STRINGS = ROOT / "android/app/src/main/res/values/strings.xml"

PERMS_MARK = "<!-- sekang:perms -->"
PERMS = f"""    {PERMS_MARK}
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <!-- 语音识别与本地 TTS 在 Android 11+ 需要包可见性声明 -->
    <queries>
        <intent>
            <action android:name="android.speech.RecognitionService" />
        </intent>
        <intent>
            <action android:name="android.intent.action.TTS_SERVICE" />
        </intent>
    </queries>

"""

SIGNING = """
    signingConfigs {
        release {
            // 证书与口令由工作流通过环境变量注入；仓库内的 signing/ 目录用于保持签名稳定，
            // 使后续升级版本可以直接覆盖安装而不丢失已保存的模型 Key 与历史记录。
            storeFile file(System.getenv("SEKANG_KEYSTORE") ?: "../../signing/sekang.jks")
            storePassword System.getenv("SEKANG_STORE_PASS") ?: "sekang2026"
            keyAlias System.getenv("SEKANG_KEY_ALIAS") ?: "sekang"
            keyPassword System.getenv("SEKANG_KEY_PASS") ?: "sekang2026"
        }
    }
"""


def fail(msg):
    print(f"[patch] 失败: {msg}")
    sys.exit(1)


def patch_manifest():
    if not MANIFEST.exists():
        fail(f"未找到 {MANIFEST}")
    xml = MANIFEST.read_text(encoding="utf-8")
    if PERMS_MARK in xml:
        print("[patch] manifest 权限已存在，跳过")
        return
    m = re.search(r"<manifest\b[^>]*>\s*", xml)
    if not m:
        fail("manifest 结构异常，找不到 <manifest> 根节点")
    xml = xml[: m.end()] + "\n" + PERMS + xml[m.end():]
    MANIFEST.write_text(xml, encoding="utf-8")
    print("[patch] manifest 已加入权限与 queries")


def patch_gradle():
    if not GRADLE.exists():
        fail(f"未找到 {GRADLE}")
    g = GRADLE.read_text(encoding="utf-8")

    if "signingConfigs" not in g:
        idx = g.find("android {")
        if idx < 0:
            fail("build.gradle 中找不到 android { 块")
        g = g[: idx + len("android {")] + SIGNING + g[idx + len("android {"):]
        print("[patch] 已写入 signingConfigs.release")

    if "signingConfig signingConfigs.release" not in g:
        g2 = re.sub(
            r"(buildTypes\s*\{\s*release\s*\{)",
            r"\1\n            signingConfig signingConfigs.release",
            g,
            count=1,
        )
        if g2 == g:
            fail("buildTypes.release 结构异常，无法注入签名配置")
        g = g2
        print("[patch] release 构建已绑定签名配置")

    version = os.environ.get("APP_VERSION", "1.0.0").strip()
    g, n = re.subn(r'versionName\s+"[^"]*"', f'versionName "{version}"', g, count=1)
    if n == 0:
        print("[patch] 警告：未找到 versionName，跳过版本号写入")
    else:
        print(f"[patch] versionName -> {version}")

    # versionCode = major*10000 + minor*100 + patch，保证逐版递增可覆盖安装
    try:
        parts = [int(x) for x in re.split(r"[.\-+]", version)[:3]]
        while len(parts) < 3:
            parts.append(0)
        code = parts[0] * 10000 + parts[1] * 100 + parts[2]
    except Exception:
        code = 1
    g, c = re.subn(r"versionCode\s+\d+", f"versionCode {code}", g, count=1)
    if c:
        print(f"[patch] versionCode -> {code}")
    else:
        print("[patch] 警告：未找到 versionCode")

    GRADLE.write_text(g, encoding="utf-8")


def patch_strings():
    if not STRINGS.exists():
        print("[patch] 警告：未找到 strings.xml，跳过应用名写入")
        return
    s = STRINGS.read_text(encoding="utf-8")
    s = re.sub(r'<string name="app_name">[^<]*</string>',
               '<string name="app_name">硒康</string>', s, count=1)
    s = re.sub(r'<string name="title_activity_main">[^<]*</string>',
               '<string name="title_activity_main">硒康</string>', s, count=1)
    STRINGS.write_text(s, encoding="utf-8")
    print("[patch] 应用名 -> 硒康")


if __name__ == "__main__":
    patch_manifest()
    patch_gradle()
    patch_strings()
    print("[patch] 完成")
