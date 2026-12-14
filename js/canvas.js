/*
 * 狀態圖畫布：SVG 繪製、拖曳、連線、平移縮放、鍵盤操作。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const { store, esc, $, ACTS, condShort, clamp } = FSM;

const NW = 176, NH = 84;            // 方塊大小
const cv = $('cv');
const view = { x: 0, y: 0, k: 1 };  // 畫面左上角的世界座標、縮放
let autoFit = true;                 // 使用者自己平移／縮放之後就不再自動置中
let drag = null;
let live = { state: -1, edge: null };   // 模擬中：目前的狀態、剛走過的跳轉

/* ---------- 幾何 ---------- */
const center = s => [s.x + NW / 2, s.y + NH / 2];
/* 從方塊內的 (px,py) 沿 (dx,dy) 走到方塊邊緣 */
function exit(s, px, py, dx, dy) {
  const [cx, cy] = center(s), pad = 3;
  const tx = dx ? ((dx > 0 ? NW / 2 + pad : -NW / 2 - pad) - (px - cx)) / dx : Infinity;
  const ty = dy ? ((dy > 0 ? NH / 2 + pad : -NH / 2 - pad) - (py - cy)) / dy : Infinity;
  let t = Math.min(tx, ty);
  // 右側中央是拉線用的圓點，多留一點距離，箭頭才不會被蓋住
  if (dx > 0 && t === tx && Math.abs(py + dy * t - cy) < 10) t += 8 / dx;
  return [px + dx * t, py + dy * t];
}
const textWidth = s => [...s].reduce((w, c) => w + (c.charCodeAt(0) > 0x2000 ? 13 : 7.4), 0);

/* 每一對 (from,to) 畫一條線，同一對的多條跳轉疊成多行標籤 */
function edges(m) {
  const map = new Map();
  m.states.forEach((s, i) => s.trans.forEach((t, j) => {
    const k = `${i}>${t.to}`;
    if (!map.has(k)) map.set(k, { a: i, b: t.to, rows: [] });
    const act = ACTS[t.act].short;
    let label = (s.trans.length > 1 ? `${j + 1}. ` : '') + condShort(t.cond) + (act ? `，${act}` : '');
    if (label.length > 40) label = label.slice(0, 39) + '…';
    map.get(k).rows.push({ j, label });
  }));
  const placed = [];
  const free = (x, y, e) => !placed.some(p => Math.abs(p.lx - x) < (p.w + e.w) / 2 + 4 && Math.abs(p.ly - y) < (p.h + e.h) / 2 + 4)
    && !m.states.some(s => Math.abs(s.x + NW / 2 - x) < (NW + e.w) / 2 && Math.abs(s.y + NH / 2 - y) < (NH + e.h) / 2);
  map.forEach(e => {
    const A = m.states[e.a], B = m.states[e.b];
    e.w = Math.max(...e.rows.map(r => textWidth(r.label))) + 16;
    e.h = e.rows.length * 19 + 5;
    if (e.a === e.b) {
      const x = A.x + NW / 2, y = A.y;
      e.d = `M${x - 26} ${y - 2} C${x - 46} ${y - 46} ${x + 46} ${y - 46} ${x + 26} ${y - 3}`;
      e.lx = x; e.ly = y - 36 - e.h / 2;
      placed.push(e);
      return;
    }
    const [ax, ay] = center(A), [bx, by] = center(B);
    const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len, both = map.has(`${e.b}>${e.a}`), off = both ? 16 : 0;
    const [sx, sy] = exit(A, ax + nx * off, ay + ny * off, dx, dy);
    const [ex, ey] = exit(B, bx + nx * off, by + ny * off, -dx, -dy);
    const bend = both ? 14 : 0;
    const qx = (sx + ex) / 2 + nx * bend, qy = (sy + ey) / 2 + ny * bend;
    e.d = `M${sx} ${sy} Q${qx} ${qy} ${ex} ${ey}`;
    // 雙向時把標籤往各自的外側推，避免疊在一起
    const push = both ? Math.abs(nx) * e.w / 2 + Math.abs(ny) * e.h / 2 - 6 : 0;
    // 標籤優先放在線的中點，會碰到別的標籤或方塊時沿著線移開
    const at = t => [(1 - t) ** 2 * sx + 2 * t * (1 - t) * qx + t * t * ex + nx * push, (1 - t) ** 2 * sy + 2 * t * (1 - t) * qy + t * t * ey + ny * push];
    [e.lx, e.ly] = [0.5, 0.4, 0.6, 0.3, 0.7, 0.22, 0.78].map(at).find(([x, y]) => free(x, y, e)) || at(0.5);
    placed.push(e);
  });
  return [...map.values()];
}

/* ---------- 繪製 ---------- */
function ledSvg(md, cx, cy) {
  const cls = md === 'off' ? '' : md === 'on' ? ' on' : ` blink ${md.replace(/^n/, '')}${md[0] === 'n' ? ' inv' : ''}`;
  return `<circle class="led${cls}" cx="${cx}" cy="${cy}" r="7"/>`;
}
function draw() {
  const m = store.m, focus = document.activeElement && document.activeElement.closest && document.activeElement.closest('#cv [data-node]');
  const focusId = focus ? focus.dataset.node : null;
  const es = edges(m);
  const marker = (id, cls) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="${cls}" d="M0 0L10 5L0 10z"/></marker>`;
  let h = `<defs>${marker('ah', 'ah')}${marker('ahs', 'ah sel')}<pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle class="grid-dot" cx="1" cy="1" r="1"/></pattern></defs>
    <rect class="bg" x="${view.x}" y="${view.y}" width="100%" height="100%" fill="url(#dots)" id="bg"/>`;
  es.forEach(e => { const on = e.a === store.sel; h += `<path class="edge${on ? ' sel' : ''}" d="${e.d}" marker-end="url(#${on ? 'ahs' : 'ah'})"/>`; });
  const s0 = m.states[0];
  h += `<path class="edge start" d="M${s0.x - 34} ${s0.y + NH / 2} H${s0.x - 4}" marker-end="url(#ah)"/><circle class="startdot" cx="${s0.x - 38}" cy="${s0.y + NH / 2}" r="5"/>`;
  m.states.forEach((s, i) => {
    const name = s.name || '未命名';
    h += `<g class="node${i === store.sel ? ' sel' : ''}" data-node="${i}" tabindex="0" role="button" aria-label="狀態 S${i} ${esc(name)}">
      <rect class="box" x="${s.x}" y="${s.y}" width="${NW}" height="${NH}" rx="8"/>
      <text class="sid" x="${s.x + 14}" y="${s.y + 30}">S${i}</text>
      <text class="snm${s.name ? '' : ' none'}" x="${s.x + (i > 9 ? 52 : 42)}" y="${s.y + 30}">${esc(name.length > 8 ? name.slice(0, 7) + '…' : name)}</text>
      ${s.led.map((md, b) => ledSvg(md, s.x + 22 + b * 24, s.y + 58)).join('')}
    </g>`;
  });
  es.forEach(e => {
    h += `<g class="elab${e.a === store.sel ? ' sel' : ''}"><rect class="pill" x="${e.lx - e.w / 2}" y="${e.ly - e.h / 2}" width="${e.w}" height="${e.h}" rx="5"/>${e.rows.map((r, n) =>
      `<text data-edge="${e.a}:${r.j}"${e.a === store.sel && r.j === store.tr ? ' class="hit"' : ''} x="${e.lx}" y="${e.ly - e.h / 2 + 17 + n * 19}" text-anchor="middle">${esc(r.label)}</text>`).join('')}</g>`;
  });
  m.states.forEach((s, i) => { h += `<g class="hd" data-hd="${i}"><circle class="area" cx="${s.x + NW}" cy="${s.y + NH / 2}" r="16"/><circle class="knob" cx="${s.x + NW}" cy="${s.y + NH / 2}" r="7"/><title>拖到另一個方塊：新增跳轉</title></g>`; });
  h += '<path id="tmp" class="edge sel" style="display:none" marker-end="url(#ahs)"/>';
  cv.innerHTML = h;
  if (focusId != null) focusNode(focusId);
  showLive();

  $('prio').innerHTML = m.priority.map((p, k) =>
    `<button type="button" data-prio="${k}">任何狀態：${esc(condShort(p.cond))} → S${p.target}${p.toggle ? `，再觸發回 S${p.back}` : ''}</button>`).join('');
}
function focusNode(i) { const el = cv.querySelector(`[data-node="${i}"]`); if (el) el.focus({ preventScroll: true }); }

/* state = -1 代表沒有在模擬；edge 是「狀態:第幾條」 */
function setLive(state, edge) { live = { state, edge }; showLive(); }
function showLive() {
  cv.classList.toggle('simming', live.state >= 0);
  cv.querySelectorAll('[data-node]').forEach(n => n.classList.toggle('live', +n.dataset.node === live.state));
  cv.querySelectorAll('[data-edge]').forEach(n => n.classList.toggle('took', n.dataset.edge === live.edge));
}

/* ---------- 視角 ---------- */
function applyView() {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  cv.setAttribute('viewBox', `${view.x} ${view.y} ${r.width / view.k} ${r.height / view.k}`);
  const bg = $('bg');
  if (bg) { bg.setAttribute('x', view.x); bg.setAttribute('y', view.y); }
  $('zoom').textContent = Math.round(view.k * 100) + '%';
}
function fit() {
  const r = cv.getBoundingClientRect();
  if (!r.width || !r.height) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const inc = (a, b, c, d) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  store.m.states.forEach((s, i) => inc(s.x - (i ? 0 : 44), s.y, s.x + NW + 12, s.y + NH));
  edges(store.m).forEach(e => inc(e.lx - e.w / 2, e.ly - e.h / 2, e.lx + e.w / 2, e.ly + e.h / 2));
  const top = $('prio').offsetHeight + 24, side = 24, bottom = 28;
  view.k = clamp(Math.min((r.width - side * 2) / (x1 - x0), (r.height - top - bottom) / (y1 - y0)), 0.25, 1.15);
  view.x = (x0 + x1) / 2 - r.width / 2 / view.k;
  view.y = (y0 + y1) / 2 - (top + (r.height - top - bottom) / 2) / view.k;
  autoFit = true;
  applyView();
}
function zoomAt(f, cx, cy) {
  const r = cv.getBoundingClientRect();
  const px = cx == null ? r.width / 2 : cx - r.left, py = cy == null ? r.height / 2 : cy - r.top;
  const k = clamp(view.k * f, 0.25, 2.5);
  view.x += px / view.k - px / k; view.y += py / view.k - py / k; view.k = k;
  autoFit = false;
  applyView();
}
function world(e) {
  const r = cv.getBoundingClientRect();
  return { x: view.x + (e.clientX - r.left) / view.k, y: view.y + (e.clientY - r.top) / view.k };
}

/* ---------- 修改 ---------- */
function addState(x, y) {
  const m = store.m, n = m.states.length;
  if (n >= FSM.MAX_STATES) { FSM.toast(`最多 ${FSM.MAX_STATES} 個狀態`); return; }
  if (x == null) {
    // 從畫面中央開始找一個不重疊的位置
    const r = cv.getBoundingClientRect();
    x = view.x + r.width / 2 / view.k - NW / 2; y = view.y + r.height / 2 / view.k - NH / 2;
    const hit = () => m.states.some(s => Math.abs(s.x - x) < NW + 12 && Math.abs(s.y - y) < NH + 12);
    for (let g = 0; hit() && g < 40; g++) { y += NH + 30; if (g % 5 === 4) { y -= 5 * (NH + 30); x += NW + 40; } }
  }
  m.states.push(FSM.newState({ x: Math.round(x), y: Math.round(y) }));
  store.sel = n; store.tr = -1;
  store.commit();
  if (autoFit) fit();
}
function removeSelected() {
  if (store.m.states.length < 2) { FSM.toast('至少要留一個狀態'); return; }
  const i = store.sel;
  FSM.removeState(store.m, i);
  store.sel = Math.max(0, i - 1); store.tr = -1;
  store.commit();
  FSM.toast(`已刪除 S${i}，編號已重排。可以按復原救回`);
}

/* ---------- 指標 ---------- */
cv.addEventListener('pointerdown', e => {
  if (e.button > 0) return;
  const hd = e.target.closest('[data-hd]'), nd = e.target.closest('[data-node]'), ed = e.target.closest('[data-edge]');
  const p = world(e);
  if (hd) drag = { mode: 'link', i: +hd.dataset.hd, sx: e.clientX, sy: e.clientY };
  else if (ed) { const [i, j] = ed.dataset.edge.split(':').map(Number); store.select(i, j); return; }
  else if (nd) {
    const i = +nd.dataset.node, s = store.m.states[i];
    drag = { mode: 'move', i, dx: p.x - s.x, dy: p.y - s.y, sx: e.clientX, sy: e.clientY, moved: false };
    store.select(i);
    focusNode(i);
  } else drag = { mode: 'pan', vx: view.x, vy: view.y, sx: e.clientX, sy: e.clientY };
  cv.setPointerCapture(e.pointerId);
  cv.classList.toggle('panning', drag.mode === 'pan');
  e.preventDefault();
});
cv.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = world(e), far = Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy);
  if (drag.mode === 'move') {
    if (!drag.moved && far < 4) return;
    drag.moved = true;
    const s = store.m.states[drag.i];
    s.x = Math.round((p.x - drag.dx) / 4) * 4; s.y = Math.round((p.y - drag.dy) / 4) * 4;
    draw();
  } else if (drag.mode === 'link') {
    if (far < 8) return;
    const s = store.m.states[drag.i], l = $('tmp');
    l.style.display = '';
    l.setAttribute('d', `M${s.x + NW} ${s.y + NH / 2} L${p.x} ${p.y}`);
    const j = nodeAt(p);
    cv.querySelectorAll('[data-node]').forEach(n => n.classList.toggle('drop', +n.dataset.node === j));
    drag.linked = true;
  } else {
    if (far > 3) autoFit = false;
    view.x = drag.vx - (e.clientX - drag.sx) / view.k; view.y = drag.vy - (e.clientY - drag.sy) / view.k;
    applyView();
  }
});
const nodeAt = p => store.m.states.findIndex(s => p.x >= s.x && p.x <= s.x + NW && p.y >= s.y && p.y <= s.y + NH);
cv.addEventListener('pointerup', e => {
  const d = drag; drag = null;
  cv.classList.remove('panning');
  if (!d) return;
  if (d.mode === 'move' && d.moved) store.commit();
  if (d.mode === 'link') {
    const j = d.linked ? nodeAt(world(e)) : -1;
    if (j < 0) { draw(); if (!d.linked) FSM.toast('按住圓點，拖到另一個方塊再放開'); return; }
    const trans = store.m.states[d.i].trans;
    trans.push({ cond: [{ k: 'pbp', i: 0 }], to: j, act: 'none' });
    store.sel = d.i; store.tr = trans.length - 1;
    store.commit();
  }
});
cv.addEventListener('pointercancel', () => {
  if (drag && drag.mode === 'move' && drag.moved) store.commit(); else draw();
  drag = null; cv.classList.remove('panning');
});
cv.addEventListener('dblclick', e => {
  if (e.target.closest('[data-node],[data-edge],[data-hd]')) return;
  const p = world(e); addState(p.x - NW / 2, p.y - NH / 2);
});
cv.addEventListener('wheel', e => {
  e.preventDefault();
  zoomAt(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015)), e.clientX, e.clientY);
}, { passive: false });

/* ---------- 鍵盤 ---------- */
cv.addEventListener('keydown', e => {
  const nd = e.target.closest('[data-node]'); if (!nd) return;
  const i = +nd.dataset.node, s = store.m.states[i];
  const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
  if (step) { e.preventDefault(); s.x += step[0]; s.y += step[1]; store.commit(); }
  else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); store.select(i); }
  else if (e.key === 'Delete') { e.preventDefault(); store.sel = i; removeSelected(); focusNode(store.sel); }
});

// 瀏覽器可能在 store.init() 之前就先排版，這時還沒有設計可以畫
new ResizeObserver(() => { if (!store.m) return; if (autoFit) fit(); else applyView(); }).observe(cv);
$('zin').onclick = () => zoomAt(1.2);
$('zout').onclick = () => zoomAt(1 / 1.2);
$('zfit').onclick = fit;

FSM.canvas = { draw, fit, addState, removeSelected, setLive };
})(globalThis);
