#!/usr/bin/env node
// 中国联赛统一快照生成器（V2.7-0/1/2 中国部分）
// 用法: node build/data/build_snapshot.mjs [--apply]
// 默认只预览报告；--apply 才写 build/data/snapshot_cn.json
// 数据源: build/cfl_league_{CSL,CL1,CL2}.json（原始响应，gitignored）
// 产物: 稳定 ID 主键、确定性排序、剥离 PII、连跑两次 sha256 相同
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = join(HERE, '..', '..');
const APPLY = process.argv.includes('--apply');
const OUT = join(HERE, 'snapshot_cn.json');
const HTML = join(ROOT, 'football-career-simulator.html');
const RAW = ['cfl_league_CSL.json', 'cfl_league_CL1.json', 'cfl_league_CL2.json']
  .map(f => join(ROOT, 'build', f));

// 游戏队名 → CFL 官方队名（人工核对；其余同名直接命中）
const CLUB_ALIAS = {
  '浙江队': '浙江俱乐部绿城',
  '河南队': '河南俱乐部彩陶坊',
  '大连英博': '大连英博海发',
  '辽宁铁人': '辽宁铁人楠波湾',
  '梅州客家': '梅州客家犀旺',
  '延边龙鼎': '延边龙鼎可喜安',
  '宁波队': '宁波俱乐部',
};
// 游戏联赛键 → CFL 赛事代码（中乙在游戏里叫 ETH）
const LEAGUE_CODE = { CSL: 'CSL', CL1: 'CL1', ETH: 'CL2' };
// CFL 只有四档粗位置，游戏要十个细分位置 —— 细分位置只能从现有 TM_DB 继承
const POS_GROUP = { GK: 'GK', DF: 'DF', MF: 'MF', FW: 'FW' };
const POS_TO_GROUP = {
  GK: 'GK', CB: 'DF', LB: 'DF', RB: 'DF',
  CDM: 'MF', CM: 'MF', CAM: 'MF', LW: 'FW', RW: 'FW', ST: 'FW',
};

function extractObject(src, name) {
  const decl = src.indexOf(`const ${name}=`);
  if (decl < 0) return null;
  const start = src.indexOf('{', decl);
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const c = src[i];
    if (inStr) {
      if (esc) esc = false;
      else if (c === '\\') esc = true;
      else if (c === '"') inStr = false;
    } else if (c === '"') inStr = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) {
      try { return JSON.parse(src.slice(start, i + 1)); } catch { return null; }
    }
  }
  return null;
}

// ---------- 1. 读现有 TM_DB（唯一带身价与细分位置的真相） ----------
const html = readFileSync(HTML, 'utf8');
const tmDb = extractObject(html, 'TM_DB');
if (!tmDb) { console.error('主 HTML 里找不到可解析的 TM_DB'); process.exit(2); }

const gameClubs = {};
for (const [name, v] of Object.entries(tmDb)) {
  if (!LEAGUE_CODE[v.lg]) continue;
  gameClubs[name] = { league: v.lg, cflName: CLUB_ALIAS[name] || name, roster: v.pl || [] };
}
const wantCfl = new Set(Object.values(gameClubs).map(c => c.cflName));

// ---------- 2. 读 CFL 原始响应 ----------
const raw = [];
for (const f of RAW) {
  if (!existsSync(f)) { console.error('缺原始数据: ' + f); process.exit(2); }
  for (const o of JSON.parse(readFileSync(f, 'utf8'))) {
    if (o.player_type !== 'player') continue;
    // 原始响应里部分姓名带首尾空格，先归一，否则按名去重会漏
    for (const k of ['player_name', 'player_name_en', 'playerNameEn', 'contestant_club_name',
      'contestant_club_name_en', 'contestant_short_name', 'nationality', 'nationality_en']) {
      if (typeof o[k] === 'string') o[k] = o[k].trim();
    }
    raw.push(o);
  }
}

// ---------- 3. 按 player_id 解析跨俱乐部重复归属 ----------
// 规则：只在 player_active==='yes' 里选；取 start_date 最新；并列取 createTime 最新。
// 不用年龄差判重 —— 年龄差只是启发式，同名不同人会被误删。
const byPid = new Map();
for (const o of raw) {
  if (!byPid.has(o.player_id)) byPid.set(o.player_id, []);
  byPid.get(o.player_id).push(o);
}

const pick = recs => {
  const act = recs.filter(o => o.player_active === 'yes');
  if (!act.length) return null;
  return act.slice().sort((a, b) =>
    String(b.start_date || '').localeCompare(String(a.start_date || '')) ||
    String(b.createTime || '').localeCompare(String(a.createTime || '')))[0];
};

const resolved = [];
const manual = [];
let droppedNoActive = 0;
for (const [pid, recs] of byPid) {
  const win = pick(recs);
  if (!win) { droppedNoActive++; continue; }
  resolved.push(win);
  const clubs = [...new Set(recs.map(o => o.contestant_club_name))];
  if (clubs.length > 1 && recs.filter(o => o.player_active === 'yes').length > 1) {
    manual.push({ pid, name: win.player_name, chosen: win.contestant_club_name,
      start: win.start_date,
      others: recs.filter(o => o !== win && o.player_active === 'yes')
        .map(o => `${o.contestant_club_name}(start=${o.start_date})`) });
  }
}

// ---------- 4. 只保留游戏用到的俱乐部 ----------
const snapshotDate = resolved.map(o => String(o.createTime || '').slice(0, 10)).sort().pop();
const ageAt = dob => {
  if (!dob) return null;
  const ms = Date.parse(snapshotDate) - Date.parse(dob);
  return Number.isFinite(ms) ? Math.floor(ms / 31557600000) : null;
};

const clubs = {};
const players = [];
for (const o of resolved) {
  const cname = o.contestant_club_name;
  if (!wantCfl.has(cname)) continue;
  const game = Object.entries(gameClubs).find(([, c]) => c.cflName === cname);
  if (!game) continue;
  const [gameName, gc] = game;
  const clubId = 'cfl:' + o.contestant_id;
  if (!clubs[clubId]) {
    clubs[clubId] = {
      id: clubId, name: gameName, nameOfficial: cname,
      nameEn: o.contestant_club_name_en || null,
      short: o.contestant_short_name || null,
      league: gc.league, leagueCode: o.competition_code,
    };
  }
  const num = o.player_shirt_number;
  players.push({
    id: 'cfl:' + o.player_id,
    club: clubId,
    name: String(o.player_name || '').trim(),
    nameEn: String(o.player_name_en || o.playerNameEn || '').trim() || null,
    dob: o.date_of_birth || null,
    age: ageAt(o.date_of_birth),
    posGroup: POS_GROUP[o.position_code] || null,
    height: o.height ? Number(o.height) : null,
    weight: o.weight ? Number(o.weight) : null,
    nat: o.nationality || null,
    natEn: o.nationality_en || null,
    shirt: Number.isFinite(num) ? num : null,
    registeredAt: o.start_date || null,
    src: 'cfl',
  });
}

// ---------- 5. 与现有 TM_DB 关联，继承细分位置与身价 ----------
// 第一轮：俱乐部 + 中文名精确命中。
// 第二轮：译名/全名差异（游戏「奥斯卡·梅伦多」vs CFL「奥斯卡·梅伦多·希门尼斯」），
//         要求同队、位置大类一致、年龄差 ≤2、且候选唯一 —— 唯一性不成立就不认。
const byClubName = new Map();
for (const p of players) {
  const clubName = clubs[p.club].name;
  if (!byClubName.has(clubName)) byClubName.set(clubName, new Map());
  byClubName.get(clubName).set(p.name, p);
}
const matched = [];
const fuzzy = [];
const gameOnly = [];
const usedIds = new Set();
for (const [clubName, gc] of Object.entries(gameClubs)) {
  const idx = byClubName.get(clubName) || new Map();
  const pool = [...idx.values()];
  for (const row of gc.roster) {
    const [nm, pos, age, value, nat] = row;
    let p = idx.get(nm);
    let how = 'exact';
    if (!p) {
      const grp = POS_TO_GROUP[pos];
      const cands = pool.filter(q => !usedIds.has(q.id) && q.posGroup === grp
        && (q.name.includes(nm) || nm.includes(q.name))
        && Math.abs((q.age ?? -99) - age) <= 2);
      if (cands.length === 1) { p = cands[0]; how = 'fuzzy'; }
    }
    if (p && !usedIds.has(p.id)) {
      usedIds.add(p.id);
      p.pos = pos; p.value = value; p.legacyNat = nat; p.match = how;
      matched.push(p);
      if (how === 'fuzzy') fuzzy.push({ club: clubName, game: nm, cfl: p.name, pos, age });
    } else {
      gameOnly.push({ club: clubName, name: nm, pos, age });
    }
  }
}
const cflOnly = players.filter(p => !usedIds.has(p.id));

// ---------- 6. 确定性输出 ----------
const ordered = {};
for (const id of Object.keys(clubs).sort()) ordered[id] = clubs[id];
const sortedPlayers = players.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
const snapshot = {
  meta: {
    dataVersion: '2.7.0-cn',
    scope: '中国联赛（CSL/CL1/ETH）',
    snapshotDate,
    generator: 'build/data/build_snapshot.mjs',
    sources: RAW.map(f => f.replace(ROOT, '.').replace(/\\/g, '/')),
    note: 'CFL 原始响应只提供四档粗位置与注册信息；细分位置与身价继承自现有 TM_DB。',
  },
  clubs: ordered,
  players: sortedPlayers,
};
const text = JSON.stringify(snapshot, null, 1) + '\n';
const sha = createHash('sha256').update(text).digest('hex');

// ---------- 7. PII 门禁 ----------
const pii = [];
for (const m of text.matchAll(/\b1[3-9]\d{9}\b/g)) pii.push(m[0]);
if (pii.length) { console.error('!! 产物含手机号样式内容，中止：' + [...new Set(pii)].join(',')); process.exit(1); }

// ---------- 8. 报告 ----------
const sizes = {};
for (const p of players) sizes[p.club] = (sizes[p.club] || 0) + 1;
const arr = Object.values(sizes).sort((a, b) => a - b);
const thin = Object.entries(sizes).filter(([, n]) => n < 14)
  .map(([id, n]) => `${clubs[id].name}:${n}`);

console.log('# 中国联赛统一快照');
console.log(`- 原始记录 ${raw.length} 条 / 唯一 player_id ${byPid.size} 个`);
console.log(`- 保留 ${resolved.length} 人，丢弃 ${droppedNoActive} 人（无 player_active=yes 记录）`);
console.log(`- 快照日期 ${snapshotDate}`);
console.log(`- 俱乐部 ${Object.keys(clubs).length} / ${Object.keys(gameClubs).length}（游戏中国球队）`);
console.log(`- 球员 ${players.length} 人，每队 ${arr[0]}/${arr[arr.length >> 1]}/${arr[arr.length - 1]}（最少/中位/最多）`);
console.log(`- 人数不足 14 的队：${thin.length ? thin.join('、') : '无'}`);
console.log(`- 与现有 TM_DB 关联 ${matched.length} 人（精确 ${matched.length - fuzzy.length} / 模糊 ${fuzzy.length}）；游戏有而快照无 ${gameOnly.length} 人；快照有而游戏无 ${cflOnly.length} 人`);
console.log(`- 跨俱乐部重复需人工确认 ${manual.length} 条（规则已按 start_date 选出一队）`);
manual.slice(0, 10).forEach(m =>
  console.log(`    ${m.name} → ${m.chosen}(start=${m.start}) 备选 ${m.others.join(' / ')}`));
console.log(`- PII 门禁：${pii.length ? '失败' : '通过（无手机号样式内容）'}`);
console.log(`- 产物 sha256 ${sha}`);

if (fuzzy.length) {
  console.log('\n## 模糊关联（需人工确认，全部列出）');
  fuzzy.forEach(f => console.log(`- ${f.club} 游戏「${f.game}」→ CFL「${f.cfl}」 ${f.pos} ${f.age}岁`));
}
if (gameOnly.length) {
  console.log('\n## 游戏有、快照无（前 20）');
  gameOnly.slice(0, 20).forEach(g => console.log(`- ${g.club} ${g.name} ${g.pos} ${g.age}岁`));
}
if (cflOnly.length) {
  console.log('\n## 快照有、游戏无（前 20）');
  cflOnly.slice(0, 20).forEach(p => console.log(`- ${clubs[p.club].name} ${p.name} ${p.posGroup} ${p.age}岁`));
}

if (!APPLY) { console.log('\n[预览模式] 未写入。加 --apply 生效。'); process.exit(0); }

writeFileSync(OUT, text);
const again = createHash('sha256').update(readFileSync(OUT, 'utf8')).digest('hex');
console.log(`\n已写入 ${OUT}`);
console.log(`幂等校验：${again === sha ? '通过（重读 sha256 一致）' : '失败 ' + again}`);
process.exit(again === sha ? 0 : 1);
