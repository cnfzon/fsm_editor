/*
 * 設計檢查：找出合成得過、但在板子上行為會不對的地方。
 * 回傳 [{ text, state }]；state 是相關的狀態編號，-1 代表全域設定。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};
const { CNT_SHOW, MAX_SEC, cntMax, ticks } = FSM;

function reachable(m) {
  const seen = new Set([0]);
  m.priority.forEach(p => { seen.add(p.target); if (p.toggle) seen.add(p.back); });
  const stack = [...seen];
  while (stack.length) {
    m.states[stack.pop()].trans.forEach(t => { if (!seen.has(t.to)) { seen.add(t.to); stack.push(t.to); } });
  }
  return seen;
}

function analyse(m) {
  const out = [];
  const add = (state, text) => out.push({ state, text });
  const reach = reachable(m);
  const inputKinds = { pb: ['pbp', 'npbp', 'pb', 'npb', 'pbr'], sw: ['sw', 'nsw', 'swp', 'swn'] }[m.reset.slice(0, 2)];
  const isReset = c => inputKinds.includes(c.k) && c.i === Number(m.reset[2]);

  const checkCond = (cond, state, where) => cond.forEach(c => {
    if (c.k === 't' && ticks(c.sec) === 0) add(state, `${where}：停留 0 秒等於直接成立`);
    if (c.k === 't' && c.sec > MAX_SEC) add(state, `${where}：停留時間最長 ${MAX_SEC} 秒，超過就永遠不成立`);
    if (c.k === 'cnt' && c.v > cntMax(m)) add(state, `${where}：計數器只有 ${m.cntBits} 位元，${c.v} 會被當成 ${cntMax(m)}`);
    if (c.k === 'flag' && !m.flags[c.i].set.length) add(state, `${where}：旗標 r${c.i} 還沒有設定觸發來源，這個條件永遠不成立`);
    if (isReset(c)) add(state, `${where}：${m.reset.toUpperCase()} 已經是 reset，不適合再當條件`);
  });

  m.states.forEach((s, i) => {
    const nm = `S${i}${s.name ? `（${s.name}）` : ''}`;
    if (!reach.has(i)) add(i, `${nm} 從 S0 走不到`);
    const u = s.trans.findIndex(t => !t.cond.length);
    if (u >= 0 && u < s.trans.length - 1) add(i, `${nm} 第 ${u + 1} 條跳轉沒有條件，後面 ${s.trans.length - 1 - u} 條永遠不會執行`);
    if (!m.priority.length && !s.trans.some(t => t.to !== i)) add(i, `${nm} 沒有離開的路，進去後只能按 reset`);
    s.trans.forEach((t, j) => checkCond(t.cond, i, `${nm} 第 ${j + 1} 條`));
  });
  m.priority.forEach((p, k) => {
    if (!p.cond.length) add(-1, `優先條件 ${k + 1} 沒有條件，會一直成立，其他跳轉都不會執行`);
    checkCond(p.cond, -1, `優先條件 ${k + 1}`);
  });
  m.flags.forEach((f, k) => f.set.forEach(c => { if (isReset(c)) add(-1, `旗標 r${k}：${m.reset.toUpperCase()} 已經是 reset，不適合再當觸發來源`); }));
  const w = CNT_SHOW[m.cntShow].width;
  if (w && m.cntBits > w) add(-1, `計數器有 ${m.cntBits} 位元，但 ${CNT_SHOW[m.cntShow].label} 只顯示得下低 ${w} 位元`);
  return out;
}

Object.assign(FSM, { analyse });
})(globalThis);
