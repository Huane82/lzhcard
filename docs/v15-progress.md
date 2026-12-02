# LZHCard v15 改版進度紀錄（全階段完成）

> 專案位置：`D:\lzhcard`
> 完整計畫與已確認決策見 Antigravity 對話產物 `plan.md`。

## ✅ 階段 0：快速修正（#1, #2, #5, #12）
- [x] **#1 管理員搜不到最新用戶**：
  - 新增 `server/src/admin/firebaseBackfill.ts`，自動將 Firebase Auth 新註冊用戶與 Firestore `publicProfiles` 最新暱稱回補至 PostgreSQL。
  - 更新 `server/src/routes/admin.ts`：新增 `createdAt` 欄位、預設依「最新註冊優先（`newest`）」排序、新增 `POST /admin/players/sync-firebase` 立即同步端點。
  - 更新 `www/js/admin-console.js`、`www/js/firebase.js`、`www/js/api-client.js`：前端背景換發第一方憑證改為自動指數退避重試（3 次），註冊與修改暱稱即時同步至 `/v1/sync/profile`；管理面板新增「同步新用戶」按鈕、顯示註冊時間、Enter 查無結果自動觸發伺服器重撈。
- [x] **#2 首頁三張卡合併成一個按鈕**：`www/js/learning-studio.js` 將「專業知識學習／我的考試／AI 智慧製卡」合併為單一 Apple 風入口卡片「專業學習工坊」。
- [x] **#5 預設設定開啟**：`storage.js`、`settings.js`、`app.js`、`onboarding.js`、`floating-translator.js`、`004_v15_features.sql` 將「正面顯示例句」「切換字卡自動播音」「全域翻譯」皆改為預設開啟（不覆蓋已手動關閉者）。
- [x] **#12 亮色模式字卡背面配色**：修復 `www/index.html` 與 `www/css/apple-theme.css` 字卡翻面硬編碼暗色問題，亮暗兩模式完全一致。

## ✅ 階段 1：Apple 風介面重設計（#3, #4, #6, #11）
- [x] **#11 Apple HIG 設計系統＋極簡狐狸 Logo**：新增 `www/css/apple-theme.css`（強調色 `#007AFF`、SF Pro 字體堆疊、毛玻璃導覽列、純淨亮暗表面），重繪極簡蘋果藍狐狸剪影 `www/images/logo-fox.svg` 及高解析 `logo.png`、`icon-192.png`、`apple-touch-icon.png`。
- [x] **#3 所有主要彈窗全螢幕化**：新增 `www/js/fullscreen-sheet.js`，將聊天室、設定、商店、管理員、字庫、製卡、遊戲等全螢幕化，統一加上左上角「‹ 返回」按鈕，並支援 iOS 左緣右滑返回、Esc 與 Android 硬體返回鍵。
- [x] **#4 簡化 App 內懸浮視窗**：新增 `www/js/global-quick-bar.js`，隱藏舊版複雜 App 內懸浮視窗，只留清晰直覺的「全域翻譯：開／關」與「拍照收字」極簡膠囊條。
- [x] **#6 優化新手教學**：新增 `www/js/interactive-tour.js`，改為由小狐嚮導帶領的 3 步驟「做中學」互動引導（翻卡 → 記憶評分 → 免額度秒填單字）。

## ✅ 階段 2：辭典、字根、統一音庫與離線資源（#7, #8, #9）
- [x] **#8 字根庫大幅擴大**：新增 `www/data/morphology-extended.json`（644 筆新詞素：102 字首 + 449 字根 + 93 字尾），合併原有 106 筆後達 **700+ 筆**，並由 `www/js/morphology.js` 自動載入。
- [x] **#9 預寫離線辭典（免 AI 額度）＋ ≥10 人社群自動收錄**：
  - 產出 4 套離線預寫辭典包（共 **1,770 筆**含釋義、音標、詞性、例句與中文翻譯）：
    - `www/data/dict-en-core.json`（450 筆國中 2000 + 學測核心）
    - `www/data/dict-en-gsat-adv.json`（450 筆學測 4–6 級進階）
    - `www/data/dict-en-exams.json`（450 筆多益 TOEIC + 托福雅思 + GRE）
    - `www/data/dict-ja-jlpt.json`（420 筆日文 JLPT N5–N1，純平假名讀音）
  - 新增 `www/js/dictionary-engine.js` 並串接 `www/js/ai.js` 單字與批次自動填入，優先使用內建／社群辭典（0 AI 額度）。
  - 新增 `server/src/routes/dictionary.ts` 與 `server/migrations/004_v15_features.sql`：玩家自填字庫沒有的單字達 **10 位不同玩家**時自動收錄進 `shared_dictionary`。
- [x] **#7 統一音庫＋本機免費產生腳本＋配音員台詞本**：
  - 新增 `www/js/audio-engine.js`，將所有發音統一導向本地離線音庫 → 靜態音庫快取 → 一致女聲備援。
  - 新增 `scripts/generate-tts-audio.py`（開源免費本機 Kokoro TTS 批次產製單字／例句／小狐三語配音包，零 API 費用）。
  - 輸出配音員錄音用三語台詞本：`docs/小狐嚮導與伴侶台詞本.md`。
- [x] **#9-3 離線優化與模組化資源管理**：修復 `www/js/version.js` 白名單保護離線快取不被升級清除；升級 `www/sw.js` 支援離線刷卡；新增 `www/js/offline-resources.js` 實作「先裝輕量入口、按需下載／刪除語音包、辭典包與 3D 大世界包」。

## ✅ 階段 3：每日目標、懲罰、複習通知與道具（#13, #18, #19a）
- [x] 新增 `www/js/gamification-v15.js` 與 `server/src/routes/v15.ts`：
  - 自訂每日目標（複習數／新字數／提醒小時），未達標隔日觸發「伴侶生氣＋扣好感度」及「連勝護盾抵銷或中斷連勝」。
  - 跨平台複習推播排程（Capacitor Local Notifications + 瀏覽器通知 + 臨門一腳與斷簽前提醒）。
  - 每日 3 項任務領獎、內建「聽音拼字挑戰」、5 種功能性小道具（連勝護盾、雙倍經驗卡、字根提示卡、時間凍結沙漏、複習延期券）。
  - 雙貨幣架構：🪙 金幣（遊戲內獲取）＋ 💎 星光晶石（儲值限定）。

## ✅ 階段 4：常駐狐耳嚮導、伴侶系統與 iOS 生態連動（#15, #16, #17）
- [x] 新增 `www/js/companion-system.js` 與高解析現代動漫風立繪（開心／生氣雙表情）：
  - 常駐狐耳獸娘嚮導「小狐（Kohaku）」（中／日／英三語聲線切換）
  - 美少女伴侶「櫻奈（Sakura）」、美少男伴侶「蒼真（Soma）」、寵物模式「小藍圍巾狐狸」
  - 自訂專屬伴侶上傳（IndexedDB 持久化 PNG/GIF/WebP 多表情）＋標準 Live2D `.model3.json` 支援
  - 雙貨幣專屬服裝衣櫥（一般金幣造型／儲值限定晶石造型）
- [x] 擴充 `ios-template/Shared/LzhSharedEcosystemStore.swift` 與 `LzhSharedIntents.swift`：新增伴侶進度快照與「詢問伴侶今日目標」「與伴侶情境對話」Siri 捷徑（App Intents）。

## ✅ 階段 5：電腦版狐狸桌寵（#14, #15）
- [x] 新增透明去背狐狸桌寵頁面 `desktop-widget/pet.html`，擴充 `desktop-widget/main.js` 與 `preload.js`：透明置頂可拖曳、待機呼吸與點擊互動、定時冒泡提醒、內建桌寵聽音拼字挑戰、一鍵切換角色或上傳自訂圖片，並整合進系統匣選單與 Apple 藍狐狸圖示。

## ✅ 階段 6：情境對話新模式與 3D 卡通渲染大世界（#10, #19b）
- [x] 新增 `www/js/dialogue-mode.js`：5 大英／日真實情境與伴侶聊天、文法修正與翻譯、生字一鍵免額度收錄字庫、支援離線練習。
- [x] 新增 `www/js/world-3d.js`：App／電腦版限定＋按需下載資源包；Three.js Cel-Shaded 卡通大世界、WASD 與手機虛擬搖桿、打單字史萊姆＝快速答題暴擊、魔王「遺忘巨龍」＝清算到期複習、採集知識水晶＝收錄新字、支援本機匯入標準 `.glb/.gltf/.vrm` 角色模型替換外觀。
