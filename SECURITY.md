# 安全政策

只有 `main` 分支的最新版會收到安全修正。

## 回報漏洞

請不要開公開的 issue。到專案的 [Security 頁面](https://github.com/cnfzon/fsm_editor/security)按 **Report a vulnerability** 私下回報，並附上重現步驟。如果那裡沒有這個按鈕，請開一個 issue 請維護者提供私下聯絡方式，先不要寫漏洞細節。

## 範圍

編輯器完全在瀏覽器裡執行，不會把設計傳到任何地方。最值得留意的是匯入別人給的 JSON 檔：如果有檔案能讓編輯器執行程式碼，或讓產生的 Verilog 出現畫面上沒有的邏輯，請回報。
