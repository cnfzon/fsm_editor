/*
 * 用 Icarus Verilog 編譯全部範例、執行 tests/sim 的 testbench，再逐拍比對模擬器和 Verilog。
 * 需要 PATH 裡有 iverilog 和 vvp。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
require('./export-verilog');
const cosim = require('./cosim');

const root = path.join(__dirname, '..');
const gen = path.join(root, 'build', 'verilog');
const sim = path.join(root, 'tests', 'sim');
const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] });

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

const tmp = path.join(root, 'build', 'cosim');
fs.mkdirSync(tmp, { recursive: true });
const cases = cosim.cases();
let differ = 0;
for (const c of cases) {
  const [dut, tb, out] = ['dut.v', 'tb.v', 'out.vvp'].map(x => path.join(tmp, `${c.name}.${x}`));
  fs.writeFileSync(dut, c.dut);
  fs.writeFileSync(tb, c.tb);
  run('iverilog', ['-g2001', '-s', 'tb', '-o', out, tb, dut]);
  const d = cosim.diff(c, run('vvp', ['-n', out]));
  if (d) { differ++; console.log(`FAIL 比對 ${c.name}：${d}`); }
}
console.log(`${differ ? 'FAIL' : 'ok  '} 模擬器與 Verilog 逐拍比對：${cases.length - differ}/${cases.length} 個設計一致`);
failed += differ;

const tbs = cosim.tbCases();
let broken = 0;
for (const c of tbs) {
  const [dut, tb, out] = ['top.v', 'tb_top.v', 'tb.vvp'].map(x => path.join(tmp, `${c.name}.${x}`));
  fs.writeFileSync(dut, c.dut);
  fs.writeFileSync(tb, c.tb.replace('$dumpfile("fsm.vcd")', '$dumpfile("/dev/null")'));
  run('iverilog', ['-g2001', '-Wall', '-s', 'tb_top', '-o', out, tb, dut]);
  const log = run('vvp', ['-n', out]);
  if (!/^PASS/m.test(log)) { broken++; console.log(`FAIL 匯出的 testbench ${c.name}：\n${log.split('\n').slice(0, 5).join('\n')}`); }
}
console.log(`${broken ? 'FAIL' : 'ok  '} 匯出的 testbench：${tbs.length - broken}/${tbs.length} 個設計通過`);
failed += broken;
process.exitCode = failed ? 1 : 0;
