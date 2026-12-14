# 貢獻指南

歡迎回報問題、改文件、加範例或改程式。中文和英文都可以。

## 回報問題

請用 [Issues](https://github.com/cnfzon/fsm_editor/issues) 的範本，並附上設計的 JSON（「存檔與載入」→「複製 JSON」）。有 JSON 才能重現問題。

安全問題請不要開公開的 issue，改看 [SECURITY.md](SECURITY.md)。

## 修改程式

1. Fork 這個專案，從 `main` 開一個分支。
2. 直接用瀏覽器打開 `index.html` 開發，不需要安裝套件。
3. 送出前執行 `npm test`。改到畫面的話，也請執行 `npm run test:ui`。改到產生器或模擬器的話，請執行 `npm run sim`（需要 Icarus Verilog；沒有安裝的話，CI 會幫你跑）。
4. 開 pull request，說明改了什麼和為什麼。改到畫面請附截圖。

模組的分工寫在[架構說明](docs/architecture.md)。

### 約定

- 不加執行時的相依套件，也不載入外部字型或 CDN。編輯器要能在沒有網路的實驗室電腦上使用。
- JavaScript 用一般的 `<script>`，不用 ES modules，因為瀏覽器不允許從 `file://` 載入模組。
- 使用者輸入的文字放進 HTML 前一律經過 `FSM.esc()`。
- 產生的程式以 Verilog-2001 為準，要能在 ISE 14.7 使用。
- 產生器（`verilog.js`）和模擬器（`simulator.js`）的行為必須相同，板子外殼（`board-sp601.js`）和 `testbench.js` 的 `createTop()` 也是，請一起修改。新的行為請在 `tests/sim/` 加一個 testbench。

## 新增範例

在 [js/examples.js](js/examples.js) 的 `LIST` 加一筆：

```js
{
  id: 'my_example', level: 'basic', title: '範例名稱', learn: ['示範的功能'],
  note: '在板子上怎麼操作、會看到什麼。PB3 是 reset。',
  m: {
    states: [
      // st(名稱, x, y, '四顆 LED', [go(目標, [條件], 計數動作)])
      st('關燈', 0, 0, 'off off off off', [go(1, [P('pbp', 0)])]),
      st('開燈', 360, 0, 'on off off off', [go(0, [P('pbp', 0)])]),
    ],
  },
},
```

- `note` 要寫出哪一個是 reset，測試會檢查。
- 條件的代號列在 [JSON 格式](docs/json-format.md)。
- 在畫面上載入一次，確認標籤沒有互相遮住，並用「模擬」確認行為和 `note` 寫的一樣。
- 把範例加進 [README.md](README.md) 的表格。

## 行為準則

參與這個專案請遵守[行為準則](CODE_OF_CONDUCT.md)。

## 授權

你送出的內容會以 [MIT 授權](LICENSE)釋出。
