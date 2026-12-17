"""校验三端打包产物中的游戏脚本与首页插画，检查版本号同步。"""
from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile
import json
import re
from PyInstaller.archive.readers import CArchiveReader

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / 'mobile/android/app/build/outputs'
GAME = 'football-career-simulator.html'
ART = 'assets/ui/careers.png'
EXE = 'CFC足球职业生涯模拟器.exe'


def verify(label, name, data):
    expected = (ROOT / name).read_bytes()
    if data != expected:
        raise ValueError(f'{label} 内 {name} 与源码不一致')
    print(label, name, sha256(data).hexdigest())


def main():
    version = re.search(r"const GAME_VERSION='V([^']+)'", (ROOT / GAME).read_text('utf-8'))[1]
    apk = BUILD / 'apk/release'
    meta = json.loads((apk / 'output-metadata.json').read_text('utf-8'))['elements'][0]
    if meta['versionName'] != version:
        raise ValueError('APK 版本与游戏版本不一致')
    for folder in (ROOT, ROOT / 'build/dist'):
        archive = CArchiveReader(str(folder / EXE))
        names = {n.replace(chr(92), '/'): n for n in archive.toc}
        for file in (GAME, ART):
            verify('EXE', file, archive.extract(names[file]))
    for file, prefix in [(apk / 'app-release.apk', ''), (BUILD / 'bundle/release/app-release.aab', 'base/')]:
        with ZipFile(file) as z:
            base = prefix + 'assets/public/'
            verify(file.suffix, GAME, z.read(base + 'index.html'))
            verify(file.suffix, ART, z.read(base + ART))
    print(f'V{version} / Android {meta["versionCode"]} 校验通过')


if __name__ == '__main__':
    main()
