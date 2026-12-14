/*
 * 右側設定面板：「狀態」與「全域」分頁，並負責切換到「模擬」分頁（simpanel.js）。
 * 每個控制項用 data-* 標明它改的是模型的哪個欄位，事件統一在最下面處理。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const { store, esc, $, KINDS, FLAG_KINDS, CNT_OPS, LEDMODES, ACTS, CNT_SHOW, RESETS, MAX_SEC, num, clamp } = FSM;

const box = $('insp');
let tab = 'state';

const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;
const stateOpts = cur => store.m.states.map((s, i) => opt(i, `S${i} ${s.name}`.trim(), cur)).join('');

function kindOpts(cur, allow) {
  const groups = {};
  Object.keys(KINDS).forEach(k => { if (!allow || allow.includes(k)) (groups[KINDS[k].group] = groups[KINDS[k].group] || []).push(k); });
  return Object.keys(groups).map(g => `<optgroup label="${g}">${groups[g].map(k => opt(k, (KINDS[k].pre && KINDS[k].pre !== 'r' ? KINDS[k].pre + ' ' : '') + KINDS[k].label, cur)).join('')}</optgroup>`).join('');
}

/* scope：t:<跳轉> / p:<優先條件> / f:<旗標> */
function listOf(scope) {
  const [t, n] = scope.split(':');
  return t === 't' ? store.m.states[store.sel].trans[+n].cond : t === 'p' ? store.m.priority[+n].cond : store.m.flags[+n].set;
}
function condRow(c, scope, ci, allow) {
  const k = KINDS[c.k], at = `data-sc="${scope}" data-ci="${ci}"`;
  let p = '';
  if (k.idx) p = `<select ${at} data-f="i" aria-label="編號">${Array.from({ length: k.idx }, (_, n) => opt(n, k.pre + n, c.i)).join('')}</select>`;
  else if (c.k === 't') p = `<input type="number" step="0.1" min="0" max="${MAX_SEC}" value="${c.sec}" ${at} data-f="sec" aria-label="秒數">`;
  else p = `<select ${at} data-f="op" aria-label="比較">${CNT_OPS.map(o => opt(o, o, c.op)).join('')}</select><input type="number" min="0" max="15" value="${c.v}" ${at} data-f="v" aria-label="數值">`;
  return `<div class="cond"><select class="kind" ${at} data-f="k" aria-label="條件種類">${kindOpts(c.k, allow)}</select>${p}<button type="button" class="icon" data-delc ${at} aria-label="刪除條件" title="刪除條件">×</button></div>`;
}
function condList(arr, scope, joiner, empty, allow) {
  return (arr.length ? arr.map((c, ci) => condRow(c, scope, ci, allow)).join(`<div class="join">${joiner}</div>`) : `<p class="hint">${empty}</p>`)
    + `<button type="button" class="link" data-addc="${scope}">＋ 加條件</button>`;
}

function stateTab() {
  const m = store.m, i = store.sel, s = m.states[i];
  return `
    <div class="row"><label class="field grow">編輯中的狀態<select data-pick>${stateOpts(i)}</select></label>
      <label class="field grow">名稱<input data-name maxlength="20" value="${esc(s.name)}" placeholder="例：等待"></label></div>
    <h3>LED</h3>
    <div class="leds">${s.led.map((md, b) => `<label class="field"><span><i class="lamp${md === 'off' ? '' : ' on'}"></i>LED${b}</span><select data-led="${b}">${LEDMODES.map(x => opt(x.id, x.label, md)).join('')}</select></label>`).join('')}</div>
    <h3>離開條件</h3>
    <p class="hint">由上往下檢查，先成立的先走。同一條裡的條件要全部成立。</p>
    ${s.trans.map((t, j) => `<section class="card${j === store.tr ? ' hit' : ''}" data-card="${j}">
      <header><b>第 ${j + 1} 條</b><span>
        <button type="button" class="icon" data-up="${j}" aria-label="第 ${j + 1} 條上移" title="上移"${j ? '' : ' disabled'}>↑</button>
        <button type="button" class="icon" data-dn="${j}" aria-label="第 ${j + 1} 條下移" title="下移"${j < s.trans.length - 1 ? '' : ' disabled'}>↓</button>
        <button type="button" class="icon" data-deltr="${j}" aria-label="刪除第 ${j + 1} 條" title="刪除這條">×</button></span></header>
      ${condList(t.cond, 't:' + j, '且', '沒有條件，一進來就直接跳。')}
      <div class="row"><label class="field grow">跳到<select data-to="${j}">${stateOpts(t.to)}</select></label>
        <label class="field">同時<select data-act="${j}">${Object.keys(ACTS).map(a => opt(a, ACTS[a].label, t.act)).join('')}</select></label></div>
    </section>`).join('')}
    <div class="row"><button type="button" data-addtr>＋ 新增跳轉</button>
      ${m.states.length > 1 ? `<button type="button" class="danger" data-delst>刪除 S${i}</button>` : ''}</div>`;
}

function globalTab() {
  const m = store.m;
  const blink = (k, l) => `<label class="field">${l}<input type="number" min="10" max="60000" step="5" value="${m.blink[k]}" data-blink="${k}"></label>`;
  return `
    <label class="field">設計名稱<input data-title maxlength="60" value="${esc(m.title)}" placeholder="未命名設計"></label>
    <label class="field">操作說明<textarea data-note maxlength="400" rows="3" placeholder="在板子上怎麼操作、會看到什麼">${esc(m.note)}</textarea></label>
    <label class="field">reset<select data-reset>${RESETS.map(r => opt(r, r.toUpperCase() + (r[0] === 'p' ? '（按住）' : '（ON）'), m.reset)).join('')}</select></label>
    <h3>優先條件</h3>
    <p class="hint">不管在哪個狀態，成立就立刻跳過去。適合緊急停止、系統開關。</p>
    ${m.priority.map((p, k) => `<section class="card"><header><b>優先條件 ${k + 1}</b><button type="button" class="icon" data-delp="${k}" aria-label="刪除優先條件 ${k + 1}" title="刪除">×</button></header>
      ${condList(p.cond, 'p:' + k, '且', '沒有條件會一直成立，請至少加一個。')}
      <label class="field">跳到<select data-pto="${k}">${stateOpts(p.target)}</select></label>
      <label class="check"><input type="checkbox" data-ptg="${k}"${p.toggle ? ' checked' : ''}> 已經在那裡時，再觸發一次就回到</label>
      ${p.toggle ? `<select data-pbk="${k}" aria-label="再觸發時回到">${stateOpts(p.back)}</select>` : ''}
      <label class="field">程式註解<input data-pnote="${k}" maxlength="80" value="${esc(p.note)}" placeholder="例：PB2 緊急"></label>
    </section>`).join('')}
    <button type="button" data-addp>＋ 新增優先條件</button>
    <h3>旗標</h3>
    <p class="hint">先記住「有人按過」，等進入指定狀態才清掉。條件裡用「旗標已設」判斷。</p>
    ${m.flags.map((f, k) => `<section class="card"><header><b>r${k}</b></header>
      ${condList(f.set, 'f:' + k, '或', '沒有使用。加一個條件來設定這個旗標。', FLAG_KINDS)}
      <label class="field">進入這個狀態時清除<select data-fcl="${k}">${opt(-1, '不清除', f.clear)}${stateOpts(f.clear)}</select></label>
    </section>`).join('')}
    <h3>計數器 cnt</h3>
    <p class="hint">在跳轉的「同時」欄位選 +1、−1 或歸 0。</p>
    <div class="row"><label class="field grow">位元數<select data-cb>${[1, 2, 3, 4].map(n => opt(n, `${n} 位元（0~${(1 << n) - 1}）`, m.cntBits)).join('')}</select></label>
      <label class="field grow">顯示在<select data-cs>${Object.keys(CNT_SHOW).map(k => opt(k, CNT_SHOW[k].label, m.cntShow)).join('')}</select></label></div>
    <h3>閃爍速度</h3>
    <p class="hint">多久切換一次（ms）。週期 1 秒 = 亮 500、滅 500，填 500。</p>
    <div class="row three">${blink('slow', '慢閃')}${blink('mid', '中閃')}${blink('fast', '快閃')}</div>`;
}

/* 重建面板後把鍵盤焦點放回同一個控制項 */
function focusSelector(el) {
  const d = [...el.attributes].filter(a => a.name.startsWith('data-'));
  return d.length ? el.tagName + d.map(a => `[${a.name}="${a.value}"]`).join('') : null;
}
function render() {
  const a = box.contains(document.activeElement) ? focusSelector(document.activeElement) : null;
  $('sim').hidden = tab !== 'sim';
  box.hidden = tab === 'sim';
  if (tab !== 'sim') {
    box.innerHTML = tab === 'state' ? stateTab() : globalTab();
    box.setAttribute('aria-labelledby', 'itab-' + tab);
  }
  ['state', 'global', 'sim'].forEach(t => $('itab-' + t).setAttribute('aria-selected', String(t === tab)));
  if (a) { const el = box.querySelector(a); if (el) el.focus({ preventScroll: true }); }
}
function show(t) {
  if (tab === t) return;
  tab = t;
  render();
  box.scrollTop = 0;
  FSM.simpanel.setShown(t === 'sim');
}
/* 把標示中的跳轉捲進可見範圍 */
function reveal() { const c = box.querySelector('.card.hit'); if (c) c.scrollIntoView({ block: 'nearest' }); }

/* ---------- 事件 ---------- */
const state = () => store.m.states[store.sel];

box.addEventListener('input', e => {
  const el = e.target, d = el.dataset, m = store.m;
  if ('name' in d) state().name = el.value;
  else if ('title' in d) m.title = el.value;
  else if ('note' in d) m.note = el.value;
  else if (d.pnote) m.priority[+d.pnote].note = el.value;
  else if (d.blink) m.blink[d.blink] = clamp(Math.round(num(el.value, 10)), 10, 60000);
  else if (d.sc && el.type === 'number') listOf(d.sc)[+d.ci][d.f] = Math.max(0, d.f === 'v' ? Math.round(num(el.value, 0)) : num(el.value, 0));
  else return;
  store.commit(focusSelector(el));
});
box.addEventListener('focusout', () => store.endTyping());

box.addEventListener('change', e => {
  const el = e.target, d = el.dataset, m = store.m, v = el.value;
  if ('pick' in d) { store.select(+v); return; }
  if (el.type === 'number') { render(); return; }     // 顯示實際採用的數值
  if (d.led) state().led[+d.led] = v;
  else if (d.sc && d.f === 'k') listOf(d.sc)[+d.ci] = v === 't' ? { k: v, sec: 1 } : v === 'cnt' ? { k: v, op: '==', v: 0 } : { k: v, i: Math.min(listOf(d.sc)[+d.ci].i || 0, KINDS[v].idx - 1) };
  else if (d.sc) listOf(d.sc)[+d.ci][d.f] = d.f === 'i' ? +v : v;
  else if (d.to) state().trans[+d.to].to = +v;
  else if (d.act) state().trans[+d.act].act = v;
  else if (d.pto) m.priority[+d.pto].target = +v;
  else if (d.ptg) m.priority[+d.ptg].toggle = el.checked;
  else if (d.pbk) m.priority[+d.pbk].back = +v;
  else if (d.fcl) m.flags[+d.fcl].clear = +v;
  else if ('reset' in d) m.reset = v;
  else if ('cb' in d) m.cntBits = +v;
  else if ('cs' in d) m.cntShow = v;
  else return;
  store.commit();
});

box.addEventListener('click', e => {
  const el = e.target.closest('button'); if (!el) return;
  const d = el.dataset, m = store.m, tr = state().trans;
  const swap = (a, b) => { [tr[a], tr[b]] = [tr[b], tr[a]]; store.tr = b; };
  if ('delst' in d) { FSM.canvas.removeSelected(); return; }
  if (d.addc) listOf(d.addc).push({ k: 'pbp', i: 0 });
  else if ('delc' in d) listOf(d.sc).splice(+d.ci, 1);
  else if (d.up) swap(+d.up, +d.up - 1);
  else if (d.dn) swap(+d.dn, +d.dn + 1);
  else if (d.deltr) { tr.splice(+d.deltr, 1); store.tr = -1; }
  else if (d.delp) m.priority.splice(+d.delp, 1);
  else if ('addtr' in d) {
    tr.push({ cond: [{ k: 'pbp', i: 0 }], to: store.sel ? 0 : Math.min(1, m.states.length - 1), act: 'none' });
    store.tr = tr.length - 1;
  }
  else if ('addp' in d) m.priority.push({ cond: [{ k: 'pbp', i: 2 }], target: m.states.length - 1, toggle: false, back: 0, note: '' });
  else return;
  store.commit();
  if ('addtr' in d) reveal();
});

FSM.inspector = { render, show, reveal };
})(globalThis);
