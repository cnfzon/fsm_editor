/* 在 Node 載入不碰 DOM 的核心模組，回傳 FSM 命名空間。順序和 index.html 相同。 */
'use strict';
for (const f of ['model', 'board-sp601', 'verilog', 'analyse', 'simulator', 'testbench', 'examples']) require(`../js/${f}.js`);
module.exports = globalThis.FSM;
