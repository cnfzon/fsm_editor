/* 把每個內建範例輸出成 build/verilog/<id>.v，給 CI 的 iverilog 或本機的合成工具檢查。 */
'use strict';
const fs = require('fs');
const path = require('path');
const FSM = require('./load-core');

const out = path.join(__dirname, '..', 'build', 'verilog');
fs.mkdirSync(out, { recursive: true });
for (const e of FSM.EXAMPLES) fs.writeFileSync(path.join(out, `${e.id}.v`), FSM.genTop(e.m));
fs.writeFileSync(path.join(out, 'top.ucf'), FSM.board.UCF);
console.log(`${FSM.EXAMPLES.length} 個範例 -> ${path.relative(process.cwd(), out)}`);
