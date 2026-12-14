/*
 * 模擬器與 Verilog 的逐拍比對。
 * 產生一組設計（全部範例 + 隨機設計）和隨機輸入，用 js/simulator.js 算出每個 clock 的
 * 暫存器與 LED，再由 scripts/simulate.js 用 Icarus 跑同樣的輸入，比較兩邊的輸出。
 */
'use strict';
const FSM = require('./load-core');

const RANDOM_DESIGNS = 60;
const CLOCKS = 3000;

/* 固定種子的亂數，失敗時可以重現 */
function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { chance: p => f() < p, int: n => Math.floor(f() * n), pick: l => l[Math.floor(f() * l.length)] };
}

function randomDesign(seed) {
  const r = rng(seed), n = 1 + r.int(7), cntBits = 1 + r.int(4);
  const term = allow => {
    const k = r.pick(allow || Object.keys(FSM.KINDS));
    if (k === 't') return { k, sec: r.int(25) / 100 };
    if (k === 'cnt') return { k, op: r.pick(FSM.CNT_OPS), v: r.int(18) };
    return { k, i: r.int(FSM.KINDS[k].idx) };
  };
  const terms = (max, allow) => Array.from({ length: r.int(max + 1) }, () => term(allow));
  return FSM.normalize(FSM.design({
    title: `random ${seed}`, reset: r.pick(FSM.RESETS), cntBits, cntShow: r.pick(Object.keys(FSM.CNT_SHOW)),
    // 優先條件至少一個條件，否則整個 case 都不會執行
    priority: Array.from({ length: r.int(3) }, () => ({ cond: [term(['pbp', 'pbr', 'swp', 'swn']), ...terms(1)], target: r.int(n), toggle: r.chance(0.5), back: r.int(n) })),
    flags: [0, 1].map(() => ({ set: terms(2, FSM.FLAG_KINDS), clear: r.int(n + 1) - 1 })),
    states: Array.from({ length: n }, () => ({
      led: [0, 1, 2, 3].map(() => r.pick(FSM.LEDMODES).id),
      trans: Array.from({ length: r.int(4) }, () => ({ cond: terms(3), to: r.int(n), act: r.pick(Object.keys(FSM.ACTS)) })),
    })),
  }));
}

function makeCase(name, m, seed) {
  const r = rng(seed), sim = FSM.createSim(m), pin = Number(m.reset[2]);
  const resetBit = { pb: m.reset[0] === 'p' ? 1 << pin : 0, sw: m.reset[0] === 's' ? 1 << pin : 0 };
  let pb = 0, sw = 0;
  const stim = [], expect = [];
  // 隨機翻轉一個位元；reset 那一腳少按一點，不然狀態機走不遠
  const flip = (v, p, rb) => {
    if (!r.chance(p)) return v;
    const b = 1 << r.int(4);
    return b === rb && !(v & b) && r.chance(0.8) ? v : v ^ b;
  };
  for (let i = 0; i < CLOCKS; i++) {
    const por = i < 2, pb0 = pb, sw0 = sw;
    pb = flip(pb, 0.08, resetBit.pb); sw = flip(sw, 0.02, resetBit.sw);
    if ((pb & resetBit.pb || sw & resetBit.sw) && r.chance(0.3)) { pb &= ~resetBit.pb; sw &= ~resetBit.sw; }
    const x = { pb, pbP: pb & ~pb0, sw, swP: sw & ~sw0, tick: r.chance(0.7), por };
    const blink = { slow: r.int(2), mid: r.int(2), fast: r.int(2) };
    const bits = [pb, x.pbP, sw, x.swP].reduce((a, v) => a * 16 + v, 0) * 32 + (x.tick ? 16 : 0) + (por ? 8 : 0) + blink.slow * 4 + blink.mid * 2 + blink.fast;
    stim.push(bits.toString(16));
    sim.clock(x);
    const s = sim.regs;
    expect.push([s.state, s.t, s.cnt, s.r[0], s.r[1], parseInt(sim.leds(blink).reverse().join(''), 2)].join(' '));
  }
  const tb = `\`timescale 1ns/1ps
module tb;
reg clk = 0, por = 1, tick = 0, slow = 0, mid = 0, fast = 0;
reg [3:0] pb = 0, pb_p = 0, sw = 0, sw_p = 0;
wire [3:0] led;
app dut (.clk(clk), .por(por), .tick(tick), .pb(pb), .pb_p(pb_p), .sw(sw), .sw_p(sw_p), .slow(slow), .mid(mid), .fast(fast), .led(led));
task s(input [20:0] v);
    begin
        {pb, pb_p, sw, sw_p, tick, por, slow, mid, fast} = v;
        #5 clk = 1; #5 clk = 0;
        $display("%0d %0d %0d %0d %0d %0d", dut.state, dut.t, dut.cnt, dut.r0, dut.r1, led);
    end
endtask
initial begin
${stim.map(v => `s(21'h${v});`).join('\n')}
end
endmodule
`;
  return { name, dut: FSM.genTop(m), tb, expect };
}

const cases = () => [
  ...FSM.EXAMPLES.map((e, i) => makeCase(e.id, e.m, 1000 + i)),
  ...Array.from({ length: RANDOM_DESIGNS }, (_, i) => makeCase(`random-${i}`, randomDesign(i), 5000 + i)),
];

/* 回傳第一個不同的地方，完全相同就是 null */
function diff(c, stdout) {
  const got = stdout.split(/\r?\n/).filter(l => /^[\dx]+( [\dx]+){5}$/.test(l));
  if (got.length !== c.expect.length) return `輸出 ${got.length} 行，應該是 ${c.expect.length} 行`;
  const i = got.findIndex((l, n) => l !== c.expect[n]);
  return i < 0 ? null : `clock ${i}（state t cnt r0 r1 led）Verilog: ${got[i]}  模擬器: ${c.expect[i]}`;
}

/*
 * 匯出的 testbench：隨機操作一段時間，錄下來產生 tb_top.v。
 * testbench 內的預期值由 createTop() 算出，真正的 top.v 必須全部通過。
 */
function tbCase(name, m, seed) {
  const r = rng(seed), sim = FSM.createSim(m), rec = FSM.createRecorder();
  let pb = 0, sw = 0;
  for (let i = 0; i < 2500; i++) {
    if (r.chance(0.03)) pb ^= 1 << r.int(4);
    if (r.chance(0.005)) sw ^= 1 << r.int(4);
    sim.step(pb, sw);
    rec.add(sim.ms, FSM.sample(sim, pb, sw));
  }
  return { name, dut: FSM.genTop(m), tb: FSM.genTb(m, rec) };
}
const tbCases = () => [
  ...FSM.EXAMPLES.map((e, i) => tbCase(e.id, e.m, 2000 + i)),
  ...Array.from({ length: 30 }, (_, i) => tbCase(`random-${i}`, randomDesign(i), 7000 + i)),
];

module.exports = { cases, diff, tbCases };
