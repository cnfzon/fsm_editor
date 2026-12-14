/* 用 Icarus Verilog 編譯全部範例，並執行 tests/sim 的 testbench。需要 PATH 裡有 iverilog 和 vvp。 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
require('./export-verilog');

const root = path.join(__dirname, '..');
const gen = path.join(root, 'build', 'verilog');
const sim = path.join(root, 'tests', 'sim');
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });

for (const f of fs.readdirSync(gen).filter(f => f.endsWith('.v'))) {
  run('iverilog', ['-g2001', '-Wall', '-Wno-timescale', '-t', 'null', '-s', 'top', path.join(gen, f)]);
}
let failed = 0;
for (const f of fs.readdirSync(sim).filter(f => f.endsWith('.v'))) {
  const out = path.join(root, 'build', f.replace('.v', '.vvp'));
  run('iverilog', ['-g2001', '-I', sim, '-s', 'tb', '-o', out, path.join(sim, f), path.join(gen, f)]);
  const log = run('vvp', ['-n', out]).trim();
  const ok = log.split(/\r?\n/).includes('PASS');
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${f}${ok ? '' : '\n' + log}`);
}
process.exitCode = failed ? 1 : 0;
