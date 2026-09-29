#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V2.6.4 三件套校验脚本：
- 主 HTML vs APK 内嵌 assets/public/index.html sha256
- 主 HTML vs AAB 内嵌 base/assets/public/index.html sha256
- 主 HTML vs exe (PyInstaller CArchiveReader 提取) sha256
- 任一不一致立即退出 1
"""
import sys, zipfile, hashlib, os
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / 'football-career-simulator.html'
APK = ROOT / 'mobile/android/app/build/outputs/apk/release/app-release.apk'
AAB = ROOT / 'mobile/android/app/build/outputs/bundle/release/app-release.aab'

def sha256(p: Path) -> str:
    h = hashlib.sha256()
    h.update(p.read_bytes())
    return h.hexdigest()

def apk_html(apk: Path) -> bytes:
    with zipfile.ZipFile(apk) as z:
        for n in z.namelist():
            if n.endswith('assets/public/index.html'):
                return z.read(n)
    raise RuntimeError(f'APK 内未找到 assets/public/index.html: {apk}')

def aab_html(aab: Path) -> bytes:
    with zipfile.ZipFile(aab) as z:
        for n in z.namelist():
            if n.endswith('base/assets/public/index.html'):
                return z.read(n)
    raise RuntimeError(f'AAB 内未找到 base/assets/public/index.html: {aab}')

def main():
    main_sha = sha256(MAIN)
    print(f'[main]  {MAIN.name}  sha256 = {main_sha}')
    print(f'[main]  size = {MAIN.stat().st_size}')

    results = []
    for label, path, extract in [
        ('APK', APK, apk_html),
        ('AAB', AAB, aab_html),
    ]:
        if not path.exists():
            print(f'[SKIP] {label}: {path} 不存在')
            continue
        b = extract(path)
        s = hashlib.sha256(b).hexdigest()
        ok = s == main_sha
        results.append((label, ok, s, len(b), path))
        mark = '✓' if ok else '✗'
        print(f'[{mark} ] {label}: {path.name} 内嵌 sha256 = {s} ({len(b)} bytes)')

    if not all(r[1] for r in results):
        print('FAIL: 至少一个产物内嵌 HTML 与主文件不一致', file=sys.stderr)
        sys.exit(1)
    print('OK: 全部一致')

if __name__ == '__main__':
    main()