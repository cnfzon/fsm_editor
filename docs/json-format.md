# JSON 格式

「存檔與載入」匯出的檔案就是這個格式。只有 `states` 是必填，其他欄位沒有寫就用預設值。

```json
{
  "title": "按一下開燈",
  "reset": "pb3",
  "states": [
    { "name": "關燈", "x": 0, "y": 0, "led": ["off", "off", "off", "off"],
      "trans": [{ "cond": [{ "k": "pbp", "i": 0 }], "to": 1 }] },
    { "name": "開燈", "x": 360, "y": 0, "led": ["on", "off", "off", "off"],
      "trans": [{ "cond": [{ "k": "pbp", "i": 0 }], "to": 0 }] }
  ]
}
```

## 設計

| 欄位 | 內容 | 預設 |
| --- | --- | --- |
| `title`、`note` | 名稱、操作說明 | 空白 |
| `reset` | `pb0`~`pb3`、`sw0`~`sw3` | `pb3` |
| `cntBits` | 計數器位元數，1~4 | 2 |
| `cntShow` | 計數顯示位置：`none`、`led10`、`led20`、`led32`、`led30` | `none` |
| `blink` | `slow`、`mid`、`fast` 多久切換一次（ms），10~60000 | 500、250、125 |
| `priority` | 優先條件，由前往後檢查 | 空 |
| `flags` | 兩個旗標 r0、r1 | 不使用 |
| `states` | 1~16 個狀態，第一個是起始狀態 S0 | 必填 |

## 狀態與跳轉

| 欄位 | 內容 |
| --- | --- |
| `name`、`x`、`y` | 名稱、畫布座標 |
| `led` | LED0~LED3 的模式：`off`、`on`、`slow`、`mid`、`fast`，加上 `n` 是反相（`nslow`、`nmid`、`nfast`） |
| `trans[].cond` | 條件清單，全部成立才跳；空的代表直接跳 |
| `trans[].to` | 目標狀態的編號，從 0 開始 |
| `trans[].act` | 計數動作：`none`、`inc`、`dec`、`clr` |

## 優先條件與旗標

| 欄位 | 內容 |
| --- | --- |
| `priority[].cond`、`target` | 條件、目標狀態 |
| `priority[].toggle`、`back` | `toggle` 為 `true` 時，已經在目標狀態又觸發就回到 `back` |
| `priority[].note` | 寫進程式的註解 |
| `flags[].set` | 任一條件成立就設定旗標，只能用 `pbp`、`pbr`、`pb`、`swp`、`swn`、`sw`、`nsw` |
| `flags[].clear` | 進入這個狀態時清除，`-1` 代表不清除 |

## 條件

| `k` | 意思 | 其他欄位 |
| --- | --- | --- |
| `pbp`、`pbr` | 按鈕按下瞬間、放開瞬間 | `i`：0~3 |
| `pb`、`npb` | 按鈕按住中、沒有按住 | `i`：0~3 |
| `npbp` | 按鈕這一刻沒按下 | `i`：0~3 |
| `sw`、`nsw` | 開關在 ON、在 OFF | `i`：0~3 |
| `swp`、`swn` | 開關撥到 ON 瞬間、撥到 OFF 瞬間 | `i`：0~3 |
| `t` | 停留滿幾秒 | `sec`：0~655.35 |
| `cnt` | 計數器比較 | `op`：`==`、`!=`、`<`、`<=`、`>`、`>=`；`v`：數值 |
| `flag`、`nflag` | 旗標已設、未設 | `i`：0~1 |

有不認得的條件，或目標狀態不存在時，編輯器會拒絕載入並說明原因。
