# FSM 方塊編輯器

[English](README.en.md)

在瀏覽器裡拉方塊畫狀態圖，即時產生 Xilinx SP601 開發板可以合成的 Verilog。適合數位邏輯與 FPGA 課程練習有限狀態機（FSM）。

**[立即試用](https://cnfzon.github.io/fsm_editor/)**，不用安裝，也不需要開發板。

![模擬密碼鎖：左邊的狀態圖標出目前狀態，右邊是可以操作的按鈕、開關和 LED](docs/images/simulator.png)

## 功能

- 拖曳方塊和連線，條件包含按鈕、開關、停留秒數、計數器和旗標。
- 每次修改都會更新 `top.v`，按鈕去彈跳、單脈衝和閃爍電路都已經包含在內。
- 直接在瀏覽器裡模擬：按畫面上的按鈕和開關，看狀態怎麼跳、LED 怎麼亮。
- 查看波形，並匯出 VCD 檔和會自動檢查結果的 testbench。
- 自動檢查走不到的狀態、沒有出口的狀態、永遠不成立的條件等問題。
- 內建 14 個範例，每個都有板子上的操作說明。
- 可以復原、重做，設計可存成 JSON 檔分享。
- 下載後可以離線使用。設計只存在你的瀏覽器裡。

## 開始使用

1. 打開[線上版](https://cnfzon.github.io/fsm_editor/)。要離線使用的話，按 GitHub 頁面上的 **Code → Download ZIP**，解壓縮後用瀏覽器打開 `index.html`。
2. 按「範例」，載入「按一下開燈，再按一下關燈」。
3. 切到右邊的「模擬」分頁，按 PB0 看燈的變化。
4. 要燒到板子時，在下方下載 `top.v` 和 `top.ucf`，加進 ISE 專案。

條件種類、進階功能和快捷鍵都寫在編輯器右上角的「說明」裡。

### 看波形

1. 在「模擬」分頁操作按鈕和開關。
2. 把下方切到「波形」分頁。可以拖曳、縮放，點一下放基準線來量時間差。

要在 ISim 裡看：

1. 在「testbench」分頁下載 `tb_top.v`，它會重播你剛才的操作。
2. 在 ISE 加入 `tb_top.v`，用途選 Simulation。
3. 選 `tb_top` 執行 Simulate Behavioral Model，在 Console 輸入 `run all`。全部正確時會顯示 `PASS`。

### 燒到 SP601

1. 在 ISE 開新專案：Spartan6、XC6SLX16、CSG324、Speed -2。
2. 用 Add Source 加入 `top.v` 和 `top.ucf`，確認最上層模組是 `top`。
3. 執行 Generate Programming File，再用 iMPACT 燒錄 `top.bit`。

之後改設計只要換掉 `top.v`，`top.ucf` 不用動。

## 範例

| 程度 | 範例 | 示範的功能 |
| --- | --- | --- |
| 入門 | 按一下開燈，再按一下關燈 | 按下瞬間 |
| 入門 | 單一路口紅綠燈 | 停留秒數 |
| 入門 | 跑馬燈（可換方向） | 停留秒數、開關位置 |
| 入門 | 分辨短按和長按 | 放開瞬間、條件順序 |
| 應用 | 二進位碼表 | 計數器、跳到自己 |
| 應用 | 行人請求按鈕 | 旗標 |
| 應用 | 步進馬達（兩相激磁） | 停留秒數、開關位置 |
| 應用 | 門禁人數計數 | 計數器、計數上下限 |
| 應用 | 洗衣機（開門就停） | 優先條件、停留秒數 |
| 應用 | 主幹道與支道號誌 | 優先條件、同時按鍵 |
| 進階 | 三碼密碼鎖 | 計數器、錯誤鎖定、多條跳轉 |
| 進階 | 投幣販賣機 | 計數器、跳到自己、遞減退幣 |
| 進階 | 智慧平交道（緊急切換） | 優先條件、再按一次返回 |
| 進階 | 智慧紅綠燈（支道與行人請求） | 兩個旗標、優先條件、條件順序 |

## 限制

- 只支援 SP601 的 4 顆按鈕、4 個開關和 4 顆 LED。
- 最多 16 個狀態、2 個旗標、1 個最多 4 位元的計數器。
- 模擬不包含按鈕彈跳和電路延遲。自動測試會逐拍比對模擬器和產生的 Verilog。ISE 合成和 SP601 實機由維護者手動確認，不在自動測試裡。
- 介面測試只在 Chrome 上執行。

## 開發

編輯器是沒有執行時相依套件的 HTML、CSS 和 JavaScript，改完重新整理瀏覽器就能看到結果。下面的指令需要 Node.js 20 以上：

| 指令 | 用途 |
| --- | --- |
| `npm test` | 單元測試 |
| `npm run test:ui` | 介面測試，要先執行 `npm ci` 和 `npm run build`，並安裝 Chrome |
| `npm run sim` | 編譯全部範例、執行 testbench、比對模擬器和 Verilog，需要 [Icarus Verilog](https://steveicarus.github.io/iverilog/) |
| `npm run build` | 產生單一檔案 `dist/fsm_editor.html`，方便複製到沒有網路的電腦 |
| `npm run export` | 把全部範例輸出到 `build/verilog/` |

- [架構說明](docs/architecture.md)
- [JSON 格式](docs/json-format.md)
- [貢獻指南](CONTRIBUTING.md)
- [更新紀錄](CHANGELOG.md)

## 授權

[MIT](LICENSE)。編輯器產生的 Verilog 可以自由使用，不需要標註來源。
