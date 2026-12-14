/*
 * 波形的錄製與匯出：錄下模擬過程，產生 VCD 檔和會自動檢查的 testbench。不碰 DOM。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};
const { createSim } = FSM;

const REC_MAX = 600000;     // 最多錄 10 分鐘
const HOLD = 40;            // testbench 裡每次輸入至少維持這麼久（ms），大於 20 ms 的去彈跳時間
const START = 50;           // 開機重置結束、輸入可以開始改變的時間（ms）
const CHECK_MAX = 400;

/* ---------- 錄製 ---------- */
const SIGNALS = ['pb', 'sw', 'state', 'cnt', 'r0', 'r1', 'led'];

/* 每個訊號只記改變的時間：[[ms, 數值], …]。數值都是整數，pb[0] 在最低位元 */
function createRecorder() {
  const rec = { end: 0, full: false, tracks: {} };
  SIGNALS.forEach(k => { rec.tracks[k] = []; });
  rec.add = (ms, sample) => {
    if (ms > REC_MAX) { rec.full = true; return; }
    rec.end = ms;
    SIGNALS.forEach(k => {
      const tr = rec.tracks[k];
      if (!tr.length || tr[tr.length - 1][1] !== sample[k]) tr.push([ms, sample[k]]);
    });
  };
  return rec;
}
/* 把模擬器現在的樣子變成一筆取樣 */
function sample(sim, pb, sw) {
  const s = sim.regs;
  return { pb, sw, state: s.state, cnt: s.cnt, r0: s.r[0], r1: s.r[1], led: sim.leds(sim.blink()).reduce((a, v, i) => a | v << i, 0) };
}

/* ---------- VCD ---------- */
function genVcd(m, rec) {
  const width = { pb: 4, sw: 4, state: 4, cnt: m.cntBits, r0: 1, r1: 1, led: 4 };
  const id = k => String.fromCharCode(33 + SIGNALS.indexOf(k));
  const value = (k, v) => (width[k] === 1 ? `${v}${id(k)}` : `b${v.toString(2)} ${id(k)}`);
  const at = new Map();
  SIGNALS.forEach(k => rec.tracks[k].forEach(([ms, v]) => { if (!at.has(ms)) at.set(ms, []); at.get(ms).push(value(k, v)); }));
  const L = ['$version FSM block editor $end', '$timescale 1 ms $end', '$scope module fsm $end'];
  SIGNALS.forEach(k => L.push(`$var wire ${width[k]} ${id(k)} ${k}${width[k] > 1 ? ` [${width[k] - 1}:0]` : ''} $end`));
  L.push('$upscope $end', '$enddefinitions $end');
  [...at.keys()].sort((a, b) => a - b).forEach(ms => L.push(`#${ms}`, ...at.get(ms)));
  if (!at.has(rec.end)) L.push(`#${rec.end}`);
  return L.join('\n') + '\n';
}

/* ---------- top 的模型 ---------- */
/*
 * 對應 CLK_HZ = 1000 的 module top：1 個 clock = 1 ms。
 * 開機重置、tick、去彈跳、單脈衝和閃爍都照 board-sp601.js 的寫法，逐拍相同。
 */
function createTop(m) {
  const sim = createSim(m), N = 20;
  let por = 0, tcnt = 0, tick = false;
  const inputs = Array.from({ length: 8 }, () => ({ s1: 0, s2: 0, out: 0, cnt: 0, d: 0 }));   // 0~3 = pb、4~7 = sw
  const blink = { slow: { c: 0, q: 0 }, mid: { c: 0, q: 0 }, fast: { c: 0, q: 0 } };
  const bus = (from, f) => [0, 1, 2, 3].reduce((a, i) => a | f(inputs[from + i]) << i, 0);
  return {
    regs: sim.regs,
    leds: () => sim.leds({ slow: blink.slow.q, mid: blink.mid.q, fast: blink.fast.q }),
    clock(pb, sw) {
      const reset = por < 16;
      const e = sim.clock({
        pb: bus(0, x => x.out), pbP: bus(0, x => x.out & (x.d ^ 1)), sw: bus(4, x => x.out), swP: bus(4, x => x.out & (x.d ^ 1)),
        tick, por: reset,
      });
      if (reset) { por++; return e; }
      if (tcnt >= 9) { tcnt = 0; tick = true; } else { tcnt++; tick = false; }
      inputs.forEach((x, i) => {
        const s2 = x.s2;
        x.d = x.out;
        x.s2 = x.s1;
        x.s1 = (i < 4 ? pb >> i : sw >> i - 4) & 1;
        if (s2 === x.out) x.cnt = 0;
        else if (x.cnt >= N - 1) { x.out = s2; x.cnt = 0; } else x.cnt++;
      });
      Object.keys(blink).forEach(k => { const b = blink[k]; if (b.c >= m.blink[k] - 1) { b.c = 0; b.q ^= 1; } else b.c++; });
      return e;
    },
  };
}

/* ---------- testbench ---------- */
/* 輸入的改變 → 每個位元一個事件。太短的按壓會被去彈跳濾掉，所以拉長到 HOLD */
function stimulus(rec) {
  const out = [];
  [['pb', 0], ['sw', 1]].forEach(([k, order]) => {
    for (let i = 0; i < 4; i++) {
      let level = 0, free = START;
      rec.tracks[k].forEach(([ms, v]) => {
        const b = v >> i & 1;
        if (b === level) return;
        const at = Math.max(ms, free);
        out.push({ at, k, i, v: b, order });
        level = b; free = at + HOLD;
      });
    }
  });
  return out.sort((a, b) => a.at - b.at || a.order - b.order || a.i - b.i);
}

const BAR = '// ==================================================================================';
function genTb(m, rec) {
  const stim = rec ? stimulus(rec) : [];
  const end = Math.max(rec ? rec.end : 0, stim.length ? stim[stim.length - 1].at + HOLD : 0, 1000) + 10;
  const top = createTop(m), in_ = { pb: 0, sw: 0 }, body = [];
  let checks = 0, n = 0, before = '';
  const check = why => {
    body.push(`        at(${n}); check(4'd${top.regs.state}, 4'd${top.regs.cnt}, 4'b${top.leds().slice().reverse().join('')});   // ${why}`);
    checks++;
  };
  for (let s = 0; n <= end; n++) {
    const now = `S${top.regs.state}，cnt = ${top.regs.cnt}`;
    if (now !== before && n >= 16 && checks < CHECK_MAX) { check(now); before = now; }
    for (; s < stim.length && stim[s].at === n; s++) {
      const e = stim[s];
      in_[e.k] = in_[e.k] & ~(1 << e.i) | e.v << e.i;
      body.push(`        at(${n}); ${e.k}[${e.i}] = ${e.v};`);
    }
    if (n === end) break;
    top.clock(in_.pb, in_.sw);
  }
  check('結束');
  return `\`timescale 1us/1ns
${BAR}
//  tb_top.v：由 FSM 方塊編輯器產生的 testbench，搭配同一份設計的 top.v 使用
${stim.length ? '//  重播在「模擬」分頁操作過的按鈕和開關，並檢查每次跳轉後的狀態、計數和 LED' : '//  還沒有錄到操作。先在「模擬」分頁按按鈕或撥開關，再重新下載，就會包含這些操作'}
//  CLK_HZ 設成 1000，所以 1 個 clock = 1 ms，波形上的時間就是實際時間
//
//  ISim   ：選 tb_top 執行 Simulate Behavioral Model，在 Console 輸入 run all
//  Icarus ：iverilog -o tb tb_top.v top.v && vvp tb && gtkwave fsm.vcd
${BAR}
module tb_top;
    reg        clk = 1'b0;
    reg  [3:0] pb = 4'd0, sw = 4'd0;
    wire [3:0] led;

    // 把內部訊號拉出來，方便看波形
    wire [3:0] state = dut.u_app.state;
    wire [3:0] cnt   = dut.u_app.cnt;

    top #(.CLK_HZ(1000)) dut (.clk(clk), .pb(pb), .sw(sw), .led(led));
    always #500 clk = ~clk;

    integer now = 0, errors = 0;

    // 等到第 ms 毫秒
    task at(input integer ms);
        while (now < ms) begin @(negedge clk); now = now + 1; end
    endtask

    task check(input [3:0] want_state, input [3:0] want_cnt, input [3:0] want_led);
        if (state !== want_state || cnt !== want_cnt || led !== want_led) begin
            errors = errors + 1;
            $display("FAIL %0d ms: state=S%0d cnt=%0d led=%b, expected state=S%0d cnt=%0d led=%b",
                     now, state, cnt, led, want_state, want_cnt, want_led);
        end
    endtask

    initial begin
        $dumpfile("fsm.vcd");
        $dumpvars(0, tb_top);
${body.join('\n')}
        if (errors == 0) $display("PASS: ${checks} checks");
        else             $display("%0d of ${checks} checks failed", errors);
        $finish;
    end
endmodule
`;
}

Object.assign(FSM, { createRecorder, sample, genVcd, genTb, createTop, REC_MAX });
})(globalThis);
