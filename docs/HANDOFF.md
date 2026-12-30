# 專案交接（solitaire-klondike）

> **狀態：本機已驗收提交，待 GH 發布員單線建倉與 Pages 發布**

## 目標與使用情境
- Top 100 #032 **經典接龍 Klondike Solitaire**（對標 Microsoft Solitaire / MobilityWare）。
- 100% 純前端靜態網頁（零後端、零廣告、零每日任務彈窗、免登入、離線可用）。
- 核心：抽 1 / 抽 3 張、300 組求解器驗證保證可解牌局、無限撤銷／前進、輕點自動歸位與平滑拖曳、智慧提示與自動收牌、4 色花色與 4 款護眼絨布、本機戰績 JSON 備份、R053 牌局連結＋QR Code 分享。

## 使用者已確認的偏好、專案例外及原因
- 使用者當次明確授權一次完成實作、測試驗收、本機 Git 首次提交、`tools/directory-names.json`、交接文件、Local `catalog.mjs` 登記與釋鎖，嚴禁自行執行 `gh repo create` 或修改 `webApps`。
- 首版採 `v001 · Beta`（`version.js` 為 `v001`，頁首顯示 `v001 · Beta`）。
- 單人接龍不適用 `POKER-GAME-SPEC.md` 的多人 P2P / Mental Poker SRA / L1–L6 對手 AI，改承襲其純 SVG 牌面、四色花色、護眼絨布與「撤銷 │ 前進」（不用「重做」）規範。
- Web Audio 音效預設關閉（R020）。

## 檔案分工、資料保存、版本與快取機制
- `index.html` / `style.css` / `app.js`：主版面、4 主題絨布、雙／四色花色、Pointer 拖曳與點擊歸位、彈窗、鍵盤快捷鍵、18 語系切換。
- `engine.js`：純 JS 規則引擎（Mulberry32 PRNG、合法移動判定、安全自動歸位、提示、自動收牌、狀態驗證）。
- `cards.js`：純 inline SVG 牌面與幾何 J/Q/K 徽章（零外部圖片／CDN）。
- `solvable.js`：300 組經 DFS 求解器逐手重放驗證通關的保證可解種子（抽 1 × 150、抽 3 × 150，共 2.3 KB）。
- `qr.js`：內嵌 `@paulmillr/qr 0.3.0`（MIT），提供離線 SVG QR Code。
- `locales.js`：完整 18 語系介面翻譯。
- `site.js` / `download.js` / `versions.js` / `sw.js` / `version.js`：沿用 `webapp-kit` 更新隔離、離線下載、歷史版本與 GoatCounter 統計機制。
- `localStorage` 鍵前綴：`solitaire-klondike.`（`language`、`prefs`、`stats`、`state`）。

## 單檔離線版產生與驗收、授權和素材來源
- `node tools/prepare-preview.mjs` 產生 `offline.html`（無網路相依、含完整 MIT `LICENSE` 與白名單意見回饋連結）。
- 授權紀錄見 `docs/RIGHTS.md`；`qr.js` 為 `@paulmillr/qr 0.3.0`（MIT）。

## 本次更新的通用偏好與範本同步狀態
- 2026-12-26 由最新 `webapp-kit` 範本建立（含 `.webapp-kit` 基準與 `docs/WEBAPP-RULES.md` 規則快照）。

## 共用 webApps.html 與 GitHub 公開 webApps 目錄各自的登記及驗收狀態
- **Local `catalog.mjs`**：將於收尾前執行 `--add solitaire-klondike` 與 `--refresh`（結果見最終回報）。
- **GitHub 公開 `webApps` 目錄**：尚未登記（嚴守 GH 單線解耦，待「GH 發布員」建倉、推送與啟用 Pages 後投遞 `directory-queue`）。
- `tools/directory-names.json`：已填妥 18 語系當地顯示名稱。

## 本機預覽、測試、建置及發布指令
```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## GitHub 儲存庫、分支、Pages 來源、正式網址
- **待 GH 發布員建立**：`https://github.com/peterkuo/solitaire-klondike`（公開）
- 分支：`main`（根目錄部署 GitHub Pages）
- 正式網址（待啟用）：`https://peterkuo.github.io/solitaire-klondike/`
- 狀態：**待 GH 發布**（本對話未執行 `gh repo create` 或推送）

## 如何查核線上版本與本機待發布內容
- 目前僅完成本機 `main` 首次提交，尚無遠端 `origin`；由 GH 發布員推送並啟用 Pages 後核對 `version.js`、`offline.html` 與首頁 `v001 · Beta`。

## 統計、搜尋驗證及索引狀態
- GoatCounter：`https://taione.goatcounter.com/count`，固定路徑 `/solitaire-klondike/`（僅於正式站連線開啟時觸發）。
- Google Search Console：待上線後視需求另行配置。

## 已測項目與結果、實機待測項目
- `node tools/prepare-preview.mjs`：`Preview v001`（`offline.html` 完整離線單檔重建成功）。
- `node --test tools/verify.mjs`：**19/19 PASS**（18 語系完整鍵值與 fallback、18 語系 `directory-names.json`、單檔無外部相依與 MIT 全文、GoatCounter 路徑隔離、SW 雙快取隔離、歷史版本封存安全性、全互動控件連線、QR 直接呼叫）。
- `node ..\webapp-kit\tools\stability-lint.mjs solitaire-klondike`：**PASS**（0 error, 0 warn）。
- `node ..\webapp-kit\tools\stability-smoke.mjs solitaire-klondike`：**PASS**（5/5 gates）。
- 無頭 Edge CDP E2E＋規則驗證（測完已移除暫存腳本）：300 組保證可解種子無重複且全合法、抽 1 / 抽 3 翻牌與回收、撤銷／前進對稱、提示高亮、分享彈窗 QR `<svg>` 渲染、四色花色與主題切換、桌機 `1280×800` / 手機 `390×844` / 橫向 `844×390` 無水平溢位、手機按鈕 ≥ 44px 且無遮擋、`de` 長字與 `ar` RTL 正常、`file://` 開啟 `offline.html` 互動正常、損毀 `localStorage` 自動復原、重載進度保留、0 `console.error` / `pageerror`。
- 視覺截圖確認：桌面松綠雙色版與手機暖麻四色抽 3 版排版清晰，抽 3 棄牌疊牌花色清楚可辨、Toast 精緻不擠動。
- **待實機測試**：iPhone / iPad Safari 與 Android Chrome 加入主畫面、觸控拖曳手感、橫直向工具列伸縮與線上 GoatCounter 入帳核對。

## 已知限制與下一步
- 下一步：由常駐窗口「**GH 發布員**」單線排隊建倉 `solitaire-klondike`、推送 `main`、啟用 Pages、驗收正式站並投遞 `directory-queue`。
- 轉正前待辦：通過 5 角色黑盒假人驗貨（Persona QA）後再移除 `Beta` 標記。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T15:22:45.096Z
- **GitHub 儲存庫**：https://github.com/peterkuo/solitaire-klondike（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/solitaire-klondike/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs solitaire-klondike --sync --queue` 投遞至 `webApps` 待合批收錄。

## Wave 2 規範對齊紀錄（2026-12-27，`v002`）
- **純單人益智專案例外**：無多人連線／AI 對手／側欄，未強塞連線大廳與側欄拖拉分隔線。
- **`R163` 綠絨桌校準護眼主題**：於「？」設定新增 6 組校準色票＋自訂 `<input type="color">`（獨立於既有牌桌布／四色花色，深色模式下彈窗與按鈕 token 化、牌面紙白維持高對比）。
- **共通規範修復**：`@media screen { [hidden] { display: none !important; } }`（R105）、`#language` 移入 `#helpDialog`（R100）、`#moreApps` 置於 `<!-- web:install -->` 外＋精確白名單（R110/R174，`verify.mjs` 與 `history.mjs` 同步精確比對）、`t()` 去除原始 key fallback（R095）、`#toast` 預設隱藏（R154），升版 `v002` 並重建 `offline.html`。
- **驗收全過**：`verify.mjs`（19/19）、`stability-lint`（0 error / 0 warn）、`stability-smoke`（8/8）。

## 2026-12-30 搜尋辨識

現名「經典接龍・300 局」（Klondike Solitaire · 300 Deals）。18 語名稱同步於首頁、離線版和目錄。沿用原網址、儲存鍵與操作，歷史版本保留舊名。
