#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
把 assets/logos/manifest.json 内联进主 HTML 的 const LOGOS={...}; 单行常量。
用法：python build/update_logos_manifest.py [--apply]
默认只预览（列出将被移除/新增的队徽），加 --apply 才写盘。
曾因直接写盘抹掉大连鲲城/南通支云/广西恒宸/广东广州豹 4 队队徽，故改为默认 dry-run。
"""
import io
import json
import os
import re
import sys

APPLY = "--apply" in sys.argv
BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HTML = os.path.join(BASE, "football-career-simulator.html")
MANIFEST = os.path.join(BASE, "assets", "logos", "manifest.json")

with io.open(MANIFEST, encoding="utf-8") as fh:
    man = json.load(fh)

# 紧凑单行 JSON（键不引号不符合 JS 安全性——统一带引号，JSON 即合法 JS 字面量）
inline = json.dumps({"teams": man.get("teams", {}), "leagues": man.get("leagues", {})},
                    ensure_ascii=False, separators=(",", ": "))

with io.open(HTML, encoding="utf-8") as fh:
    html = fh.read()

new_const = "const LOGOS=" + inline + ";"
pat = re.compile(r"const LOGOS=\{.*?\};", re.S)
old = pat.search(html)
if not old:
    raise SystemExit("未找到 const LOGOS={...}; 常量")
html2, n = pat.subn(lambda m: new_const, html, count=1)
if n != 1:
    raise SystemExit("替换异常：%d 处" % n)

new_keys = set(man.get("teams", {}))
try:
    old_keys = set(json.loads(old.group(0)[len("const LOGOS="):-1]).get("teams", {}))
except Exception as e:
    print("警告：无法解析现有 LOGOS 常量（%s），跳过增删对比" % e)
    old_keys = None

if not APPLY:
    print("[预览模式] 未写入。加 --apply 生效。")
    print("  manifest teams=%d leagues=%d" % (len(new_keys), len(man.get("leagues", {}))))
    if old_keys is not None:
        removed = sorted(old_keys - new_keys)
        added = sorted(new_keys - old_keys)
        print("  将被移除的队徽(%d)：%s" % (len(removed), "、".join(removed) or "无"))
        print("  将新增的队徽(%d)：%s" % (len(added), "、".join(added) or "无"))
    sys.exit(0)

with io.open(HTML, "w", encoding="utf-8", newline="") as fh:
    fh.write(html2)

print("LOGOS 内联完成：teams=%d leagues=%d" % (len(man.get("teams", {})), len(man.get("leagues", {}))))
