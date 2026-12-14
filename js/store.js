/*
 * 編輯狀態：目前的設計、選取、復原／重做、瀏覽器存檔。
 * 畫面模組改完 FSM.store.m 之後呼叫 commit()，再由訂閱者重畫。
 */
(function (root) {
'use strict';
const FSM = root.FSM;
const KEY = 'fsm-editor-v1';
const LIMIT = 100;

const listeners = [];
let last = '';          // 上一次 commit 的 JSON
let lastKey = null;     // 連續輸入同一個欄位時合併成一筆復原
let undo = [], redo = [];

const store = {
  m: null,
  sel: 0,               // 選取的狀態
  tr: -1,               // 標示的跳轉（-1 = 沒有）

  /* reason：'model' 全部重畫；'typing' 正在打字，不要重建設定面板；'select' 只有選取改變 */
  on(fn) { listeners.push(fn); },
  emit(reason) { listeners.forEach(fn => fn(reason)); },

  init() {
    let m = null;
    try { const s = localStorage.getItem(KEY); if (s) m = FSM.normalize(JSON.parse(s)); } catch (e) { /* 沒有存檔或存檔壞了：用範例開始 */ }
    store.m = m || FSM.clone(FSM.EXAMPLES.find(e => e.id === 'two_way_traffic').m);
    last = JSON.stringify(store.m);
    store.emit('model');
  },

  /* 記錄一次修改。typingKey 有值代表正在輸入該欄位 */
  commit(typingKey) {
    const cur = JSON.stringify(store.m);
    if (cur !== last) {
      if (!typingKey || typingKey !== lastKey) { undo.push(last); if (undo.length > LIMIT) undo.shift(); }
      redo = [];
      last = cur;
      persist();
    }
    lastKey = typingKey || null;
    store.emit(typingKey ? 'typing' : 'model');
  },
  endTyping() { lastKey = null; },

  select(i, tr) { store.sel = i; store.tr = tr == null ? -1 : tr; store.emit('select'); },

  /* 換成另一份設計（範例、匯入），可以復原 */
  replace(m) { store.m = FSM.normalize(m); store.sel = 0; store.tr = -1; store.commit(); },

  canUndo: () => undo.length > 0,
  canRedo: () => redo.length > 0,
  undo() { travel(undo, redo); },
  redo() { travel(redo, undo); },
};

function travel(from, to) {
  if (!from.length) return;
  to.push(last);
  last = from.pop();
  lastKey = null;
  store.m = JSON.parse(last);
  store.sel = Math.min(store.sel, store.m.states.length - 1);
  store.tr = -1;
  persist();
  store.emit('model');
}
function persist() { try { localStorage.setItem(KEY, last); } catch (e) { /* 無痕模式等情況存不了，仍可正常編輯 */ } }

FSM.store = store;
FSM.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
FSM.$ = id => document.getElementById(id);
})(globalThis);
