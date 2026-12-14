/*
 * 內建範例。新增範例只要在 LIST 加一筆，測試會自動檢查它（見 CONTRIBUTING.md）。
 *   level：basic 入門 / apply 應用 / adv 進階
 *   learn：這個範例示範的功能
 *   note ：在板子上怎麼操作、會看到什麼
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};

const P = (k, i) => ({ k, i });
const T = sec => ({ k: 't', sec });
const C = (op, v) => ({ k: 'cnt', op, v });
const go = (to, cond, act) => ({ cond: cond || [], to, act: act || 'none' });
const st = (name, x, y, led, trans) => ({ name, x, y, led: led.split(' '), trans: trans || [] });
const OFF = 'off off off off';

const LIST = [
  {
    id: 'led_toggle', level: 'basic', title: '按一下開燈，再按一下關燈', learn: ['按下瞬間'],
    note: '按 PB0：LED0 亮；再按一次：LED0 滅。PB3 是 reset。最小的 FSM，適合第一次燒板子時確認流程。',
    m: {
      states: [
        st('關燈', 0, 0, OFF, [go(1, [P('pbp', 0)])]),
        st('開燈', 360, 0, 'on off off off', [go(0, [P('pbp', 0)])]),
      ],
    },
  },
  {
    id: 'traffic_light', level: 'basic', title: '單一路口紅綠燈', learn: ['停留秒數'],
    note: '不用操作，自動循環：LED0 綠燈 5 秒 → LED1 黃燈慢閃 2 秒 → LED2 紅燈 5 秒。PB3 是 reset。',
    m: {
      states: [
        st('綠燈', 0, 0, 'on off off off', [go(1, [T(5)])]),
        st('黃燈', 360, 0, 'off slow off off', [go(2, [T(2)])]),
        st('紅燈', 180, 220, 'off off on off', [go(0, [T(5)])]),
      ],
    },
  },
  {
    id: 'running_light', level: 'basic', title: '跑馬燈（可換方向）', learn: ['停留秒數', '開關位置'],
    note: '每 0.2 秒移動一顆。SW0 在 OFF 時往 LED3 跑，撥到 ON 就往回跑。PB3 是 reset。',
    m: {
      states: [
        st('燈 0', 0, 0, 'on off off off', [go(1, [T(0.2), P('nsw', 0)]), go(3, [T(0.2), P('sw', 0)])]),
        st('燈 1', 420, 0, 'off on off off', [go(2, [T(0.2), P('nsw', 0)]), go(0, [T(0.2), P('sw', 0)])]),
        st('燈 2', 420, 260, 'off off on off', [go(3, [T(0.2), P('nsw', 0)]), go(1, [T(0.2), P('sw', 0)])]),
        st('燈 3', 0, 260, 'off off off on', [go(0, [T(0.2), P('nsw', 0)]), go(2, [T(0.2), P('sw', 0)])]),
      ],
    },
  },
  {
    id: 'long_press', level: 'basic', title: '分辨短按和長按', learn: ['放開瞬間', '條件順序'],
    note: '短按 PB0（1 秒內放開）：LED0 亮 0.5 秒。按住滿 1 秒：四顆全亮，直到放開。PB3 是 reset。',
    m: {
      states: [
        st('等待', 0, 130, OFF, [go(1, [P('pbp', 0)])]),
        st('判斷中', 330, 130, 'off off off fast', [go(3, [T(1)]), go(2, [P('pbr', 0)])]),
        st('短按', 180, 320, 'on off off off', [go(0, [T(0.5)])]),
        st('長按', 180, -60, 'on on on on', [go(0, [P('pbr', 0)])]),
      ],
    },
  },
  {
    id: 'stopwatch', level: 'apply', title: '二進位碼表', learn: ['計數器', '跳到自己'],
    note: '按 PB0 開始或暫停，LED3~0 以二進位顯示秒數（0~15，滿了回 0）。暫停時按 PB1 歸零。PB3 是 reset。',
    m: {
      cntBits: 4, cntShow: 'led30',
      states: [
        st('暫停', 0, 0, OFF, [go(1, [P('pbp', 0)]), go(0, [P('pbp', 1)], 'clr')]),
        st('計時中', 400, 0, OFF, [go(0, [P('pbp', 0)]), go(1, [T(1)], 'inc')]),
      ],
    },
  },
  {
    id: 'crosswalk', level: 'apply', title: '行人請求按鈕', learn: ['旗標'],
    note: '平常 LED0 車道綠燈。任何時候按 PB0 都會被記住，等綠燈滿 5 秒才放行人：LED1 黃燈 2 秒 → LED2 行人 5 秒。PB3 是 reset。',
    m: {
      flags: [{ set: [P('pbp', 0)], clear: 2 }, { set: [], clear: -1 }],
      states: [
        st('車道綠燈', 0, 0, 'on off off off', [go(1, [T(5), P('flag', 0)])]),
        st('車道黃燈', 400, 0, 'off slow off off', [go(2, [T(2)])]),
        st('行人通行', 200, 220, 'off off on off', [go(0, [T(5)])]),
      ],
    },
  },
  {
    id: 'stepper', level: 'apply', title: '步進馬達（兩相激磁）', learn: ['停留秒數', '開關位置'],
    note: 'LED1、LED0 依 00 → 01 → 11 → 10 循環，每 0.5 秒走一步；SW0 撥到 ON 反轉。這題的 reset 是 PB1。',
    m: {
      reset: 'pb1',
      states: [
        st('00', 0, 0, OFF, [go(1, [T(0.5), P('nsw', 0)]), go(3, [T(0.5), P('sw', 0)])]),
        st('01', 420, 0, 'on off off off', [go(2, [T(0.5), P('nsw', 0)]), go(0, [T(0.5), P('sw', 0)])]),
        st('11', 420, 260, 'on on off off', [go(3, [T(0.5), P('nsw', 0)]), go(1, [T(0.5), P('sw', 0)])]),
        st('10', 0, 260, 'off on off off', [go(0, [T(0.5), P('nsw', 0)]), go(2, [T(0.5), P('sw', 0)])]),
      ],
    },
  },
  {
    id: 'people_counter', level: 'apply', title: '門禁人數計數', learn: ['計數器', '計數上下限'],
    note: 'LED2~0 顯示室內人數（0~7）。進入：先按 PB0 再按 PB1；離開：先按 PB1 再按 PB0。通過途中 LED3 亮。這題的 reset 是 PB2。',
    m: {
      reset: 'pb2', cntBits: 3, cntShow: 'led20',
      states: [
        st('關門', 0, 140, OFF, [
          go(1, [P('pbp', 0), P('npbp', 1), C('!=', 7)]),
          go(2, [P('pbp', 1), P('npbp', 0), C('!=', 0)])]),
        st('要進入', 480, 0, 'off off off on', [go(0, [P('pbp', 1)], 'inc')]),
        st('要離開', 480, 280, 'off off off on', [go(0, [P('pbp', 0)], 'dec')]),
      ],
    },
  },
  {
    id: 'washer', level: 'apply', title: '洗衣機（開門就停）', learn: ['優先條件', '停留秒數'],
    note: 'SW0 = 門（ON 是關好）。按 PB0 開始：進水 3 秒 → 洗滌 5 秒 → 脫水 3 秒 → 完成閃燈，再按 PB0 回待機。途中把 SW0 撥到 OFF 會立刻停機。PB3 是 reset。',
    m: {
      priority: [{ cond: [P('nsw', 0)], target: 5, toggle: false, back: 0, note: '門打開：不管在哪一步都停機' }],
      states: [
        st('待機', 0, 0, OFF, [go(1, [P('pbp', 0)])]),
        st('進水', 300, 0, 'slow off off off', [go(2, [T(3)])]),
        st('洗滌', 600, 0, 'on slow off off', [go(3, [T(5)])]),
        st('脫水', 600, 220, 'on on fast off', [go(4, [T(3)])]),
        st('完成', 300, 220, 'slow slow slow slow', [go(0, [P('pbp', 0)])]),
        st('門開著', 0, 220, 'off off off fast', [go(0, [P('sw', 0)])]),
      ],
    },
  },
  {
    id: 'two_way_traffic', level: 'apply', title: '主幹道與支道號誌', learn: ['優先條件', '同時按鍵'],
    note: 'SW0 撥到 ON 開機，LED0、LED1 交替慢閃。按 PB0 放行主幹道，按 PB1 放行支道，各快閃 1 秒。兩顆同時按不動作。PB3 是 reset。',
    m: {
      priority: [{ cond: [P('nsw', 0)], target: 0, toggle: false, back: 0, note: 'SW0 關閉：任何狀態回到關閉' }],
      states: [
        st('關閉', 0, 140, OFF, [go(1)]),
        st('等待', 280, 140, 'slow nslow off off', [go(2, [P('pbp', 0), P('npbp', 1)]), go(3, [P('pbp', 1), P('npbp', 0)])]),
        st('主幹道放行', 680, 0, 'fast off off off', [go(1, [T(1)])]),
        st('支道放行', 680, 280, 'off fast off off', [go(1, [T(1)])]),
      ],
    },
  },
  {
    id: 'code_lock', level: 'adv', title: '三碼密碼鎖', learn: ['計數器', '錯誤鎖定', '多條跳轉'],
    note: '依序按 PB0 → PB1 → PB2 開鎖，四顆全亮 3 秒。按錯會快閃 1 秒再重來，累計錯 3 次鎖定 10 秒。PB3 是 reset。',
    m: {
      states: [
        st('等第 1 碼', 0, 0, OFF, [go(1, [P('pbp', 0)]), go(4, [P('pbp', 1)], 'inc'), go(4, [P('pbp', 2)], 'inc')]),
        st('等第 2 碼', 330, 0, 'on off off off', [go(2, [P('pbp', 1)]), go(4, [P('pbp', 0)], 'inc'), go(4, [P('pbp', 2)], 'inc')]),
        st('等第 3 碼', 660, 0, 'on on off off', [go(3, [P('pbp', 2)], 'clr'), go(4, [P('pbp', 0)], 'inc'), go(4, [P('pbp', 1)], 'inc')]),
        st('開鎖', 330, -150, 'on on on on', [go(0, [T(3)])]),
        st('按錯', 330, 210, 'off off off fast', [go(5, [C('==', 3)]), go(0, [T(1)])]),
        st('鎖定', 0, 210, 'slow slow slow slow', [go(0, [T(10)], 'clr')]),
      ],
    },
  },
  {
    id: 'vending', level: 'adv', title: '投幣販賣機', learn: ['計數器', '跳到自己', '遞減退幣'],
    note: 'PB0 投一枚，LED1~0 顯示枚數；滿 3 枚自動出貨，LED3 快閃 2 秒。不滿 3 枚時按 PB1 退幣，每 0.5 秒退一枚。PB3 是 reset。',
    m: {
      cntBits: 2, cntShow: 'led10',
      states: [
        st('等待投幣', 0, 100, OFF, [go(1, [C('==', 3)]), go(0, [P('pbp', 0)], 'inc'), go(2, [P('pbp', 1), C('>', 0)])]),
        st('出貨', 420, 0, 'off off off fast', [go(0, [T(2)], 'clr')]),
        st('退幣', 420, 220, 'off off on off', [go(0, [C('==', 0)]), go(2, [T(0.5)], 'dec')]),
      ],
    },
  },
  {
    id: 'rail_crossing', level: 'adv', title: '智慧平交道（緊急切換）', learn: ['優先條件', '再按一次返回'],
    note: 'PB0 火車接近：警告 3 秒後放下柵欄（LED2 亮）。PB1 火車離開：確認 2 秒後恢復。PB2 隨時進入緊急，再按一次回正常。PB3 是 reset。',
    m: {
      priority: [{ cond: [P('pbp', 2)], target: 4, toggle: true, back: 0, note: 'PB2 緊急：再按一次回正常' }],
      states: [
        st('正常', 0, 140, OFF, [go(1, [P('pbp', 0)])]),
        st('警告', 260, 0, 'slow nslow off off', [go(2, [T(3)])]),
        st('火車通過', 520, 140, 'fast nfast on off', [go(3, [P('pbp', 1)])]),
        st('安全確認', 260, 280, 'slow nslow on off', [go(0, [T(2)])]),
        st('緊急', 520, 340, 'fast nfast on on'),
      ],
    },
  },
  {
    id: 'smart_traffic', level: 'adv', title: '智慧紅綠燈（支道與行人請求）', learn: ['兩個旗標', '優先條件', '條件順序'],
    note: 'PB0 支道來車、PB1 行人請求，按了就記住。主幹道綠燈滿 5 秒後依序放行：支道優先，再來是行人。PB2 緊急，主幹道維持 6 秒。PB3 是 reset。',
    m: {
      priority: [{ cond: [P('pbp', 2)], target: 6, toggle: false, back: 0, note: 'PB2 緊急' }],
      flags: [{ set: [P('pbp', 0)], clear: 2 }, { set: [P('pbp', 1)], clear: 4 }],
      states: [
        st('主幹道綠', 0, 150, 'on off off off', [go(1, [T(5), P('flag', 0)]), go(1, [T(5), P('flag', 1)])]),
        st('主幹道黃', 260, 0, 'slow off off off', [go(2, [T(2), P('flag', 0)]), go(4, [T(2)])]),
        st('支道綠', 620, 0, 'off on off off', [go(3, [T(5)])]),
        st('支道黃', 780, 150, 'off slow off off', [go(4, [T(2), P('flag', 1)]), go(0, [T(2)])]),
        st('行人通行', 620, 300, 'off off on off', [go(5, [T(3)])]),
        st('行人倒數', 260, 300, 'off off fast off', [go(0, [T(2)])]),
        st('緊急', -60, 300, 'on off off fast', [go(0, [T(6)])]),
      ],
    },
  },
];

FSM.LEVELS = { basic: '入門', apply: '應用', adv: '進階' };
FSM.EXAMPLES = LIST.map(e => ({
  id: e.id, level: e.level, title: e.title, learn: e.learn, note: e.note,
  m: FSM.design(Object.assign({ title: e.title, note: e.note }, e.m)),
}));
})(globalThis);
