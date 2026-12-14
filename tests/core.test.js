'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const FSM = require('../scripts/load-core');

const P = (k, i) => ({ k, i });
const make = o => FSM.normalize(FSM.design(o));
const two = (trans, extra) => make(Object.assign({ states: [{ name: 'a', trans }, { name: 'b', trans: [{ cond: [], to: 0 }] }] }, extra));
const texts = m => FSM.analyse(m).map(x => x.text).join('\n');

for (const e of FSM.EXAMPLES) {
  test(`範例 ${e.id}：格式正確、沒有檢查警告、說明齊全`, () => {
    assert.deepEqual(FSM.normalize(e.m), e.m);
    assert.deepEqual(FSM.analyse(e.m), []);
    assert.ok(FSM.LEVELS[e.level] && e.title && e.note && e.learn.length);
    assert.match(e.note, new RegExp(`${e.m.reset.toUpperCase()}`), '操作說明要寫出 reset 是哪一個');
    const v = FSM.genTop(e.m);
    assert.doesNotMatch(v, /undefined|NaN|@\w+@/);
    assert.equal(v.match(/\bmodule /g).length, v.match(/\bendmodule\b/g).length);
  });
}
test('範例 id 不重複', () => {
  assert.equal(new Set(FSM.EXAMPLES.map(e => e.id)).size, FSM.EXAMPLES.length);
});

test('條件轉成 Verilog', () => {
  const v = FSM.genApp(two([{ cond: [P('pbp', 0), P('nsw', 2), { k: 't', sec: 1.5 }, { k: 'cnt', op: '>=', v: 2 }], to: 1 }]));
  assert.match(v, /if \(pb_p\[0\] && !sw\[2\] && t >= 150 && cnt >= 2'd2\) next = S1;/);
});
test('跳到自己會重新計時，計數動作只跟著該條跳轉', () => {
  const v = FSM.genApp(two([{ cond: [{ k: 't', sec: 1 }], to: 0, act: 'inc' }, { cond: [P('pbp', 0)], to: 1 }]));
  assert.match(v, /begin next = S0; cnt_op = CNT_INC; restart = 1'b1; end/);
  assert.match(v, /if \(next != state \|\| restart\) t <= 16'd0;/);
});
test('沒用到計數和自我跳轉時，不產生多餘的訊號', () => {
  assert.doesNotMatch(FSM.genApp(two([{ cond: [P('pbp', 0)], to: 1 }])), /cnt_op|restart/);
});
test('文字欄位無法跑出註解', () => {
  const v = FSM.genApp(make({ title: 'x\nendmodule', states: [{ name: 'a\r\nassign', trans: [] }] }));
  assert.doesNotMatch(v, /^\s*assign/m);
  assert.equal(v.match(/^endmodule/gm).length, 1);
});
test('閃爍毫秒數代入外殼', () => {
  assert.match(FSM.genTop(two([], { blink: { slow: 300, mid: 200, fast: 100 } })), /SLOW_MS = 300;[\s\S]*MID_MS  = 200;[\s\S]*FAST_MS = 100;/);
});

test('匯入：補預設值，讀得懂舊版存檔', () => {
  const m = FSM.normalize({ states: [{ name: '舊', x: 10, y: 20 }] });
  assert.equal(m.reset, 'pb3');
  assert.deepEqual(m.states[0].led, ['off', 'off', 'off', 'off']);
  assert.equal(m.title, '');
});
test('匯入：拒絕壞掉的資料', () => {
  for (const bad of [null, [], {}, { states: [] }, { states: [null] }, { states: Array(17).fill({}) },
    { states: [{ trans: [{ to: 5 }] }] }, { states: [{ trans: [{ to: 0, cond: [{ k: 'constructor' }] }] }] }]) {
    assert.throws(() => FSM.normalize(bad), Error);
  }
});
test('匯入：座標和數值一定是數字', () => {
  const m = FSM.normalize({ cntBits: '9', blink: { slow: '<b>' }, states: [{ x: '"><script>', y: 1e999, trans: [{ to: 0, cond: [{ k: 't', sec: '<i>' }] }] }] });
  assert.ok(Number.isFinite(m.states[0].x) && Number.isFinite(m.states[0].y));
  assert.equal(m.states[0].trans[0].cond[0].sec, 0);
  assert.equal(m.cntBits, 4);
  assert.equal(m.blink.slow, 500);
});

test('刪除狀態後，所有編號跟著修正', () => {
  const m = FSM.clone(FSM.EXAMPLES.find(e => e.id === 'smart_traffic').m);
  FSM.removeState(m, 2);
  assert.deepEqual(FSM.normalize(m), m);
  assert.equal(m.priority[0].target, 5);
  assert.deepEqual(m.flags.map(f => f.clear), [-1, 3]);
});

test('檢查：抓出常見錯誤', () => {
  assert.match(texts(two([])), /沒有離開的路[\s\S]*走不到/);
  assert.match(texts(two([{ cond: [], to: 1 }, { cond: [P('pbp', 0)], to: 1 }])), /後面 1 條永遠不會執行/);
  assert.match(texts(two([{ cond: [P('flag', 0)], to: 1 }])), /旗標 r0 還沒有設定/);
  assert.match(texts(two([{ cond: [P('pbp', 3)], to: 1 }])), /PB3 已經是 reset/);
  assert.match(texts(two([{ cond: [{ k: 'cnt', op: '==', v: 9 }], to: 1 }])), /只有 2 位元/);
  assert.match(texts(two([{ cond: [{ k: 't', sec: 700 }], to: 1 }])), /最長 655.35 秒/);
  assert.match(texts(two([{ cond: [P('pbp', 0)], to: 1 }], { cntBits: 4, cntShow: 'led10' })), /只顯示得下低 2 位元/);
  assert.match(texts(two([{ cond: [P('pbp', 0)], to: 1 }], { priority: [{ cond: [], target: 0 }] })), /優先條件 1 沒有條件/);
});

/* ---------- 模擬器 ---------- */
const example = id => FSM.createSim(FSM.EXAMPLES.find(e => e.id === id).m);
const run = (sim, sec, pb, sw) => { const ev = []; for (let i = 0; i < sec * 100; i++) ev.push(...sim.step(pb || 0, sw || 0)); return ev; };
const tap = (sim, i, sw) => { sim.step(1 << i, sw || 0); sim.step(0, sw || 0); };

test('模擬：停留時間準確到 10 ms', () => {
  const s = example('traffic_light');
  run(s, 4.99); assert.equal(s.regs.state, 0);
  run(s, 0.02); assert.equal(s.regs.state, 1);
  run(s, 2); assert.equal(s.regs.state, 2);
});
test('模擬：計數、顯示與 reset', () => {
  const s = example('stopwatch');
  tap(s, 0); run(s, 5.1);
  assert.equal(s.regs.cnt, 5);
  assert.deepEqual(s.leds(s.blink()), [1, 0, 1, 0]);
  tap(s, 3);
  assert.deepEqual([s.regs.state, s.regs.cnt], [0, 0]);
});
test('模擬：旗標記住請求，進入指定狀態才清除', () => {
  const s = example('crosswalk');
  tap(s, 0); assert.deepEqual([s.regs.state, s.regs.r[0]], [0, 1]);
  run(s, 5); assert.equal(s.regs.state, 1);
  run(s, 2); assert.deepEqual([s.regs.state, s.regs.r[0]], [2, 0]);
});
test('模擬：優先條件、再按一次返回，並回報走了哪一條', () => {
  const s = example('rail_crossing');
  const [e] = s.step(4, 0);
  assert.deepEqual([e.from, e.to, e.via], [0, 4, { kind: 'priority', index: 0 }]);
  s.step(0, 0); tap(s, 2);
  assert.equal(s.regs.state, 0);
});
test('模擬：停不下來的設計會標示，而且不會卡死', () => {
  const s = FSM.createSim(make({ states: [{ trans: [{ cond: [], to: 1 }] }, { trans: [{ cond: [], to: 0 }] }] }));
  s.step(0, 0);
  assert.equal(s.busy, true);
});
