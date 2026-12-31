#!/usr/bin/env python3
"""给 cap add ios 生成的工程打补丁：权限文案、文件共享、版本号、加密声明。

用 plistlib 读写，不依赖 PlistBuddy，可重复执行。
"""
import os
import plistlib
import sys
from pathlib import Path

PLIST = Path("ios/App/App/Info.plist")

NS_MIC = "用于语音提问：把你的话转成文字，音频只在本机识别，不上传服务器。"
NS_SPEECH = "用于把你的语音转成文字，以便直接提问。"


def fail(msg):
    print(f"[ios-patch] 失败: {msg}")
    sys.exit(1)


def version_code(version):
    try:
        parts = [int(x) for x in version.replace("-", ".").split(".")[:3]]
        while len(parts) < 3:
            parts.append(0)
        return parts[0] * 10000 + parts[1] * 100 + parts[2]
    except Exception:
        return 1


def main():
    if not PLIST.exists():
        fail(f"未找到 {PLIST}")
    data = plistlib.loads(PLIST.read_bytes())

    before = set(data.keys())

    data["NSMicrophoneUsageDescription"] = NS_MIC
    data["NSSpeechRecognitionUsageDescription"] = NS_SPEECH
    # 允许用户通过「文件」App 看到 App 内导出的报告
    data["UIFileSharingEnabled"] = True
    data["LSSupportsOpeningDocumentsInPlace"] = True
    # 只用 HTTPS，不需要出口合规声明
    data["ITSAppUsesNonExemptEncryption"] = False
    data["CFBundleDisplayName"] = "硒康"

    version = os.environ.get("APP_VERSION", "1.0.0").strip()
    data["CFBundleShortVersionString"] = version
    data["CFBundleVersion"] = str(version_code(version))

    PLIST.write_bytes(plistlib.dumps(data, sort_keys=True))
    added = sorted(set(data.keys()) - before)
    print(f"[ios-patch] Info.plist 已更新，新增键: {', '.join(added) if added else '（无）'}")
    print(f"[ios-patch] 版本 {version} / build {data['CFBundleVersion']}")


if __name__ == "__main__":
    main()
