# -*- coding: utf-8 -*-
"""
V2.6.3 数据装配脚本：把德转最新采集数据（build/data/new_*.json）写入主 HTML。
- 替换 TM_DB（75 队全新真实名单+最新身价）
- 重建 TM_POOL 的 8 个联赛段（CSL/CL1 各100人、其余各60人）
- 替换 TEAM_STARS（每队身价 top3）并同步 CM_STAR_POS / CM_STAR_AGE
- 队名变更：水原三星/大邱FC→金泉尚武/大田韩亚市民（K1），乌姆沙拉尔→阿拉比（QAT）
"""
import re, json, sys, io

# ⚠️ 废弃警告：本脚本无预览、无备份，直接就地改写主 HTML，且数据源是 V2.6.3 之前的旧快照。
# V2.7 数据管线重建后由 build/data/ 下的统一入口取代，已阻止执行。
sys.exit(" apply_tm_data.py 已废弃：无预览无备份就地改写主 HTML；数据管线重建后请改用 build/data/ 统一入口。")

HTML = 'football-career-simulator.html'
DATA = 'build/data/'

src = io.open(HTML, encoding='utf-8').read()
orig_len = len(src)

def load(name):
    return json.load(io.open(DATA + name, encoding='utf-8'))

# ---------- 1. 收集新数据 ----------
new_db = {}          # TM_DB 新段
new_stars = {}       # TEAM_STARS 新段（队->[[名,位置,年龄],...]）
star_meta = {}       # 名->(位置,年龄)
league_files = [('new_CSL.json','CSL'),('new_CL1.json','CL1'),
                ('new_J1.json','J1'),('new_J2.json','J2'),('new_K1.json','K1'),
                ('new_SAU.json','SAU'),('new_QAT.json','QAT'),('new_UAE.json','UAE')]
for fname, lg in league_files:
    d = load(fname)
    for team, v in d.items():
        assert v['lg'] == lg, (team, v['lg'], lg)
        new_db[team] = v
for fname in ['new_CSL_stars.json','new_CL1_stars.json','new_JPKR_stars.json','new_MIDEAST_stars.json']:
    d = load(fname)
    for team, stars in d.items():
        assert team in new_db, ('stars 队不在 TM_DB:', team)
        new_stars[team] = stars
        for nm, pos, age in stars:
            star_meta[nm] = (pos, age)

# 修正采集存疑项：Alex Yang 译名
def fix_names(pl):
    for p in pl:
        if p[0] == '杨':
            p[0] = '亚历克斯·杨'
for v in new_db.values():
    fix_names(v['pl'])
for stars in new_stars.values():
    for s in stars:
        if s[0] == '杨':
            s[0] = '亚历克斯·杨'
star_meta.pop('杨', None)
star_meta['亚历克斯·杨'] = ('RB', 21)

# ---------- 2. 队名变更（K1/QAT 降级队） ----------
RENAME = [('水原三星','金泉尚武'), ('大邱FC','大田韩亚市民'), ('乌姆沙拉尔','阿拉比')]

# ---------- 3. 替换 TM_DB ----------
m = re.search(r'const\s+TM_DB\s*=\s*(\{.*?\});\n', src, re.S)
assert m, 'TM_DB 未找到'
old_db = json.loads(m.group(1))
# 检查新队键与旧库冲突
for old, new in RENAME:
    assert new in new_db and old in old_db, ('队名变更异常', old, new)
    del old_db[old]
    # 旧队的所有数据丢弃（TM_DB/TEAM_STARS/CM_*）
# 新数据覆盖旧库
for team, v in new_db.items():
    old_db[team] = v
new_db_json = json.dumps(old_db, ensure_ascii=False, separators=(',', ':'))
src = src[:m.start()] + 'const TM_DB=' + new_db_json + ';\n' + src[m.end():]

# ---------- 4. 重建 TM_POOL 的 8 个联赛段 ----------
m = re.search(r'const\s+TM_POOL\s*=\s*(\{.*?\});\n', src, re.S)
assert m, 'TM_POOL 未找到'
pool = json.loads(m.group(1))
for fname, lg in league_files:
    d = load(fname)
    # 每队去掉身价 top8 的核心，取剩余（边缘但真实），按身价降序
    cand = []
    for team, v in d.items():
        pl = sorted(v['pl'], key=lambda p: -p[3])
        for p in pl[8:]:
            cand.append(p)
    cand.sort(key=lambda p: -p[3])
    limit = 100 if lg in ('CSL','CL1') else 60
    # 保位置多样性：GK 至少 6 个
    picked, gk = [], 0
    for p in cand:
        if len(picked) >= limit: break
        if p[1] == 'GK':
            if gk >= 8: continue
            gk += 1
        picked.append(p)
    pool[lg] = picked
pool_json = json.dumps(pool, ensure_ascii=False, separators=(',', ':'))
src = src[:m.start()] + 'const TM_POOL=' + pool_json + ';\n' + src[m.end():]

# ---------- 5. 替换 TEAM_STARS ----------
m = re.search(r'const\s+TEAM_STARS\s*=\s*(\{.*?\});\n', src, re.S)
assert m, 'TEAM_STARS 未找到'
ts = json.loads(m.group(1))
for old, new in RENAME:
    ts.pop(old, None)
for team, stars in new_stars.items():
    ts[team] = [[s[0] for s in stars]]
# 重新序列化（保持原格式：值是字符串数组）
ts_json = json.dumps(ts, ensure_ascii=False, separators=(',', ':'))
src = src[:m.start()] + 'const TEAM_STARS=' + ts_json + ';\n' + src[m.end():]

# ---------- 6. 同步 CM_STAR_POS / CM_STAR_AGE ----------
def parse_js_obj(seg):
    # 单引号 JS 对象 → python dict（若已是双引号 JSON 直接解析）
    seg = seg.strip()
    if seg.startswith('{"'):
        return json.loads(seg)
    seg = re.sub(r'(?<![\\])"', '\\"', seg)
    seg = seg.replace("'", '"')
    return json.loads(seg)

def dump_js_obj(d):
    items = ','.join(json.dumps(k, ensure_ascii=False) + ':' + json.dumps(v, ensure_ascii=False)
                     for k, v in d.items())
    return '{' + items + '}'

# 收集被替换队的新球员全集 + 新球星集
new_player_names = set()
for team, v in new_db.items():
    for p in v['pl']:
        new_player_names.add(p[0])
for old, new in RENAME:
    pass  # 旧队球员将被清除（不在 new_player_names 中）

for const_name in ['CM_STAR_POS', 'CM_STAR_AGE']:
    mm = re.search(r'const\s+%s\s*=\s*(\{.*?\});\n' % const_name, src, re.S)
    assert mm, const_name + ' 未找到'
    d = parse_js_obj(mm.group(1))
    # 删除：属于新球星（重赋值）或旧队已不存在 TM_DB 的假名球星
    all_star_names = set()
    for team, arr in ts.items():
        if team in new_stars:
            continue
        for nm in arr:
            all_star_names.add(nm)
    keep = {}
    for nm, val in d.items():
        if nm in new_player_names or nm in all_star_names:
            keep[nm] = val
        # 否则丢弃（被替换队的旧假名球星）
    for nm, (pos, age) in star_meta.items():
        if const_name == 'CM_STAR_POS':
            keep[nm] = pos
        else:
            keep[nm] = age
    src = src[:mm.start()] + 'const %s=' % const_name + dump_js_obj(keep) + ';\n' + src[mm.end():]

# ---------- 7. LEAGUES 队列表 & CITY_MAP & CM_TEAM_BASE & DERBIES ----------
for old, new in RENAME:
    n = src.count("'%s'" % old)
    src = src.replace("'%s'" % old, "'%s'" % new)
    print('队名替换 %s -> %s：命中 %d 处' % (old, new, n))

# CITY_MAP 增量（新队所在城市）——插到 K1 城市条目附近
city_add = "'金泉尚武':'金泉','大田韩亚市民':'大田','阿拉比':'多哈',"
anchor = "'蔚山HD':'蔚山',"
if anchor in src and "'金泉尚武'" not in src:
    src = src.replace(anchor, anchor + city_add, 1)
    print('CITY_MAP 已补充新队城市')

# CM_TEAM_BASE 实力值（新队：金泉尚武 63、大田韩亚市民 62、阿拉比 61 已通过队名替换继承旧值）
# 校验三新队在 CM_TEAM_BASE 中的键存在（字符串级校验，避免解析带尾逗号的多行 JS 对象）
m = re.search(r"const\s+CM_TEAM_BASE\s*=\s*\{.*?\};\n", src, re.S)
assert m
for old, new in RENAME:
    assert ("'%s'" % new) in m.group(0), ('CM_TEAM_BASE 缺新队', new)

# ---------- 8. 写回 ----------
io.open(HTML, 'w', encoding='utf-8', newline='').write(src)
print('完成：HTML %d -> %d 字符（+%.1fKB）' % (orig_len, len(src), (len(src)-orig_len)/1024))
print('TM_DB 队数：%d（新替换 %d 队）' % (len(old_db), len(new_db)))
print('TEAM_STARS 队数：%d；CM_STAR_* 条目数：见上' % len(ts))
