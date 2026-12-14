// 静态门禁：语法 / 工作区污染 / 版本号一致 / 禁用脚本黑名单
// 用法：node build/check.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const HTML = path.join(ROOT, 'football-career-simulator.html');

let passed = 0, failed = 0;
function ok(cond, msg) { if (cond) passed++; else { failed++; console.log('  [FAIL] ' + msg); } }
function section(t) { console.log('== ' + t); }

const raw = fs.readFileSync(HTML, 'utf-8').replace(/\r\n/g, '\n');

// ============ 1. 语法 ============
section('脚本语法');
{
  const blocks = [...raw.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)];
  ok(blocks.length > 0, '应至少有一个 <script> 块');
  let parseErr = null;
  blocks.forEach(b => { try { new vm.Script(b[1]); } catch (e) { parseErr = e; } });
  ok(!parseErr, '脚本块应可解析' + (parseErr ? '：' + parseErr.message : ''));
}

// ============ 2. 工作区污染 ============
section('工作区污染');
ok(!/data-page-node-id/.test(raw), '主 HTML 不应含编辑器注入的 data-page-node-id');

// ============ 3. 版本号一致 ============
section('版本号一致');
{
  const m = raw.match(/const GAME_VERSION='([^']+)'/);
  ok(!!m, '应能读到 GAME_VERSION');
  const ver = m && m[1];
  if (ver) {
    ok(raw.includes('CFC ' + ver), '菜单静态兜底文案应与 GAME_VERSION 一致（当前 ' + ver + '）');
    ok(raw.includes(ver + ' · 2026赛季版') || raw.includes("GAME_VERSION+' · 2026赛季版'"), '加载页版本号应引用 GAME_VERSION');
  }
}

// ============ 4. 禁用脚本黑名单 ============
section('禁用脚本黑名单');
{
  const FORBIDDEN = ['revamp/assemble', 'inject_real_data', 'apply_tm_data', 'update_logos_manifest'];
  const SELF = ['build/inject_real_data.py', 'build/update_logos_manifest.py', 'build/apply_tm_data.py', 'build/revamp/assemble.py', 'build/check.js'];

  const entryFiles = [];
  const add = (rel) => { const p = path.join(ROOT, rel); if (fs.existsSync(p)) entryFiles.push(rel); };
  add('package.json');
  add('mobile/sync.py');
  const walk = (dir, exts) => {
    const abs = path.join(ROOT, dir);
    if (!fs.existsSync(abs)) return;
    for (const f of fs.readdirSync(abs)) {
      const rel = dir + '/' + f;
      const st = fs.statSync(path.join(abs, f));
      if (st.isDirectory()) { if (f !== 'node_modules' && f !== 'venv' && f !== 'venv2' && f !== 'revamp' && f !== 'dist' && f !== 'dist_new' && f !== 'dist_v265') walk(rel, exts); }
      else if (exts.some(e => f.endsWith(e))) entryFiles.push(rel);
    }
  };
  walk('.github', ['.yml', '.yaml']);
  walk('build', ['.js', '.mjs', '.bat', '.cmd']);
  walk('mobile', ['.py', '.bat', '.cmd']);

  const offenders = [];
  for (const rel of entryFiles) {
    if (SELF.some(s => rel.replace(/\\/g, '/').endsWith(s))) continue;
    let txt = '';
    try { txt = fs.readFileSync(path.join(ROOT, rel), 'utf-8'); } catch (e) { continue; }
    for (const bad of FORBIDDEN) if (txt.includes(bad)) offenders.push(rel + ' → ' + bad);
  }
  ok(offenders.length === 0, '可执行入口不应引用禁用脚本：' + offenders.join('；'));

  // 废弃守卫必须还在，否则一次误执行就会把主 HTML 回退到旧数据或 V2.1
  const guardOf = (rel) => {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, 'utf-8');
  };
  const asm = guardOf('build/revamp/assemble.py');
  if (asm !== null) ok(/sys\.exit\(/.test(asm) && /废弃/.test(asm), 'build/revamp/assemble.py 应保留废弃守卫');

  const inj = guardOf('build/inject_real_data.py');
  if (inj !== null) ok(/sys\.exit\(/.test(inj) && /废弃/.test(inj), 'build/inject_real_data.py 应保留废弃守卫（旧快照会撤销 V2.6.3 队名修正）');

  const atm = guardOf('build/apply_tm_data.py');
  if (atm !== null) ok(/sys\.exit\(/.test(atm) && /废弃/.test(atm), 'build/apply_tm_data.py 应保留废弃守卫（无预览无备份就地改写）');

  // 队徽脚本必须默认 dry-run，否则会静默抹掉 4 队队徽
  const ulm = guardOf('build/update_logos_manifest.py');
  if (ulm !== null) {
    ok(/--apply/.test(ulm) && /预览模式/.test(ulm), 'build/update_logos_manifest.py 应默认 dry-run，需 --apply 才写盘');
    ok(/将被移除的队徽/.test(ulm), 'build/update_logos_manifest.py 预览应列出将被移除的队徽');
  }
}

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
