/*
 * 波形檢視器：把 simpanel.js 錄到的訊號畫在 <canvas> 上。
 * 可以縮放、拖曳、看游標所在時間的數值，點一下放基準線來量時間差。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const { store, $ } = FSM;

const ROW = 21, AXIS = 22, NAME = 74;       // 列高、時間軸高、訊號名稱欄寬
const MIN = 0.002, MAX = 4;                 // 每毫秒幾個像素
const cv = $('wave'), box = $('wave-box');
const g = cv.getContext('2d');

let rec = null, visible = false;
let k = 0.1, t0 = 0, follow = true;         // 縮放、左邊界的時間、是否跟著最新的時間
let mouse = null, mark = null;              // 游標、基準線（ms）
let drag = null;

const bit = i => v => v >> i & 1;
/* 預設只列出這個設計用到的訊號 */
function rows() {
  const m = store.m, all = $('wave-all').checked, used = new Set([m.reset]);
  const look = cond => cond.forEach(c => {
    if (['pbp', 'npbp', 'pb', 'npb', 'pbr'].includes(c.k)) used.add('pb' + c.i);
    else if (['sw', 'nsw', 'swp', 'swn'].includes(c.k)) used.add('sw' + c.i);
    else if (c.k === 'cnt') used.add('cnt');
    else if (c.k === 'flag' || c.k === 'nflag') used.add('r' + c.i);
  });
  m.priority.forEach(p => look(p.cond));
  m.flags.forEach(f => look(f.set));
  m.states.forEach(s => {
    s.trans.forEach(t => { look(t.cond); if (t.act !== 'none') used.add('cnt'); });
    s.led.forEach((l, i) => { if (l !== 'off') used.add('led' + i); });
  });
  ({ led10: [0, 1], led20: [0, 1, 2], led30: [0, 1, 2, 3], led32: [2, 3] }[m.cntShow] || []).forEach(i => used.add('led' + i));
  const four = (key, label) => [0, 1, 2, 3].map(i => ({ id: key + i, name: label + i, track: key, get: bit(i), led: key === 'led' }));
  return [
    ...four('pb', 'PB'), ...four('sw', 'SW'),
    { id: 'state', name: 'state', track: 'state', bus: v => `S${v} ${m.states[v] ? m.states[v].name : ''}`.trim(), get: v => v },
    { id: 'cnt', name: 'cnt', track: 'cnt', bus: String, get: v => v },
    { id: 'r0', name: 'r0', track: 'r0', get: v => v }, { id: 'r1', name: 'r1', track: 'r1', get: v => v },
    ...four('led', 'LED'),
  ].filter(r => all || r.id === 'state' || used.has(r.id));
}
/* 合併成這一列自己的改變點：[[ms, 值], …] */
function segments(row) {
  const out = [];
  rec.tracks[row.track].forEach(([ms, v]) => { const x = row.get(v); if (!out.length || out[out.length - 1][1] !== x) out.push([ms, x]); });
  return out;
}
/* 最後一個 ms <= t 的位置 */
function find(seg, t) {
  let lo = 0, hi = seg.length - 1, at = 0;
  while (lo <= hi) { const mid = lo + hi >> 1; if (seg[mid][0] <= t) { at = mid; lo = mid + 1; } else hi = mid - 1; }
  return at;
}
const fmt = ms => (ms / 1000).toFixed(2) + ' 秒';
const plot = () => Math.max(50, box.clientWidth - NAME);

function draw() {
  if (!visible) return;
  const empty = !rec || !rec.end;
  $('wave-empty').hidden = !empty;
  cv.hidden = empty;
  if (empty) { $('wave-info').textContent = ''; return; }

  const list = rows(), w = box.clientWidth, h = AXIS + list.length * ROW + 6, dpr = root.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    cv.style.height = h + 'px';
  }
  if (follow) t0 = rec.end - (plot() - 24) / k;
  t0 = Math.max(0, Math.min(t0, rec.end));
  const css = getComputedStyle(document.documentElement), color = n => css.getPropertyValue(n).trim();
  const ink = color('--ink'), mut = color('--mut'), line = color('--line'), acc = color('--acc'), led = color('--led'), sunk = color('--sunk');
  const X = ms => NAME + (ms - t0) * k, t1 = t0 + plot() / k, end = Math.min(t1, rec.end);
  const font = `12.5px ${css.getPropertyValue('--sans')}`;

  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  g.font = font; g.textBaseline = 'middle'; g.lineWidth = 1;

  // 時間軸
  const gap = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 60000, 120000].find(s => s * k >= 70) || 300000;
  for (let t = Math.ceil(t0 / gap) * gap; t <= t1; t += gap) {
    const x = Math.round(X(t)) + 0.5;
    g.strokeStyle = line; g.beginPath(); g.moveTo(x, AXIS - 5); g.lineTo(x, h); g.stroke();
    g.fillStyle = mut; g.fillText(`${+(t / 1000).toFixed(2)}s`, x + 3, AXIS / 2);
  }

  g.save();
  g.beginPath(); g.rect(NAME, 0, w - NAME, h); g.clip();
  list.forEach((row, n) => {
    const top = AXIS + n * ROW + 3, bottom = top + ROW - 6, seg = segments(row);
    g.strokeStyle = row.led ? led : acc;
    g.lineWidth = 1.6;
    const first = find(seg, t0);
    if (row.bus) {
      for (let i = first; i < seg.length && seg[i][0] <= end; i++) {
        const a = Math.max(X(seg[i][0]), NAME - 8), b = X(i + 1 < seg.length ? Math.min(seg[i + 1][0], end) : end);
        if (b - a < 3) { g.fillStyle = acc; g.fillRect(a, top, Math.max(1, b - a), bottom - top); continue; }
        g.beginPath();
        g.moveTo(a, (top + bottom) / 2); g.lineTo(a + 3, top); g.lineTo(b - 3, top); g.lineTo(b, (top + bottom) / 2);
        g.lineTo(b - 3, bottom); g.lineTo(a + 3, bottom); g.closePath();
        g.fillStyle = sunk; g.fill(); g.stroke();
        const label = row.bus(seg[i][1]), left = Math.max(a, NAME) + 7, room = b - left - 5;
        g.fillStyle = ink;
        if (g.measureText(label).width <= room) g.fillText(label, left, (top + bottom) / 2 + 0.5);
        else if (g.measureText(label.split(' ')[0]).width <= room) g.fillText(label.split(' ')[0], left, (top + bottom) / 2 + 0.5);
      }
      return;
    }
    const y = v => (v ? top : bottom);
    g.beginPath();
    for (let i = first; i < seg.length && seg[i][0] <= end; i++) {
      const a = Math.max(X(seg[i][0]), NAME - 4), b = X(i + 1 < seg.length ? Math.min(seg[i + 1][0], end) : end);
      if (i === first) g.moveTo(a, y(seg[i][1])); else g.lineTo(a, y(seg[i][1]));
      g.lineTo(b, y(seg[i][1]));
      if (seg[i][1]) { g.globalAlpha = 0.18; g.fillStyle = g.strokeStyle; g.fillRect(a, top, b - a, bottom - top); g.globalAlpha = 1; }
    }
    g.stroke();
  });
  // 基準線與游標
  const vline = (ms, c, dash) => { g.strokeStyle = c; g.lineWidth = 1; g.setLineDash(dash); g.beginPath(); g.moveTo(X(ms), 0); g.lineTo(X(ms), h); g.stroke(); g.setLineDash([]); };
  if (mark !== null) vline(mark, acc, []);
  if (mouse !== null) vline(mouse, ink, [3, 3]);
  g.restore();

  // 名稱；有游標時後面加上該時間的值
  const at = mouse !== null ? mouse : rec.end;
  list.forEach((row, n) => {
    const y = AXIS + n * ROW + ROW / 2, seg = segments(row), v = seg.length ? seg[find(seg, at)][1] : 0;
    g.fillStyle = ink; g.fillText(row.name, 12, y);
    if (!row.bus) { g.fillStyle = mut; g.fillText(String(v), NAME - 16, y); }
  });

  const st = rec.tracks.state, c = rec.tracks.cnt;
  $('wave-info').textContent = [
    mouse !== null ? `游標 ${fmt(mouse)}` : `已錄 ${fmt(rec.end)}`,
    `S${st[find(st, at)][1]}`, `cnt = ${c[find(c, at)][1]}`,
    mark === null ? '' : mouse === null ? `基準線 ${fmt(mark)}` : `和基準線相差 ${fmt(Math.abs(mouse - mark))}`,
    rec.full ? '已錄滿 10 分鐘，重新上電可以重錄' : '',
  ].filter(Boolean).join('，');
  $('wave-follow').setAttribute('aria-pressed', String(follow));
}

/* ---------- 操作 ---------- */
const timeAt = e => Math.round(t0 + (e.clientX - cv.getBoundingClientRect().left - NAME) / k);
function zoom(f, x) {
  const px = x == null ? plot() / 2 : x, t = t0 + px / k;
  k = FSM.clamp(k * f, MIN, MAX);
  if (!follow) t0 = t - px / k;
  draw();
}
$('wave-in').onclick = () => zoom(1.6);
$('wave-out').onclick = () => zoom(1 / 1.6);
$('wave-fit').onclick = () => { if (!rec || !rec.end) return; k = FSM.clamp((plot() - 24) / rec.end, MIN, MAX); t0 = 0; follow = false; draw(); };
$('wave-follow').onclick = () => { follow = !follow; draw(); };
$('wave-all').onchange = draw;
$('wave-start').onclick = () => FSM.inspector.show('sim');

/* 一般滾輪留給上下捲動；Ctrl + 滾輪縮放 */
cv.addEventListener('wheel', e => {
  if (!e.ctrlKey && !e.metaKey) return;
  e.preventDefault();
  zoom(Math.exp(-e.deltaY * 0.002), e.clientX - cv.getBoundingClientRect().left - NAME);
}, { passive: false });
cv.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  drag = { x: e.clientX, t0, moved: false };
  cv.setPointerCapture(e.pointerId);
});
cv.addEventListener('pointermove', e => {
  if (drag && Math.abs(e.clientX - drag.x) > 3) drag.moved = true;
  if (drag && drag.moved) { follow = false; t0 = drag.t0 - (e.clientX - drag.x) / k; }
  const t = timeAt(e);
  mouse = t >= t0 && t <= rec.end ? t : null;
  draw();
});
cv.addEventListener('pointerup', e => {
  if (drag && !drag.moved) { const t = timeAt(e); mark = t >= t0 && t <= rec.end ? t : null; }
  drag = null;
  draw();
});
cv.addEventListener('pointercancel', () => { drag = null; });
cv.addEventListener('pointerleave', () => { mouse = null; draw(); });
cv.addEventListener('keydown', e => {
  const d = { ArrowLeft: -0.2, ArrowRight: 0.2 }[e.key];
  if (d) { e.preventDefault(); follow = false; t0 += d * plot() / k; draw(); }
  else if (e.key === '+' || e.key === '=') zoom(1.6);
  else if (e.key === '-') zoom(1 / 1.6);
});
new ResizeObserver(draw).observe(box);

FSM.wave = {
  draw,
  /* 換成另一段錄製（重新上電） */
  setRecording(r) { rec = r; mark = null; mouse = null; t0 = 0; follow = true; draw(); },
  setShown(v) { visible = v; $('wave-panel').hidden = !v; draw(); },
};
})(globalThis);
