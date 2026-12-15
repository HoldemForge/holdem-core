# 更新記錄

本專案所有值得一提的改動都記在這裡，版本號遵循[語義化版本](https://semver.org/lang/zh-TW/)。[English](CHANGELOG.md) · [简体中文](CHANGELOG.zh-CN.md)

## 1.0.0 — 介面穩定

- 從這個版本起介面穩定：以後會讓現有程式碼出錯的改動，只會出現在新的主版本裡。庫的程式碼和 0.4.1 相同。
- npm 頁面改為顯示英文說明；簡體、繁體中文說明改名為 `README_zh-CN.md`、`README_zh-Hant.md`。

## 0.4.1 — 文件

- 庫的程式碼沒有改動。說明裡加了和另外 5 個 JavaScript 比牌庫的速度、網頁體積和記憶體對比，以及重現用的腳本（`npm run bench:compare`）。npm 頁面換成最新的說明。

## 0.4.0 — 奧馬哈

- 比牌：新增 `scoreOmahaHand(hole, board)`（零記憶體分配）、`evaluateOmahaHand` 和 `compareOmahaHands`。奧馬哈必須**正好用 2 張底牌 + 3 張公共牌**組牌，牌型大小同德州；支援 4、5、6 張底牌，公共牌 3～5 張。分數就是實際組成的那五張牌的德州分數，所以 `categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 不用改就能用。`evaluateOmahaHand` 回傳 `OmahaHandResult`，還會列出用了哪兩張底牌、哪三張公共牌。
- 勝率：`calculateEquity` 新增選項 `game: 'omaha'`（預設仍是 `'holdem'`），每人底牌張數必須相同（4～6 張）。`exactLimit` 和 `iterations` 用法不變；預設上限下奧馬哈任何局面都能窮舉，兩人翻前共 1,086,008 種公共牌。
- 手牌範圍：範圍寫法只能描述兩張底牌，所以 `parseRange` 和 `calculateRangeEquity` 遇到 `game: 'omaha'` 會報 `INVALID_ARGUMENT`。
- 型別：`Game` 現在是 `'holdem' | 'short-deck' | 'omaha'`；如果你的程式碼對每種 `Game` 分支處理，要補上奧馬哈。
- 驗證：`npm run verify:omaha` 用手寫的陷阱牌例和隨機攤牌（河牌 4 張底牌，外加翻牌、轉牌、河牌各階段 4～6 張底牌），與一個逐個試遍「兩張底牌 + 三張公共牌」所有組合的獨立樸素程式核對；這個樸素程式本身先用全部 2,598,960 種五張牌核過。持續整合和發版流程都會跑。
- 德州和短牌不變：所有已有函式對同樣的輸入回傳同樣的結果。唯一的變化是 `game` 寫錯時的錯誤訊息裡多列了 `"omaha"`。

## 0.3.0 — 短牌（6+ 德州）

- 比牌：新增 `scoreShortDeckHand`（零記憶體分配，5～7 張）、`evaluateShortDeckHand` 和 `compareShortDeckHands`，用於 36 張牌的短牌：同花大於葫蘆，順子仍大於三條，A-6-7-8-9 是最小的順子（按 9 高算）。短牌分數自成一檔，比任何德州分數都大；`categoryOf`、`handName`、`describeScore` 兩種都能讀。
- 牌堆：新增 `createShortDeck` 和 `ShortDeck`（去掉 2～5 的 `Deck`）。
- 勝率和手牌範圍：`calculateEquity`、`calculateRangeEquity`、`parseRange` 新增選項 `game: 'short-deck'`（預設 `'holdem'`）。短牌裡 `random` 是 630 手；AA 對 KK 翻前精確值 74.2576%，窮舉 201,376 種公共牌。
- 報錯：新增 `CARD_NOT_IN_DECK`，短牌裡傳入 2～5 時報；範圍寫法裡出現 2～5 報 `INVALID_RANGE`。
- 驗證：`npm run verify:short-deck` 把全部 376,992 種五張牌與組合數學算出的各牌型數量核對，再把全部 8,347,680 種七張牌和 100 萬次隨機攤牌與一個獨立的樸素判牌程式（21 種五張組合裡取最大）核對；持續整合會跑。
- 德州不變：所有已有函式對同樣的輸入回傳同樣的結果。
- npm 套件主頁改為基於本函式庫的免費線上勝率計算器（https://holdemforge.com/poker-odds-calculator/）。

## 0.2.0 — 手牌範圍

- 範圍：`parseRange` 讀取通用寫法——`QQ`、`AKs` / `AKo` / `AK`、`QQ+`、`ATs+`、`99-66`、`KTs-K8s`、`T9s-65s`、`AsKs` 這樣的具體手牌，以及 `random`——展開成不重複的具體兩張牌；`comboClass` 給出一手牌屬於哪一類（如 `"AKs"`）。
- 勝率：`calculateRangeEquity` 支援 2～10 個範圍對抗，可去掉公共牌和死牌。每種不撞牌的發法機率相同；「發法數 × 公共牌種數」在 `exactLimit` 以內時窮舉，否則隨機抽樣（可固定種子）。窮舉結果與逐個發法硬算的結果一致到小數點後 12 位。
- 報錯：新增 `INVALID_RANGE`。
- `calculateEquity` 與範圍計算共用同一套攤牌統計，結果不變。
- 發版改為從 GitHub Actions 暫存到 npm（Trusted Publishing，帶來源證明），維護者用兩步驗證批准後才公開。

## 0.1.0 — 第一個版本

- 牌：解析（`"As"`、`"10h"`、`"K♠"`）、顯示、點數和花色工具函式、重複牌檢查。
- 亂數：基於 `crypto.getRandomValues` 加拒絕取樣的安全隨機源；可固定種子的 xoshiro128** 隨機源，供測試和回放。
- 牌堆：無偏 Fisher–Yates 洗牌 `shuffle` / `shuffled`，可排除指定牌的 `Deck`。
- 比牌：5～7 張牌零記憶體分配的 `scoreHand`，`evaluateHand` 給出最大的五張牌和牌型描述，以及比較工具函式。
- 勝率：200 萬種公共牌以內窮舉，超過則蒙特卡洛；支援公共牌、死牌，2～10 人。
- 底池：主池和邊池、棄牌玩家已投入的籌碼、無人跟注時的退還、平分零頭的分配順序；每次結算輸贏合計為零。
- 驗證：窮舉全部 133,784,560 種七張牌；與 pokersolver 對比 100 萬手牌；結算有性質測試。
