# solitaire-klondike 專案規則

此為獨立的 GitHub Pages Web App。先讀全域指示指定的共用庫，或相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節。無法存取時，讀 [完整規則快照](docs/WEBAPP-RULES.md)。本專案的具體例外優先。用繁體中文溝通。

- 每次施工先依共用開工流程檢查規範更新。已登記時從共用庫執行 `node tools/audit.mjs changes solitaire-klondike`，核對收件匣和適用範圍。再按固定順序查本專案的 `README.md`、`docs/HANDOFF.md`、`docs/KNOWLEDGE.md`、`docs/RIGHTS.md` 和 Git 工作區；預設嚴格隔離不讀其他專案。
- 只有本產品負責窗口可依授權改本產品。討論定案、出現隱性技術取捨、解坑或換題時依共用庫 `docs/KNOWLEDGE.md` 自動記錄重點並定期壓縮；使用者說「`收尾`」時依共用庫標準收尾 SOP 辦理。
- App 交付內容修改後先核對 `origin/main`，第一次預覽前執行 `node tools/prepare-preview.mjs` 編版並建置單檔，再跑 `node --test tools/verify.mjs` 及產品測試，確認離線檔與來源同步。用 `node tools/preview.mjs` 預覽。
- 新 App 首發遵循 **GH 單線發布解耦規範**：個別開發對話完成驗收、乾淨本機 `git commit`、填妥 `tools/directory-names.json` 與 `docs/HANDOFF.md`、登記 Local `catalog.mjs` 並釋放鎖即可；建倉、推送與 Pages 啟用統一由「GH 發布員」單線排隊處理。

## 本專案特有需求與分類說明

- **領域分類**：單人經典撲克接龍（Klondike Solitaire），屬於 [語言規範] (B) 類文化／各國經典遊戲，**不標記**硬地區限定 `data-region`，支援完整 18 語系 UI（繁中 `經典接龍`、英文 `Klondike Solitaire` 等）與 18 語系公開目錄名稱。
- **與 `POKER-GAME-SPEC.md` 適用差異說明**：`POKER-GAME-SPEC.md` 主要針對多人對戰撲克（如大老二、十三支、撿紅點）規範 Mental Poker SRA 加密、WebRTC P2P、同機傳玩遮罩與 L1–L6 對手 AI。本作為純單人接龍，故上述多人對戰／加密協議／對手 AI 項目不適用；仍完整承襲撲克與美學家族體驗：純 SVG 極簡牌面、雙色／四色花色切換、4 款護眼絨布主題（松綠／暖麻／深藍／夜墨）、統一「撤銷 │ 前進」用語（禁用「重做」）、R053 獨立分享鍵＋純 JS QR `<svg>`（支援分享指定牌局連結 `?deal=<seed>&draw=<1|3>`）。
- **核心 80/20 功能**：零廣告、零每日任務彈窗、免登入、開箱即玩；抽 1 / 抽 3 張切換、300 組經 DFS 求解器逐局重放驗證至 52/52 通關的保證可解牌庫（`solvable.js`：抽 1 × 150、抽 3 × 150）、無限撤銷／前進、輕點自動歸位與平滑拖曳、提示高亮、可自動收牌時亮起「收牌」連飛、本機戰績統計與 JSON 匯出／匯入備份。
- **Beta 發表標記**：首版 `v001 · Beta`（`version.js` 保持 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta`）。轉正式版前須依規範通過 5 角色黑盒假人驗貨（Persona QA）。
- **音效預設靜音（R020）**：Web Audio 輕柔合成翻牌／歸位音效預設關閉，由使用者在「？」設定自行開啟。
