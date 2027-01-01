# <img src="favicon.svg" width="32" align="absmiddle"> 喵戰轉蛋預報

[English](README.md) · **繁體中文**

貓咪大戰爭（日版）轉蛋預測！

網址：https://battle-cats-gacha.ruflein.workers.dev

## 功能

- **轉蛋預測**：輸入種子碼 選擇卡池 就能看到之後每一抽會抽到什麼
- **購物車**：點表格上的格子規劃抽卡路線 確認後結帳存進紀錄
- **紀錄**：記下抽過的角色 下次打開網頁會從上次的位置繼續

## 怎麼取得種子碼

請使用 godfat 大大的 [Battle Cats Rolls](https://bc.godfat.org/)：

1. 打開 Battle Cats Rolls 進入找種子（Seek）頁面
2. 選擇你最近抽的那個卡池
3. 照順序輸入在這個卡池最近抽到的 10 隻角色

拿到種子碼後貼到本網站 先確認前幾抽對得上！

## 在自己的電腦上執行

網頁需要透過本機伺服器開啟

- **Mac / Linux：** `python3 -m http.server 8000`
- **Windows：** `py -m http.server 8000`
- **Node.js：** `npx serve -l 8000`

然後用瀏覽器打開 http://localhost:8000

## 更新卡池資料

卡池資料放在 `data.json` 由 `update_data.js` 從 Battle Cats Rolls 的資料產生

手動更新的方法：先安裝 [Node.js](https://nodejs.org/) 然後在專案資料夾裡執行：

```
npm install
node update_data.js
```

## 檔案說明

| 檔案 | 用途 |
| --- | --- |
| `index.html` | 網頁本體 |
| `style.css` | 樣式 |
| `app.js` | 畫面、購物車、紀錄 |
| `core.js` | 轉蛋預測的計算 |
| `update_data.js` | 產生 `data.json` |
| `data.json` | 卡池和角色資料 |

## 致謝與授權

- 轉蛋預測的演算法跟卡池資料都來自 godfat 的 [battle-cats-rolls](https://gitlab.com/godfat/battle-cats-rolls) 演算法以 JavaScript 重新實作
- 本專案與原專案同樣採用 [Apache License 2.0](LICENSE)
- 字型使用 [粉圓體 jf open 粉圓](https://github.com/justfont/open-huninn-font) 採用 SIL Open Font License 1.1

## 免責聲明

本網站為非官方工具 · 與 PONOS 株式會社無任何關聯 · 「貓咪大戰爭」及相關名稱、角色的著作權屬於 PONOS 株式會社 · 預測結果僅供參考
