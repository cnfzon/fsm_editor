/*
 * Verilog 產生器：設計（model）→ module app / 完整 top.v。
 * 不碰 DOM；輸出以 Verilog-2001 為準，讓 ISE 14.7 可以直接合成。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};
const { KINDS, LEDMODES, ACTS, CNT_SHOW, cntMax, ticks, clamp } = FSM;

const BAR = '// ==================================================================================';
const S = i => 'S' + i;
/* 註解內容：去掉換行，避免使用者輸入的文字跑出註解 */
const clean = s => String(s || '').replace(/\s+/g, ' ').trim();

function termCode(c, m) {
  if (c.k === 't') return `t >= ${ticks(c.sec)}`;
  if (c.k === 'cnt') return `cnt ${c.op} ${m.cntBits}'d${clamp(c.v, 0, cntMax(m))}`;
  return KINDS[c.k].code(c.i);
}
const condCode = (cond, m) => (cond.length ? cond.map(c => termCode(c, m)).join(' && ') : "1'b1");

function genApp(m) {
  const L = [];
  const W = m.cntBits;
  const all = m.states.flatMap((s, i) => s.trans.map(t => ({ from: i, to: t.to, act: t.act })));
  const useOp = all.some(t => t.act !== 'none');       // 有計數動作才產生 cnt_op
  const useRestart = all.some(t => t.from === t.to);   // 有「跳到自己」才產生 restart

  L.push(BAR, '// A. 題目邏輯（由 FSM 方塊編輯器產生）');
  if (clean(m.title)) L.push(`//    設計：${clean(m.title)}`);
  L.push(`//    狀態：${m.states.map((s, i) => `${S(i)} = ${clean(s.name) || '?'}`).join('   ')}`, BAR);
  L.push(
    'module app (',
    '    input  wire       clk, por, tick,',
    '    input  wire [3:0] pb, pb_p, sw, sw_p,',
    '    input  wire       slow, mid, fast,',
    '    output reg  [3:0] led',
    ');',
    "    reg  [3:0] pb_d = 4'd0, sw_d = 4'd0;",
    '    always @(posedge clk) begin pb_d <= pb; sw_d <= sw; end',
    '    wire [3:0] pb_r = pb_d & ~pb;          // 按鈕放開瞬間',
    '    wire [3:0] sw_n = sw_d & ~sw;          // 開關撥回 OFF 瞬間',
    '');

  L.push(`    // ① reset = ${m.reset.toUpperCase()}`, `    wire rst = por | ${m.reset.slice(0, 2)}[${m.reset[2]}];`, '');

  L.push('    // ② 狀態（t 的單位是 10 ms：1 秒 = 100）');
  const decl = m.states.map((s, i) => `${S(i)} = 4'd${i}`);
  for (let i = 0; i < decl.length; i += 5) {
    L.push(`    ${i ? '          ' : 'localparam'} ${decl.slice(i, i + 5).join(', ')}${i + 5 < decl.length ? ',' : ';'}`);
  }
  m.states.forEach((s, i) => { if (clean(s.name)) L.push(`    //   ${S(i)}：${clean(s.name)}`); });
  L.push('    reg [3:0]  state, next;', '    reg [15:0] t;');
  L.push(`    reg [${W - 1}:0]  cnt;                       // 計數 0~${cntMax(m)}`);
  L.push('    reg        r0, r1;                    // 旗標：記住請求');
  if (useOp) {
    L.push("    localparam CNT_HOLD = 2'd0, CNT_INC = 2'd1, CNT_DEC = 2'd2, CNT_CLR = 2'd3;");
    L.push('    reg [1:0]  cnt_op;                    // 這次跳轉要對 cnt 做什麼');
  }
  if (useRestart) L.push('    reg        restart;                   // 跳到自己：重新計時');
  L.push('');

  L.push('    // ③ 下一個狀態', '    always @(*) begin', '        next = state;');
  if (useOp) L.push('        cnt_op = CNT_HOLD;');
  if (useRestart) L.push("        restart = 1'b0;");
  let ind = '        ';
  m.priority.forEach((p, k) => {
    const tgt = p.toggle ? `(state == ${S(p.target)}) ? ${S(p.back)} : ${S(p.target)}` : S(p.target);
    L.push(`${ind}${k ? 'else if' : 'if'} (${condCode(p.cond, m)})`);
    L.push(`${ind}    next = ${tgt};${clean(p.note) ? '   // ' + clean(p.note) : ''}`);
  });
  if (m.priority.length) { L.push(`${ind}else`); ind += '    '; }
  L.push(`${ind}case (state)`);
  m.states.forEach((s, i) => {
    const u = s.trans.findIndex(t => !t.cond.length);
    const used = u >= 0 ? s.trans.slice(0, u + 1) : s.trans;   // 無條件跳轉之後的都走不到
    const head = `${ind}    ${S(i)}:`.padEnd(ind.length + 9);
    const cm = clean(s.name) ? `   // ${clean(s.name)}` : '';
    if (!used.length) { L.push(`${head};${cm}`); return; }
    used.forEach((t, j) => {
      const body = [`next = ${S(t.to)};`];
      if (ACTS[t.act].op) body.push(`cnt_op = ${ACTS[t.act].op};`);
      if (t.to === i) body.push("restart = 1'b1;");
      const stmt = body.length > 1 ? `begin ${body.join(' ')} end` : body[0];
      const kw = t.cond.length ? `${j ? 'else if' : 'if'} (${condCode(t.cond, m)}) ` : (j ? 'else ' : '');
      L.push(`${j ? ' '.repeat(head.length) : head}${kw}${stmt}${j ? '' : cm}`);
    });
  });
  L.push(`${ind}    default: next = S0;`, `${ind}endcase`, '    end', '');

  L.push(
    '    // ④ 暫存器',
    '    always @(posedge clk) begin',
    '        if (rst) begin',
    "            state <= S0; t <= 16'd0; cnt <= 0; r0 <= 1'b0; r1 <= 1'b0;",
    '        end',
    '        else begin',
    '            state <= next;',
    `            if (next != state${useRestart ? ' || restart' : ''}) t <= 16'd0;`,
    "            else if (tick && t != 16'hFFFF) t <= t + 1'b1;");
  if (useOp) {
    L.push(
      '            case (cnt_op)',
      "                CNT_INC: cnt <= cnt + 1'b1;",
      "                CNT_DEC: cnt <= cnt - 1'b1;",
      '                CNT_CLR: cnt <= 0;',
      '                default: ;',
      '            endcase');
  }
  m.flags.forEach((f, k) => {
    f.set.forEach(c => L.push(`            if (${termCode(c, m)}) r${k} <= 1'b1;`));
    if (f.clear >= 0) L.push(`            if (next == ${S(f.clear)} && state != ${S(f.clear)}) r${k} <= 1'b0;`);
  });
  L.push('        end', '    end', '');

  L.push('    // ⑤ LED', '    always @(*) begin', "        led = 4'b0000;");
  const disp = CNT_SHOW[m.cntShow].code;
  if (disp) L.push(`        ${disp} = cnt;`);
  L.push('        case (state)');
  m.states.forEach((s, i) => {
    // 「滅」就是預設值；有顯示計數時也因此保留計數的內容
    const parts = s.led.map((md, b) => [b, LEDMODES.find(x => x.id === md).code]).filter(x => x[1]).map(([b, v]) => `led[${b}] = ${v};`);
    if (!parts.length) return;
    L.push(`            ${S(i)}:`.padEnd(17) + (parts.length === 1 ? parts[0] : `begin ${parts.join(' ')} end`));
  });
  L.push('            default: ;', '        endcase', '    end', 'endmodule');
  return L.join('\n');
}

function genTop(m) {
  const head = [
    '`timescale 1ns/1ps',
    BAR,
    '//  SP601 top.v：由 FSM 方塊編輯器產生，搭配同時輸出的 top.ucf 使用',
    '//  A 段 = 題目邏輯（可以再手動修改）；B 段 = 板子外殼（只改「可調參數」）',
    BAR, '', '',
  ].join('\n');
  const shell = FSM.board.SHELL.replace('@SLOW@', m.blink.slow).replace('@MID@', m.blink.mid).replace('@FAST@', m.blink.fast);
  return `${head}${genApp(m)}\n\n${shell}`;
}

Object.assign(FSM, { genApp, genTop });
})(globalThis);
