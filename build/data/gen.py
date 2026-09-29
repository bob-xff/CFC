# -*- coding: utf-8 -*-
import json
from data import RAW
from names import NAME

POS = {
 "Goalkeeper":"GK","Centre-Back":"CB","Left-Back":"LB","Right-Back":"RB",
 "Defensive Midfield":"CDM","Central Midfield":"CM","Attacking Midfield":"CAM",
 "Left Winger":"LW","Right Winger":"RW","Centre-Forward":"ST",
 "Second Striker":"ST","Striker":"ST","Right Midfield":"RW","Left Midfield":"LW",
 "Midfielder":"CM","Defender":"CB",
}

def val_parse(s):
    if s=="-": return None
    s=s.replace("€","").strip()
    if s.endswith("m"): return int(round(float(s[:-1])*1000000))
    if s.endswith("k"): return int(round(float(s[:-1])*1000))
    return int(s)

def nat_parse(nat):
    if "Japan" in nat: return "JP"
    if "Korea, South" in nat: return "KR"
    return "FOR"

def cn(name, age):
    if name in NAME: return NAME[name]
    return name  # fallback (romaji)

REQS = [("GK",2),("CB",3),("LB",1),("RB",1),("CDM",2),("CM",2),("CAM",1),("LW",1),("RW",1),("ST",2)]

def select(players):
    bypos={}
    for i,p in enumerate(players):
        bypos.setdefault(p["pos"],[]).append(i)
    used=set(); sel=[]
    for pos,mn in REQS:
        cand=sorted(bypos.get(pos,[]), key=lambda i:-players[i]["value"])
        for i in cand[:mn]:
            if i not in used:
                sel.append(i); used.add(i)
    rest=sorted([i for i in range(len(players)) if i not in used], key=lambda i:-players[i]["value"])
    for i in rest:
        if len(sel)>=23: break
        sel.append(i)
    sel.sort(key=lambda i:-players[i]["value"])
    return sel

def build(league, teams):
    out={}
    for t in teams:
        pls=[]
        for (name,pos,age,nat,valstr) in RAW[t]:
            v=val_parse(valstr)
            if v is None:
                v = 50000 if age<=20 else (100000 if age<=23 else 75000)
            pls.append({"name":cn(name,age),"pos":POS.get(pos,pos),"age":age,"value":v,"nat":nat_parse(nat)})
        idx=select(pls)
        out[t]={"lg":league,"pl":[[pls[i]["name"],pls[i]["pos"],pls[i]["age"],pls[i]["value"],pls[i]["nat"]] for i in idx]}
    return out

J1=["横滨水手","川崎前锋","浦和红钻","鹿岛鹿角","神户胜利船","广岛三箭","名古屋鲸八","大阪樱花"]
J2=["清水心跳","磐田喜悦","横滨FC","长崎成功丸","冈山绿雉","千叶市原","山形山神","德岛漩涡"]
K1=["蔚山HD","全北现代","浦项制铁","首尔FC","光州FC","仁川联","金泉尚武","大田韩亚市民"]

j1=build("J1",J1)
j2=build("J2",J2)
k1=build("K1",K1)

compact=lambda d: json.dumps(d,ensure_ascii=False,separators=(',',':'))

with open("new_J1.json","w",encoding="utf-8") as f: f.write(compact(j1))
with open("new_J2.json","w",encoding="utf-8") as f: f.write(compact(j2))
with open("new_K1.json","w",encoding="utf-8") as f: f.write(compact(k1))

# stars: top3 by value per team across all 24
stars={}
for league,teams in (("J1",J1),("J2",J2),("K1",K1)):
    for t in teams:
        pls=[]
        for (name,pos,age,nat,valstr) in RAW[t]:
            v=val_parse(valstr)
            if v is None:
                v = 50000 if age<=20 else (100000 if age<=23 else 75000)
            pls.append((cn(name,age),POS.get(pos,pos),age,v))
        pls.sort(key=lambda x:-x[3])
        stars[t]=[[p[0],p[1],p[2]] for p in pls[:3]]
with open("new_JPKR_stars.json","w",encoding="utf-8") as f: f.write(compact(stars))

# report
total=0
for d in (j1,j2,k1):
    for t,info in d.items():
        n=len(info["pl"])
        total+=n
        # check coverage
        cov={}
        for row in info["pl"]:
            cov[row[1]]=cov.get(row[1],0)+1
        missing=[f"{p}>={m}" for p,m in REQS if cov.get(p,0)<m]
        flag="" if not missing else "  COVERAGE_SHORT:"+",".join(missing)
        print(f"{t}: {n}人{flag}")
print("TOTAL_PLAYERS",total)
print("TEAMS",len(j1)+len(j2)+len(k1))
