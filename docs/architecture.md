# 架構說明

編輯器是一個靜態網頁，沒有後端，也沒有建置步驟。所有模組掛在全域的 `FSM` 物件上，由 `index.html` 依序載入。

## 模組

| 檔案 | 工作 | 碰 DOM |
| --- | --- | --- |
| `js/model.js` | 條件與 LED 的常數表、預設值、匯入檢查、刪除狀態 | 否 |
| `js/board-sp601.js` | 板子外殼（`module top` 等）和 `top.ucf` 的原文 | 否 |
| `js/verilog.js` | 設計 → Verilog | 否 |
| `js/analyse.js` | 設計檢查 | 否 |
| `js/examples.js` | 內建範例 | 否 |
| `js/store.js` | 目前的設計、選取、復原與重做、瀏覽器存檔 | 只用 localStorage |
| `js/canvas.js` | 狀態圖畫布 | 是 |
| `js/inspector.js` | 右側設定面板 | 是 |
| `js/app.js` | 輸出區、工具列、對話框、啟動 | 是 |

前五個檔案由瀏覽器和 Node 共用。測試與腳本透過 `scripts/load-core.js` 載入它們。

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

## 測試

- `tests/core.test.js`：產生器、匯入、檢查和全部範例。
- `tests/sim/`：Verilog testbench，檔名就是範例的 id。除了 `led_toggle.v` 走完整的 `top`，其他都直接驅動 `app`，讓 1 個 clock 等於 10 ms。

CI 會跑單元測試、用 Icarus Verilog 編譯全部範例、執行 testbench，並建置單檔版。

## 支援其他開發板

目前只有 SP601。腳位和外殼集中在 `js/board-sp601.js`，但按鈕、開關和 LED 各 4 個這件事也寫在 `model.js` 和 `verilog.js` 裡，數量不同的板子需要一起改。
