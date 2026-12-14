# 架構說明

編輯器是一個靜態網頁，沒有後端，也沒有建置步驟。所有模組掛在全域的 `FSM` 物件上，由 `index.html` 依序載入。

## 模組

| 檔案 | 工作 | 碰 DOM |
| --- | --- | --- |
| `js/model.js` | 條件與 LED 的常數表、預設值、匯入檢查、刪除狀態 | 否 |
| `js/board-sp601.js` | 板子外殼（`module top` 等）和 `top.ucf` 的原文 | 否 |
| `js/verilog.js` | 設計 → Verilog | 否 |
| `js/analyse.js` | 設計檢查 | 否 |
| `js/simulator.js` | 執行設計的模擬器 | 否 |
| `js/testbench.js` | 錄製模擬過程、產生 VCD 和 testbench | 否 |
| `js/examples.js` | 內建範例 | 否 |
| `js/store.js` | 目前的設計、選取、復原與重做、瀏覽器存檔 | 只用 localStorage |
| `js/canvas.js` | 狀態圖畫布 | 是 |
| `js/simpanel.js` | 「模擬」分頁：畫面上的按鈕、開關、LED 和跳轉紀錄 | 是 |
| `js/wave.js` | 「波形」分頁 | 是 |
| `js/inspector.js` | 右側設定面板 | 是 |
| `js/app.js` | 輸出區、工具列、對話框、啟動 | 是 |

前七個檔案由瀏覽器和 Node 共用。測試與腳本透過 `scripts/load-core.js` 載入它們。

## 資料流

1. 畫布或面板直接修改 `FSM.store.m`（格式見 [json-format.md](json-format.md)）。
2. 呼叫 `store.commit()`，存下復原紀錄並寫入 localStorage。
3. `app.js` 收到通知，重畫畫布、面板、檢查結果和程式碼。

打字時呼叫 `commit(欄位)`，連續輸入會合併成一筆復原，面板也不會重建，所以游標不會跳走。

外來的資料（匯入的 JSON、localStorage）一定先經過 `normalize()`。之後的程式可以假設型別正確、編號有效。

## 產生的電路

`top.v` 分兩段：

- **A 段 `module app`** 是狀態機本身，由 `genApp()` 產生。
- **B 段**是固定的板子外殼，負責開機重置、去彈跳、單脈衝、閃爍訊號和 10 ms 的 `tick`。

`app` 的行為：

- 優先條件寫在 `case` 前面，所以比各狀態的離開條件先檢查。
- `t` 記錄停留時間，單位 10 ms。換狀態或跳到自己時歸零。
- 計數動作由 `cnt_op` 決定，和 `next` 在同一個分支設定，所以只有真正走到那條跳轉時才會計數。
- 設定和清除旗標同時發生時，以清除為準。
- `cnt_op` 和 `restart` 只在設計用得到時才產生，讓簡單的設計保持好讀。

## 模擬器

`simulator.js` 分兩層：

- `clock()` 對應 `module app` 的一個 clock，暫存器和更新順序都相同。**改了產生器的行為，這裡也要一起改。**
- `step()` 給畫面使用，一次前進 10 ms：先處理輸入變化，再送一個 `tick`，每次都跑到暫存器不再改變為止。跑了 64 個 clock 還停不下來，就標示 `busy` 並提醒使用者。

`npm run sim` 會把同一組隨機輸入送進 `clock()` 和產生的 Verilog，逐拍比較 state、t、cnt、旗標和 LED。亂數種子是固定的，所以失敗可以重現。

## 波形與 testbench

`simpanel.js` 每前進 10 ms 就把訊號交給 `createRecorder()`，只記下有改變的時間，最多錄 10 分鐘。波形和 VCD 直接使用這份紀錄。

testbench 用 `CLK_HZ = 1000` 執行完整的 `top`，所以 1 個 clock 等於 1 ms，跑得快，時間也好讀。和畫面上的模擬相比，這裡多了開機重置和 20 ms 的去彈跳，跳轉時間會晚一點，所以預期值不能直接拿錄到的結果，而是由 `createTop()` 重新算出。它逐拍對應 `board-sp601.js` 的外殼，**改外殼時要一起改。**

## 測試

- `tests/core.test.js`：產生器、匯入、檢查、模擬器和全部範例。
- `tests/ui.js`：用 Chrome 操作開發版和單檔版。
- `tests/sim/`：Verilog testbench，檔名就是範例的 id。除了 `led_toggle.v` 走完整的 `top`，其他都直接驅動 `app`，讓 1 個 clock 等於 10 ms。

- `scripts/cosim.js`：模擬器與 Verilog 的逐拍比對，以及用真正的 `top.v` 執行匯出的 testbench。

CI 會執行以上全部測試。

## 發版

1. 更新 `package.json` 的版本和 `CHANGELOG.md`，合併到 `main`。
2. 推送同版號的標籤，例如 `git tag v1.2.0 && git push origin v1.2.0`。

`release.yml` 會重跑測試，通過後建立 release 並附上單檔版。線上版由 GitHub Pages 直接發布 `main`，不需要另外操作。

## 支援其他開發板

目前只有 SP601。腳位和外殼集中在 `js/board-sp601.js`，但按鈕、開關和 LED 各 4 個這件事也寫在 `model.js` 和 `verilog.js` 裡，數量不同的板子需要一起改。
