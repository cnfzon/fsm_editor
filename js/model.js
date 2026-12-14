/*
 * 資料模型：常數表、預設值、匯入檢查、狀態刪除。
 * 這個檔案不碰 DOM，瀏覽器和 Node（測試、腳本）共用。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};

const MAX_STATES = 16;
const MAX_SEC = 655.35;            // t 是 16 位元、單位 10 ms

/* 條件種類。idx = 可選編號數；code = Verilog；short = 畫布上的簡寫 */
const KINDS = {
  pbp:   { group: '按鈕', label: '按下瞬間',       pre: 'PB', idx: 4, code: i => `pb_p[${i}]`,  short: i => `PB${i}↓` },
  npbp:  { group: '按鈕', label: '這一刻沒按下',   pre: 'PB', idx: 4, code: i => `!pb_p[${i}]`, short: i => `非PB${i}↓` },
  pb:    { group: '按鈕', label: '按住中',         pre: 'PB', idx: 4, code: i => `pb[${i}]`,    short: i => `按住PB${i}` },
  npb:   { group: '按鈕', label: '沒有按住',       pre: 'PB', idx: 4, code: i => `!pb[${i}]`,   short: i => `沒按住PB${i}` },
  pbr:   { group: '按鈕', label: '放開瞬間',       pre: 'PB', idx: 4, code: i => `pb_r[${i}]`,  short: i => `PB${i}↑` },
  sw:    { group: '開關', label: '在 ON',          pre: 'SW', idx: 4, code: i => `sw[${i}]`,    short: i => `SW${i}=1` },
  nsw:   { group: '開關', label: '在 OFF',         pre: 'SW', idx: 4, code: i => `!sw[${i}]`,   short: i => `SW${i}=0` },
  swp:   { group: '開關', label: '撥到 ON 瞬間',   pre: 'SW', idx: 4, code: i => `sw_p[${i}]`,  short: i => `SW${i}↑` },
  swn:   { group: '開關', label: '撥到 OFF 瞬間',  pre: 'SW', idx: 4, code: i => `sw_n[${i}]`,  short: i => `SW${i}↓` },
  t:     { group: '時間與計數', label: '停留滿（秒）', idx: 0 },
  cnt:   { group: '時間與計數', label: '計數器 cnt',   idx: 0 },
  flag:  { group: '旗標', label: '旗標已設',       pre: 'r',  idx: 2, code: i => `r${i}`,       short: i => `r${i}` },
  nflag: { group: '旗標', label: '旗標未設',       pre: 'r',  idx: 2, code: i => `!r${i}`,      short: i => `!r${i}` },
};
/* 可以拿來「設定旗標」的條件 */
const FLAG_KINDS = ['pbp', 'pbr', 'swp', 'swn', 'pb', 'sw', 'nsw'];
const CNT_OPS = ['==', '!=', '<', '<=', '>', '>='];

const LEDMODES = [
  { id: 'off',   label: '滅',           code: null },
  { id: 'on',    label: '亮',           code: "1'b1" },
  { id: 'slow',  label: '慢閃',         code: 'slow' },
  { id: 'nslow', label: '慢閃（反相）', code: '~slow' },
  { id: 'mid',   label: '中閃',         code: 'mid' },
  { id: 'nmid',  label: '中閃（反相）', code: '~mid' },
  { id: 'fast',  label: '快閃',         code: 'fast' },
  { id: 'nfast', label: '快閃（反相）', code: '~fast' },
];
/* 計數動作 */
const ACTS = {
  none: { label: '不動計數', op: null,      short: '' },
  inc:  { label: '計數 +1',  op: 'CNT_INC', short: 'cnt+1' },
  dec:  { label: '計數 −1',  op: 'CNT_DEC', short: 'cnt−1' },
  clr:  { label: '計數歸 0', op: 'CNT_CLR', short: 'cnt=0' },
};
/* cnt 顯示在哪幾顆 LED；width = 最多顯示幾位元 */
const CNT_SHOW = {
  none:  { label: '不顯示', width: 0, code: null },
  led10: { label: 'LED1~0', width: 2, code: 'led[1:0]' },
  led20: { label: 'LED2~0', width: 3, code: 'led[2:0]' },
  led32: { label: 'LED3~2', width: 2, code: 'led[3:2]' },
  led30: { label: 'LED3~0', width: 4, code: 'led[3:0]' },
};
const RESETS = ['pb0', 'pb1', 'pb2', 'pb3', 'sw0', 'sw1', 'sw2', 'sw3'];
const BLINK_DEFAULT = { slow: 500, mid: 250, fast: 125 };

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const clone = o => JSON.parse(JSON.stringify(o));
const num = (v, d) => { const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? n : d; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const text = (v, n) => String(v == null ? '' : v).slice(0, n);
const list = v => (Array.isArray(v) ? v : []);
const cntMax = m => (1 << m.cntBits) - 1;
const ticks = sec => Math.max(0, Math.round(num(sec, 0) * 100));

function newState(o) {
  return Object.assign({ name: '', x: 0, y: 0, led: ['off', 'off', 'off', 'off'], trans: [] }, o);
}
/* 用預設值補齊一份設計 */
function design(o) {
  return Object.assign({
    title: '', note: '', reset: 'pb3', cntBits: 2, cntShow: 'none', blink: Object.assign({}, BLINK_DEFAULT),
    priority: [], flags: [{ set: [], clear: -1 }, { set: [], clear: -1 }], states: [newState({ name: '初始' })],
  }, o);
}

function normTerm(c, where, allow) {
  if (!c || typeof c !== 'object' || !has(KINDS, c.k) || (allow && !allow.includes(c.k))) throw new Error(`${where}有不認得的條件`);
  if (c.k === 't') return { k: 't', sec: Math.max(0, num(c.sec, 0)) };
  if (c.k === 'cnt') return { k: 'cnt', op: CNT_OPS.includes(c.op) ? c.op : '!=', v: Math.max(0, Math.round(num(c.v, 0))) };
  return { k: c.k, i: clamp(Math.round(num(c.i, 0)), 0, KINDS[c.k].idx - 1) };
}

/*
 * 把外來資料（匯入的 JSON、瀏覽器存檔）整理成完整且型別正確的設計。
 * 救不回來的內容會丟 Error，訊息可以直接給使用者看。
 */
function normalize(src) {
  if (!src || typeof src !== 'object' || !Array.isArray(src.states) || !src.states.length) throw new Error('找不到任何狀態（states）');
  const n = src.states.length;
  if (n > MAX_STATES) throw new Error(`最多 ${MAX_STATES} 個狀態，這份有 ${n} 個`);
  const stateRef = (v, where) => {
    const i = num(v, NaN);
    if (!Number.isInteger(i) || i < 0 || i >= n) throw new Error(`${where}指向不存在的狀態`);
    return i;
  };
  const blink = src.blink || {};
  const ms = k => clamp(Math.round(num(blink[k], BLINK_DEFAULT[k])), 10, 60000);
  return {
    title: text(src.title, 60),
    note: text(src.note, 400),
    reset: RESETS.includes(src.reset) ? src.reset : 'pb3',
    cntBits: clamp(Math.round(num(src.cntBits, 2)), 1, 4),
    cntShow: has(CNT_SHOW, src.cntShow) ? src.cntShow : 'none',
    blink: { slow: ms('slow'), mid: ms('mid'), fast: ms('fast') },
    priority: list(src.priority).map((p, k) => {
      const w = `優先條件 ${k + 1} `;
      const toggle = !!p.toggle;
      return {
        cond: list(p.cond).map(c => normTerm(c, w)), target: stateRef(p.target, w), toggle,
        back: toggle ? stateRef(p.back == null ? 0 : p.back, w) : clamp(Math.round(num(p.back, 0)), 0, n - 1), note: text(p.note, 80),
      };
    }),
    flags: [0, 1].map(k => {
      const f = list(src.flags)[k] || {};
      const c = num(f.clear, -1);
      return { set: list(f.set).map(x => normTerm(x, `旗標 r${k} `, FLAG_KINDS)), clear: c < 0 ? -1 : stateRef(c, `旗標 r${k} `) };
    }),
    states: src.states.map((s, i) => {
      if (!s || typeof s !== 'object') throw new Error(`S${i} 格式不對`);
      return {
        name: text(s.name, 20), x: Math.round(num(s.x, 40 + (i % 4) * 240)), y: Math.round(num(s.y, 40 + Math.floor(i / 4) * 160)),
        led: [0, 1, 2, 3].map(b => (LEDMODES.some(x => x.id === list(s.led)[b]) ? s.led[b] : 'off')),
        trans: list(s.trans).map((t, j) => {
          const w = `S${i} 第 ${j + 1} 條跳轉`;
          return { cond: list(t && t.cond).map(c => normTerm(c, w)), to: stateRef(t && t.to, w), act: t && has(ACTS, t.act) ? t.act : 'none' };
        }),
      };
    }),
  };
}

/* 刪除第 i 個狀態，並修正所有編號 */
function removeState(m, i) {
  const re = v => (v === i ? -1 : v > i ? v - 1 : v);
  m.states.splice(i, 1);
  m.states.forEach(s => { s.trans = s.trans.filter(t => t.to !== i); s.trans.forEach(t => { t.to = re(t.to); }); });
  m.priority = m.priority.filter(p => p.target !== i);
  m.priority.forEach(p => { p.target = re(p.target); p.back = Math.max(0, re(p.back)); });
  m.flags.forEach(f => { f.clear = re(f.clear); });
}

function termShort(c) {
  if (c.k === 't') return `${c.sec}s`;
  if (c.k === 'cnt') return `cnt${c.op}${c.v}`;
  return KINDS[c.k].short(c.i);
}
const condShort = cond => (cond.length ? cond.map(termShort).join(' 且 ') : '直接');

Object.assign(FSM, {
  MAX_STATES, MAX_SEC, KINDS, FLAG_KINDS, CNT_OPS, LEDMODES, ACTS, CNT_SHOW, RESETS,
  clone, clamp, num, cntMax, ticks, newState, design, normalize, removeState, condShort,
});
})(globalThis);
