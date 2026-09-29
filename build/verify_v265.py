#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V2.6.5 三件套校验脚本：
- 主 HTML vs APK 内嵌 assets/public/index.html sha256
- 主 HTML vs AAB 内嵌 base/assets/public/index.html sha256
- 主 HTML vs exe (PyInstaller CArchiveReader 提取) sha256
- 任一不一致立即退出 1
三件套缺一即视为交付失败（2026-09-21 立规）。
"""
import sys, zipfile, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAIN = ROOT / 'football-career-simulator.html'
APK = ROOT / 'mobile/android/app/build/outputs/apk/release/app-release.apk'
AAB = ROOT / 'mobile/android/app/build/outputs/bundle/release/app-release.aab'
EXES = [
    ROOT / 'CFC足球职业生涯模拟器.exe',
    ROOT / 'build/dist_v265/CFC足球职业生涯模拟器.exe',
    ROOT / 'build/dist_new/CFC足球职业生涯模拟器.exe',
]


def sha256(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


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


def exe_html(exe: Path) -> bytes:
    from PyInstaller.archive.readers import CArchiveReader
    arch = CArchiveReader(str(exe))
    for name in arch.toc:
        if name.endswith('football-career-simulator.html'):
            data = arch.extract(name)
            return data if isinstance(data, (bytes, bytearray)) else data[0]
    raise RuntimeError(f'exe 内未找到 football-career-simulator.html: {exe}')


def main():
    main_sha = sha256(MAIN.read_bytes())
    print(f'[main] {MAIN.name}  sha256 = {main_sha}')
    print(f'[main] size = {MAIN.stat().st_size} bytes')

    results = []

    for label, path, extract in [('APK', APK, apk_html), ('AAB', AAB, aab_html)]:
        if not path.exists():
            print(f'[MISS] {label}: {path} 不存在')
            results.append((label, False, '-', 0, path))
            continue
        try:
            b = extract(path)
        except Exception as e:
            print(f'[ERR ] {label}: {e}')
            results.append((label, False, '-', 0, path))
            continue
        s = sha256(b)
        ok = s == main_sha
        results.append((label, ok, s, len(b), path))
        print(f'[{"✓" if ok else "✗"}   ] {label}: {path.name} 内嵌 sha256 = {s} ({len(b)} bytes)')

    exe_used = None
    for cand in EXES:
        if cand.exists():
            exe_used = cand
            break
    if exe_used is None:
        print('[MISS] EXE: 未找到任何 exe 产物')
        results.append(('EXE', False, '-', 0, EXES[0]))
    else:
        try:
            b = exe_html(exe_used)
            s = sha256(b)
            ok = s == main_sha
            results.append(('EXE', ok, s, len(b), exe_used))
            print(f'[{"✓" if ok else "✗"}   ] EXE: {exe_used.name} 内嵌 sha256 = {s} ({len(b)} bytes)')
        except Exception as e:
            print(f'[ERR ] EXE: {e}')
            results.append(('EXE', False, '-', 0, exe_used))

    print('-' * 72)
    if not all(r[1] for r in results):
        bad = ', '.join(r[0] for r in results if not r[1])
        print(f'FAIL: 以下产物内嵌 HTML 与主文件不一致或缺失 → {bad}', file=sys.stderr)
        sys.exit(1)
    print('OK: 三件套内嵌 HTML 与主文件 sha256 完全一致')


if __name__ == '__main__':
    main()
