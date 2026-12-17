// 统一门禁：静态检查 + 数据校验 + 全部回归测试
// 用法：node build/tests/run_all.js [--no-data]
//   --no-data  仅供本地快速迭代，发布前应执行完整检查
const { spawnSync } = require('child_process');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const skipData = process.argv.includes('--no-data');

const DATA_GATE = { name: '数据校验', cmd: process.execPath, args: ['build/validate_data.mjs', 'football-career-simulator.html'] };
const JOBS = [
  { name: '设计变量', cmd: process.execPath, args: ['build/check_tokens.js'] },
  { name: '双模式存档状态', cmd: process.execPath, args: ['build/tests/v3_save_test.js'] },
  { name: '球员专训', cmd: process.execPath, args: ['build/tests/v3_player_test.js'] },
  { name: '教练承诺与转会', cmd: process.execPath, args: ['build/tests/v3_coach_test.js'] },
  { name: '静态检查', cmd: process.execPath, args: ['build/check.js'] },
  { name: '世界杯主线', cmd: process.execPath, args: ['build/tests/wc_path_test.js'] },
  { name: '存档迁移', cmd: process.execPath, args: ['build/tests/save_migration_test.js'] },
  { name: '真实存档回归', cmd: process.execPath, args: ['build/tests/save_regression_test.js'] },
  { name: '球员池拆分', cmd: process.execPath, args: ['build/tests/pool_split_test.js'] },
  { name: '教练赛季', cmd: process.execPath, args: ['build/tests/coach_season_test.js'] },
  { name: '整季不变量', cmd: process.execPath, args: ['build/tests/season_invariant_test.js'] },
  { name: '教练冒烟', cmd: process.execPath, args: ['build/cm_smoke_test.js'] },
  { name: '基线回归', cmd: process.execPath, args: ['build/_rv3/_baseline_test.js'] },
  { name: '教练世界', cmd: process.execPath, args: ['build/_rv3/cm_world_test.js'] },
  { name: '球员完善', cmd: process.execPath, args: ['build/_rv3/player_polish_test.js'] },
  { name: '竖屏适配', cmd: process.execPath, args: ['build/_rv3/verify_portrait_bugs.js'] }
];

const results = [];
function run(job) {
  const r = spawnSync(job.cmd, job.args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const out = (r.stdout || '') + (r.stderr || '');
  const m = out.match(/(\d+)\s*通过,\s*(\d+)\s*失败/);
  results.push({
    name: job.name,
    code: r.status,
    passed: m ? Number(m[1]) : null,
    failed: m ? Number(m[2]) : null,
    knownFail: job.knownFail || null,
    tail: out.trim().split('\n').slice(-25).join('\n') || String(r.error || r.signal || '')
  });
}

if (!skipData) run(DATA_GATE);
JOBS.forEach(run);

console.log('\n================ 门禁汇总 ================');
let hardFail = 0, knownFailCount = 0;
results.forEach(r => {
  let tag;
  if (r.code === 0) tag = 'PASS';
  else if (r.knownFail) { tag = 'KNOWN-FAIL'; knownFailCount++; }
  else { tag = 'FAIL'; hardFail++; }
  const stat = r.passed === null ? '' : ` (${r.passed} 通过 / ${r.failed} 失败)`;
  console.log(`[${tag}] ${r.name}${stat}`);
  if (r.code !== 0) console.error(r.tail);
  if (r.knownFail && r.code !== 0) console.log(`         └ ${r.knownFail}`);
});
console.log('==========================================');
console.log(`硬失败 ${hardFail} 项，已知遗留 ${knownFailCount} 项${skipData ? '，数据校验已跳过' : ''}`);
process.exit(hardFail ? 1 : 0);
