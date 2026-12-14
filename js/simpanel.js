/*
 * 模擬面板：畫面上的 SP601（LED、按鈕、開關），用 simulator.js 執行目前的設計。
 * 切到「模擬」分頁就開始跑，離開就暫停；設計的行為改變時重新上電。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const { store, esc, $, condShort } = FSM;

const LOG_MAX = 30;
const MAX_FRAME = 100;              // 分頁卡住之後不要一次補跑太久（ms）

let sim = null, sig = '';
let shown = false, running = true;
let pb = 0, sw = 0;
let raf = 0, last = 0, debt = 0;             // 上一個畫面的時間、還沒跑的模擬時間（ms）
let log = [];
let rec = null;                     // 波形錄製（testbench.js）

const range = [0, 1, 2, 3];
$('sim-leds').innerHTML = range.map(i => `<span class="bulb" data-bulb="${i}"><i></i>LED${i}</span>`).join('');
$('sim-pbs').innerHTML = range.map(i => `<button type="button" class="push" data-pb="${i}" aria-pressed="false">PB${i}<small></small></button>`).join('');
$('sim-sws').innerHTML = range.map(i => `<button type="button" class="slide" role="switch" aria-checked="false" data-sw="${i}"><i></i><span>SW${i}<small></small></span></button>`).join('');
const bulbs = range.map(i => document.querySelector(`[data-bulb="${i}"]`));

/* 只有影響行為的欄位改變才需要重新上電；移動方塊、改名字不用 */
const signature = m => JSON.stringify([m.reset, m.cntBits, m.cntShow, m.blink, m.flags, m.priority.map(p => [p.cond, p.target, p.toggle, p.back]), m.states.map(s => [s.led, s.trans])]);

function powerOn() {
  sim = FSM.createSim(store.m);
  sig = signature(store.m);
  debt = 0; log = [];
  rec = FSM.createRecorder();
  rec.add(0, FSM.sample(sim, 0, sw));
  FSM.wave.setRecording(rec);
  FSM.output.refresh();
  FSM.canvas.setLive(shown ? 0 : -1, null);
  renderLog();
  show();
}

function why(e) {
  if (e.via.kind === 'reset') return 'reset';
  if (e.via.kind === 'priority') return `優先條件 ${e.via.index + 1}：${condShort(store.m.priority[e.via.index].cond)}`;
  return `第 ${e.via.index + 1} 條：${condShort(store.m.states[e.from].trans[e.via.index].cond)}`;
}
function advance() {
  const events = sim.step(pb, sw);
  rec.add(sim.ms, FSM.sample(sim, pb, sw));
  if (!events.length) return;
  const e = events[events.length - 1];
  FSM.canvas.setLive(sim.regs.state, e.via.kind === 'trans' ? `${e.from}:${e.via.index}` : null);
  if (sim.busy) return;             // 每個 clock 都在跳，逐筆記錄沒有意義
  log = events.map(x => ({ ms: x.ms, from: x.from, to: x.to, why: why(x) })).reverse().concat(log).slice(0, LOG_MAX);
  renderLog();
}
function renderLog() {
  $('sim-log').innerHTML = log.length
    ? log.map(l => `<li><time>${(l.ms / 1000).toFixed(2)}s</time><b>S${l.from} → S${l.to}</b><span>${esc(l.why)}</span></li>`).join('')
    : '<li class="none">還沒有跳轉。按下按鈕或撥動開關試試。</li>';
}

/* 每個畫面都會呼叫，只更新文字和屬性，不重建元素 */
const put = (el, v) => { if (el.textContent !== v) el.textContent = v; };
function show() {
  const m = store.m, r = sim.regs;
  put($('sim-state'), `S${r.state} ${m.states[r.state].name}`.trim());
  put($('sim-t'), `${(r.t / 100).toFixed(2)} 秒`);
  put($('sim-cnt'), `${r.cnt}（${r.cnt.toString(2).padStart(m.cntBits, '0')}）`);
  put($('sim-flags'), `r0 = ${r.r[0]}，r1 = ${r.r[1]}`);
  $('sim-busy').hidden = !sim.busy;
  sim.leds(sim.blink()).forEach((v, i) => bulbs[i].classList.toggle('on', v === 1));
}
function showInputs() {
  range.forEach(i => {
    const p = document.querySelector(`[data-pb="${i}"]`), s = document.querySelector(`[data-sw="${i}"]`);
    p.setAttribute('aria-pressed', String(!!(pb >> i & 1)));
    s.setAttribute('aria-checked', String(!!(sw >> i & 1)));
    put(p.querySelector('small'), store.m.reset === 'pb' + i ? 'reset' : '');
    put(s.querySelector('small'), store.m.reset === 'sw' + i ? 'reset' : '');
  });
}
function showRun() {
  $('sim-run').textContent = running ? '暫停' : '繼續';
  $('sim-step').disabled = running;
}

function frame(now) {
  if (running) {
    debt += Math.min(now - last, MAX_FRAME) * Number($('sim-speed').value);
    for (; debt >= 10; debt -= 10) advance();
    show();
    FSM.wave.draw();
  }
  last = now;
  raf = requestAnimationFrame(frame);
}

/* 輸入一改變就先跑一步，再快的點擊也不會漏掉 */
function input(npb, nsw) {
  if (npb === pb && nsw === sw) return;
  pb = npb; sw = nsw;
  advance(); show(); showInputs();
  FSM.wave.draw(); FSM.output.refresh();
}
const press = (i, down) => input(down ? pb | 1 << i : pb & ~(1 << i), sw);
const flip = i => input(pb, sw ^ 1 << i);

$('sim-pbs').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-pb]'); if (!b || e.button > 0) return;
  b.setPointerCapture(e.pointerId);
  press(+b.dataset.pb, true);
});
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => $('sim-pbs').addEventListener(t, e => {
  const b = e.target.closest('[data-pb]'); if (b) press(+b.dataset.pb, false);
}));
$('sim-pbs').addEventListener('contextmenu', e => e.preventDefault());   // 觸控長按不要跳出選單
$('sim-sws').addEventListener('click', e => { const b = e.target.closest('[data-sw]'); if (b) flip(+b.dataset.sw); });

/* 鍵盤：1~4 = PB0~PB3，5~8 = SW0~SW3；焦點在按鈕上時也可以用空白鍵或 Enter */
function keyTarget(e) {
  if (!shown || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return -1;
  if (e.target.matches('input,textarea,select')) return -1;
  if (/^[1-8]$/.test(e.key)) return +e.key - 1;
  const b = e.target.closest && e.target.closest('[data-pb]');
  return b && (e.key === ' ' || e.key === 'Enter') ? +b.dataset.pb : -1;
}
document.addEventListener('keydown', e => {
  const i = keyTarget(e); if (i < 0) return;
  e.preventDefault();
  if (e.repeat) return;
  if (i < 4) press(i, true); else flip(i - 4);
});
document.addEventListener('keyup', e => { const i = keyTarget(e); if (i >= 0 && i < 4) { e.preventDefault(); press(i, false); } });
root.addEventListener('blur', () => { if (sim && pb) input(0, sw); });   // 切到別的視窗時放開全部按鈕

$('sim-run').onclick = () => { running = !running; showRun(); FSM.output.refresh(); };
$('sim-step').onclick = () => { advance(); show(); FSM.wave.draw(); };
$('sim-power').onclick = powerOn;

FSM.simpanel = {
  recording: () => rec,
  /* 進入或離開「模擬」分頁 */
  setShown(v) {
    if (v === shown) return;
    shown = v;
    cancelAnimationFrame(raf);
    if (!v) { pb = 0; FSM.canvas.setLive(-1, null); return; }
    if (!sim) powerOn(); else FSM.canvas.setLive(sim.regs.state, null);
    show(); showInputs(); showRun();
    last = performance.now();
    raf = requestAnimationFrame(frame);
  },
  /* 設計改變 */
  sync() {
    if (!sim) return;
    if (signature(store.m) !== sig) powerOn();
    else { show(); FSM.wave.draw(); }
    showInputs();
  },
};
})(globalThis);
