/*
 * 組裝：輸出區、工具列、對話框、主題，最後啟動。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const { store, esc, $ } = FSM;

/* ---------- 提示訊息 ---------- */
let toastTimer;
FSM.toast = msg => {
  $('toast').textContent = msg;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3200);
};

/* ---------- 輸出 ---------- */
const OUT = {
  top: { file: 'top.v', gen: () => FSM.genTop(store.m) },
  app: { file: 'app.v', gen: () => FSM.genApp(store.m) },
  ucf: { file: 'top.ucf', gen: () => FSM.board.UCF },
  tb: { file: 'tb_top.v', gen: () => FSM.genTb(store.m, FSM.simpanel.recording()) },
  wave: { file: 'fsm.vcd', gen: () => FSM.genVcd(store.m, FSM.simpanel.recording()) },
};
let out = 'top';

const KEYWORDS = 'module|endmodule|initial|integer|task|endtask|while|input|output|wire|reg|parameter|localparam|always|posedge|negedge|or|begin|end|if|else|case|endcase|default|assign|genvar|generate|endgenerate|for|NET|LOC|IOSTANDARD';
const TOKEN = new RegExp(`(//.*|##.*)|(\\d*'[bdh][0-9a-fA-F_]+|\\b\\d+\\b)|\\b(${KEYWORDS})\\b`, 'g');
/* 先切詞再跳脫，使用者輸入的文字不會變成標籤 */
function highlight(src) {
  let html = '', at = 0;
  for (const t of src.matchAll(TOKEN)) {
    html += esc(src.slice(at, t.index)) + `<span class="${t[1] ? 'c' : t[2] ? 'n' : 'k'}">${esc(t[0])}</span>`;
    at = t.index + t[0].length;
  }
  return html + esc(src.slice(at));
}
function renderOutput() {
  const wave = out === 'wave';
  $('code').hidden = wave;
  document.querySelector('.app').classList.toggle('waving', wave);
  $('copy').hidden = wave;
  $('download').textContent = wave ? '下載 VCD' : '下載';
  if (!wave) $('code').innerHTML = highlight(OUT[out].gen());
  document.querySelectorAll('[data-out]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.out === out)));
  const w = FSM.analyse(store.m);
  $('checks').innerHTML = w.length
    ? `<p class="warn">檢查：有 ${w.length} 個地方要注意</p><ul>${w.map(x => `<li><button type="button" data-goto="${x.state}">${esc(x.text)}</button></li>`).join('')}</ul>`
    : '<p class="ok">檢查：沒有發現問題</p>';
}
document.querySelectorAll('[data-out]').forEach(b => { b.onclick = () => { out = b.dataset.out; renderOutput(); FSM.wave.setShown(out === 'wave'); $('code').scrollTop = 0; }; });
/* 錄到新的操作時更新 testbench；其他檔案不受模擬影響 */
FSM.output = { refresh() { if (out === 'tb') renderOutput(); } };
$('checks').onclick = e => {
  const b = e.target.closest('[data-goto]'); if (!b) return;
  const i = +b.dataset.goto;
  if (i < 0) FSM.inspector.show('global'); else store.select(i);
};

async function copy(text) {
  try { await navigator.clipboard.writeText(text); FSM.toast('已複製'); return; } catch (e) { /* file:// 或舊瀏覽器：改用下面的方法 */ }
  const t = document.createElement('textarea');
  t.value = text;
  (document.querySelector('dialog[open]') || document.body).append(t);
  t.select();
  const ok = document.execCommand('copy');
  t.remove();
  FSM.toast(ok ? '已複製' : '瀏覽器不允許複製，請改用下載');
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: type || 'text/plain' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('copy').onclick = () => copy(OUT[out].gen());
$('download').onclick = () => {
  const r = FSM.simpanel.recording();
  if (out === 'wave' && !(r && r.end)) { FSM.toast('還沒有波形，請先切到「模擬」分頁'); return; }
  download(OUT[out].file, OUT[out].gen());
};

/* ---------- 工具列 ---------- */
$('addst').onclick = () => FSM.canvas.addState();
$('undo').onclick = store.undo;
$('redo').onclick = store.redo;
document.addEventListener('keydown', e => {
  if (!(e.ctrlKey || e.metaKey) || document.querySelector('dialog[open]') || e.target.matches('input:not([type=checkbox]),textarea')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); store.redo(); }
});
$('theme').onclick = () => {
  const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('fsm-editor-theme', t); } catch (e) { /* 存不了就只在這次有效 */ }
  FSM.wave.draw();
};
$('itab-state').onclick = () => FSM.inspector.show('state');
$('itab-global').onclick = () => FSM.inspector.show('global');
$('itab-sim').onclick = () => FSM.inspector.show('sim');
$('prio').onclick = e => { if (e.target.closest('button')) FSM.inspector.show('global'); };

/* 分頁列：左右鍵切換 */
document.querySelectorAll('[role=tablist]').forEach(l => l.addEventListener('keydown', e => {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d) return;
  const t = [...l.querySelectorAll('[role=tab]')], n = t[(t.indexOf(document.activeElement) + d + t.length) % t.length];
  n.focus(); n.click();
}));

/* ---------- 對話框 ---------- */
[['open-examples', 'dlg-examples'], ['open-file', 'dlg-file'], ['open-help', 'dlg-help']].forEach(([b, d]) => {
  $(b).onclick = () => { $('jmsg').textContent = ''; $(d).showModal(); $(d).querySelector('.body').scrollTop = 0; };
  $(d).addEventListener('click', e => { if (e.target === $(d) || e.target.closest('[data-close]')) $(d).close(); });
});

function open(m, msg) {
  store.replace(m);
  FSM.inspector.show('state');
  FSM.canvas.fit();
  FSM.toast(msg);
}
$('ex-list').innerHTML = Object.keys(FSM.LEVELS).map(l => `<h3>${FSM.LEVELS[l]}</h3><div class="cards">${
  FSM.EXAMPLES.filter(e => e.level === l).map(e => `<button type="button" data-ex="${e.id}"><b>${esc(e.title)}</b><span>${esc(e.note)}</span><small>${e.learn.map(x => `<i>${esc(x)}</i>`).join('')}</small></button>`).join('')
}</div>`).join('') + '<h3>從頭開始</h3><div class="cards"><button type="button" data-ex="blank"><b>空白設計</b><span>只有一個起始狀態 S0。</span></button></div>';
$('ex-list').onclick = e => {
  const b = e.target.closest('[data-ex]'); if (!b) return;
  const ex = FSM.EXAMPLES.find(x => x.id === b.dataset.ex);
  $('dlg-examples').close();
  open(ex ? ex.m : FSM.design(), ex ? `已載入「${ex.title}」` : '已開新設計');
};

/* ---------- 存檔 ---------- */
const json = () => JSON.stringify(store.m, null, 2);
function importJson(text) {
  let m;
  try { m = FSM.normalize(JSON.parse(text)); }
  catch (e) { $('jmsg').textContent = `沒有載入：${e instanceof SyntaxError ? '這不是正確的 JSON' : e.message}。目前的設計沒有改變。`; return; }
  $('dlg-file').close();
  $('json').value = '';
  open(m, '已載入，按復原可以換回原本的設計');
}
$('jsave').onclick = () => download(`${(store.m.title || 'fsm').replace(/[\\/:*?"<>|\s]+/g, '_')}.json`, json(), 'application/json');
$('jcopy').onclick = () => copy(json());
$('jpick').onclick = () => $('jfile').click();
$('jfile').onchange = async e => { const f = e.target.files[0]; if (f) importJson(await f.text()); $('jfile').value = ''; };
$('jload').onclick = () => importJson($('json').value);

/* ---------- 啟動 ---------- */
store.on(reason => {
  if (reason === 'select') {
    FSM.inspector.show('state');
    FSM.canvas.draw();
    FSM.inspector.render();
    FSM.inspector.reveal();
    return;
  }
  FSM.canvas.draw();
  if (reason === 'model') FSM.inspector.render();
  FSM.simpanel.sync();
  renderOutput();
  $('title').textContent = store.m.title || '未命名設計';
  $('note').textContent = store.m.note;
  $('note').hidden = !store.m.note;
  $('undo').disabled = !store.canUndo();
  $('redo').disabled = !store.canRedo();
});
store.init();
FSM.canvas.fit();
})(globalThis);
