# 🐧 Pingu 家族 · 公開網站

24 奇怪星球的 Pingu 企鵝收藏展示站。資料來自 Notion「Pingu 管理」資料庫，採**快照式**架構：build 腳本把 Notion 資料抓成 `data.json` + 下載圖片，純前端讀檔渲染。

## 結構

| 檔案 | 說明 |
|------|------|
| `fetch-pingu.mjs` | build 腳本：讀 Notion → 產生 `data.json` + 下載圖片到 `images/` |
| `index.html` / `style.css` / `app.js` | 純前端（Q版可愛手繪風） |
| `data.json` + `images/` | 公開資料快照（由腳本產生） |
| `.env` | **本機金鑰，已被 .gitignore 排除，絕不上傳** |

## 更新資料（新增/修改 Pingu 後）

```bash
node fetch-pingu.mjs   # 重新抓 Notion → 更新 data.json 與 images/
git add -A && git commit -m "更新 Pingu 快照" && git push
```

需求：Node 18+（用內建 fetch）。`.env` 內需有 `NOTION_TOKEN_B=<24 奇怪星球整合金鑰>`。

## 本機預覽

```bash
python3 -m http.server 8799
# 開 http://localhost:8799/
```

## 部署

GitHub Pages（靜態網站）。repo 內不含任何金鑰，公開安全。

## 安全須知

- `data.json` / `images/` 是**公開**資料，只放想對外的欄位（圖片、名稱、購買資訊、價錢）。
- Notion 的「物品狀態」等欄位不會進快照。
- Notion 圖片網址會過期，所以 build 時會把圖片下載到 `images/` 自存。

## 未來擴充（尚未實作）

1. 新建「影片庫」資料庫 + 與 Pingu 管理建 relation。
2. 網站用 Instagram 官方 embed 顯示「某 Pingu 出現過的影片」（彈窗已預留 `#modal-videos` 容器）。
