/*
 * 模擬器：在瀏覽器裡執行設計，不碰 DOM。
 *
 * clock() 逐一對應 verilog.js 產生的 module app：同樣的暫存器、同樣的更新順序。
 * 改了其中一邊，另一邊也要改；npm run sim 會用隨機設計逐拍比對兩者。
 *
 * step() 是給畫面用的：一次前進 10 ms。真正的板子在 10 ms 裡有 27 萬個 clock，
 * 但除了按鍵和 tick 之外電路很快就會穩定，所以只需要跑到穩定為止。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};
const { CNT_SHOW, clamp, cntMax, ticks } = FSM;

const SETTLE = 64;      // 超過這麼多 clock 還在變，就當成停不下來
const bit = (v, i) => (v >> i) & 1;

const COMPARE = {
  '==': (a, b) => a === b, '!=': (a, b) => a !== b, '<': (a, b) => a < b,
  '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b,
};

function createSim(m) {
  const max = cntMax(m);
  const s = { state: 0, t: 0, cnt: 0, r: [0, 0], pbD: 0, swD: 0 };   // 暫存器
  let pbPrev = 0, swPrev = 0;

  /* in：{ pb, pbP, sw, swP, tick, por }，前四個是 4 位元整數 */
  function term(c, x) {
    switch (c.k) {
      case 'pbp': return bit(x.pbP, c.i) === 1;
      case 'npbp': return bit(x.pbP, c.i) === 0;
      case 'pb': return bit(x.pb, c.i) === 1;
      case 'npb': return bit(x.pb, c.i) === 0;
      case 'pbr': return bit(x.pbR, c.i) === 1;
      case 'sw': return bit(x.sw, c.i) === 1;
      case 'nsw': return bit(x.sw, c.i) === 0;
      case 'swp': return bit(x.swP, c.i) === 1;
      case 'swn': return bit(x.swN, c.i) === 1;
      case 't': return s.t >= ticks(c.sec);
      case 'cnt': return COMPARE[c.op](s.cnt, clamp(c.v, 0, max));
      case 'flag': return s.r[c.i] === 1;
      case 'nflag': return s.r[c.i] === 0;
      default: throw new Error(`模擬器不認得條件 ${c.k}`);
    }
  }

  /* 前進一個 clock。回傳發生的跳轉，沒有就是 null */
  function clock(input) {
    const x = Object.assign({ pbR: s.pbD & ~input.pb & 15, swN: s.swD & ~input.sw & 15 }, input);
    const all = cond => cond.every(c => term(c, x));
    const pin = Number(m.reset[2]);
    const rst = x.por || bit(m.reset[0] === 'p' ? x.pb : x.sw, pin) === 1;
    const from = s.state;
    let next = from, act = 'none', via = null;

    const k = m.priority.findIndex(p => all(p.cond));
    if (k >= 0) {
      const p = m.priority[k];
      next = p.toggle && from === p.target ? p.back : p.target;
      via = { kind: 'priority', index: k };
    } else {
      const j = m.states[from].trans.findIndex(t => all(t.cond));
      if (j >= 0) {
        next = m.states[from].trans[j].to;
        act = m.states[from].trans[j].act;
        via = { kind: 'trans', index: j };
      }
    }
    const restart = via !== null && via.kind === 'trans' && next === from;

    s.pbD = x.pb; s.swD = x.sw;
    if (rst) {
      const changed = from !== 0 || s.cnt !== 0;
      Object.assign(s, { state: 0, t: 0, cnt: 0, r: [0, 0] });
      return changed ? { from, to: 0, via: { kind: 'reset' } } : null;
    }
    const r = m.flags.map((f, n) => {
      if (f.clear >= 0 && next === f.clear && from !== f.clear) return 0;   // 同時設定和清除時，清除優先
      return f.set.some(c => term(c, x)) ? 1 : s.r[n];
    });
    if (next !== from || restart) s.t = 0;
    else if (x.tick && s.t !== 0xFFFF) s.t++;
    if (act === 'inc') s.cnt = (s.cnt + 1) & max;
    else if (act === 'dec') s.cnt = (s.cnt - 1) & max;
    else if (act === 'clr') s.cnt = 0;
    s.r = r;
    s.state = next;
    return next !== from || restart ? { from, to: next, via } : null;
  }

  /* 四顆 LED 現在的電位；blink = { slow, mid, fast } 各是 0 或 1 */
  function leds(blink) {
    const out = [0, 0, 0, 0];
    const show = { none: [], led10: [0, 1], led20: [0, 1, 2], led30: [0, 1, 2, 3], led32: [2, 3] }[m.cntShow];
    show.forEach((led, n) => { out[led] = bit(s.cnt, n); });
    m.states[s.state].led.forEach((md, b) => {
      if (md === 'on') out[b] = 1;
      else if (md !== 'off') out[b] = md[0] === 'n' ? 1 - blink[md.slice(1)] : blink[md];
    });
    return out;
  }

  const sim = {
    regs: s, clock, leds,
    ms: 0,            // 上電後經過的時間
    busy: false,      // 上一步停不下來：在每個 clock 都跳轉或計數

    /* 前進 10 ms。pb、sw 是去彈跳後的 4 位元輸入。回傳這段時間內的跳轉 */
    step(pb, sw) {
      const events = [];
      const run = (pulses, tick) => {
        const e = clock({ pb, sw, pbP: pulses ? pb & ~pbPrev : 0, swP: pulses ? sw & ~swPrev : 0, tick, por: false });
        if (e) events.push(Object.assign({ ms: sim.ms }, e));
      };
      const settle = () => {
        for (let n = 0; n < SETTLE; n++) {
          const before = JSON.stringify(s);
          run(false, false);
          if (JSON.stringify(s) === before) return;
        }
        sim.busy = true;
      };
      sim.busy = false;
      sim.ms += 10;
      if (pb !== pbPrev || sw !== swPrev) { run(true, false); pbPrev = pb; swPrev = sw; settle(); }
      run(false, true);
      settle();
      return events;
    },
    blink() {
      const q = k => Math.floor(sim.ms / m.blink[k]) & 1;
      return { slow: q('slow'), mid: q('mid'), fast: q('fast') };
    },
  };
  return sim;
}

Object.assign(FSM, { createSim });
})(globalThis);
