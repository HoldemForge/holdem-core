# holdem-core

**快速、零依賴的德州撲克工具庫（TypeScript / JavaScript），內建短牌（Short Deck / 6+ 德州）和奧馬哈（Omaha）。**
提供牌面解析、無偏洗牌、5–7 張牌型判斷、手牌範圍、精確勝率和邊池結算，全部經過窮舉驗證。

[![CI](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml/badge.svg)](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/holdem-core.svg)](https://www.npmjs.com/package/holdem-core)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![types](https://img.shields.io/badge/types-included-blue.svg)
![node](https://img.shields.io/node/v/holdem-core.svg)
![evaluator size](https://img.shields.io/badge/evaluator-3.4_KB-brightgreen.svg)
[![docs](https://img.shields.io/badge/docs-API_reference-blue.svg)](https://holdemforge.github.io/holdem-core/api/)
[![playground](https://img.shields.io/badge/playground-try_it-orange.svg)](https://holdemforge.github.io/holdem-core/)

**線上試用和 API 文件**：在 [holdem-core 線上試用](https://holdemforge.github.io/holdem-core/zh-hant/)裡，直接在瀏覽器中比牌、算勝率、結算邊池；每個函式的說明見 [API 文件（英文）](https://holdemforge.github.io/holdem-core/api/)。

<a href="https://holdemforge.com/zh-hant/poker-odds-calculator/"><img src="docs/odds-calculator.gif" alt="基於 holdem-core 的勝率計算器：翻牌前 AA 對 KK，翻牌發出一張 K 後勝率反轉" width="720"></a>

**線上試用**：免費的[撲克勝率計算器](https://holdemforge.com/zh-hant/poker-odds-calculator/)在瀏覽器裡直接執行 holdem-core，支援德州撲克、短牌和奧馬哈，可安裝、斷網能用（[源碼](https://github.com/HoldemForge/poker-odds-calculator)）。

**用它算出的資料**：[poker-starting-hand-equity](https://github.com/HoldemForge/poker-starting-hand-equity)——德州撲克和短牌每一手起手牌在 2～9 人桌的翻牌前全押勝率，由 holdem-core 計算，可以逐位元組重現（[看勝率表](https://holdemforge.com/zh-hant/poker-starting-hand-chart/)）。

[English](README.md) · [简体中文](README_zh-CN.md)

```ts
import { parseCards, evaluateHand, calculateEquity, calculateRangeEquity, settlePots } from 'holdem-core';

evaluateHand(parseCards('Kh Kd Ks Tc Td 2s 3h')).description;
// → "Full House, Kings full of Tens"（葫蘆，三條 K 帶一對 10）

calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity;
// → 0.812555…（精確值，窮舉全部 1,712,304 種公共牌，約 80 毫秒）

calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') }).players[0].equity;
// → 0.928378…（精確值，兩個範圍的每種發法、每種轉牌河牌都算到）

settlePots(
  [{ id: 'alice', amount: 50 }, { id: 'bob', amount: 100 }, { id: 'carol', amount: 100 }],
  { scores: { alice: 900, bob: 500, carol: 700 } },
).payouts;
// → { alice: 150, bob: 0, carol: 100 }（主池歸 Alice，邊池歸 Carol）
```

## 特點

- **結果可驗證。** 持續整合中窮舉全部 **133,784,560** 種七張牌組合，各牌型數量與理論值完全一致；隨機抽取 100 萬手牌和 100 萬次攤牌，與 [pokersolver](https://www.npmjs.com/package/pokersolver) 對比，結果零差異。
- **又快又小。** 單核每秒約 **2000 萬** 次七張牌判斷，是 pokersolver 的 160 多倍。只引入比牌函式時，網頁打包只增加 3.4 KB（整個庫壓縮後 21 KB）；也不依賴巨大的查詢表，啟動時只生成約 32 KB。見[和其他評估庫的對比](#和其他-javascript-評估庫對比)。
- **覆蓋真實牌局。** 邊池、棄牌玩家已投入的籌碼、無人跟注時的退還、平分時的零頭分配都已處理；每次結算都會校驗所有人輸贏合計為零。
- **支援手牌範圍。** 通用寫法（`QQ+`、`AKs`、`T9s-65s`、`random`），自動扣除撞牌；範圍對範圍的勝率能窮舉時給精確值，並與逐個發法硬算的結果核對一致。
- **支援短牌。** 6+ 德州按自己的規則來：36 張牌、同花大於葫蘆、A-6-7-8-9 是最小的順子；比牌、發牌、勝率、手牌範圍都能用。全部 8,347,680 種七張牌都與一個獨立寫的樸素判牌程式核對過。
- **支援奧馬哈。** 四張底牌的奧馬哈（也支援五張、六張），嚴格按「正好兩張底牌 + 正好三張公共牌」組牌，公共牌上的四張同花、四條不會被誤算進去。比牌和精確勝率都能用；540 萬次隨機攤牌和一組手寫的陷阱牌例，都與一個逐個試遍所有組合的獨立樸素程式核對過。
- **預設安全。** 洗牌使用 `crypto.getRandomValues` 加拒絕取樣，沒有取模偏差；另提供可固定種子的隨機源，供測試和回放使用。
- **輕量，自帶型別。** 零執行時依賴，同時提供 ESM 和 CommonJS 兩種格式，附完整型別宣告；已在 Node 20 / 22 / 24 上測試，只用標準 Web API，在現代瀏覽器中也能直接執行。

## 安裝

```sh
npm install holdem-core
```

## 用法

能直接執行的範例在 [examples/](examples/)。

完整範例見 [英文說明](README.md#usage)，要點：

- **牌**：`0..51` 的整數（`點數 * 4 + 花色`）。`parseCards('As Kd 10h Q♠')` 解析，`formatCards` 顯示。
- **洗牌發牌**：`new Deck()` 用安全隨機數洗牌，`deck.deal(n)` 發牌；`new Deck(createSeededRandom('種子'))` 每次順序相同，只用於測試和回放。
- **比牌**：`scoreHand(cards)` 返回可直接比較的整數（越大越強，相等即平分）；`evaluateHand` 額外給出牌型名稱、描述和組成的五張牌。
- **勝率**：`calculateEquity(hands, { board, dead })`，能窮舉時給精確值，否則自動蒙特卡洛。
- **手牌範圍**：`parseRange('QQ+, AKs')` 展開成具體手牌（22 手）；寫法有 `QQ`、`AKs` / `AKo` / `AK`、`QQ+`、`ATs+`、`99-66`、`KTs-K8s`、`T9s-65s`、`AsKs`、`random`。`calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board })` 算範圍對範圍的勝率：每種不撞牌的發法等機率，與公共牌、死牌撞的手牌自動去掉；能窮舉時給精確值（`exactLimit` 按「發法數 × 公共牌種數」算），否則隨機抽樣。人多且範圍重疊多時抽樣會變慢（9 人全隨機手牌、預設 20 萬次約 2 秒）。
- **短牌（6+ 德州）**：36 張牌（去掉 2～5），同花大於葫蘆，順子仍大於三條，A-6-7-8-9 是最小的順子（按 9 高算，比 6-7-8-9-T 小）。`new ShortDeck()` 洗牌發牌；`scoreShortDeckHand(cards)` 返回可直接比較的整數，`evaluateShortDeckHand(cards)` 給出牌型名稱、描述和五張牌（如 `Ah 6d 7c 8s 9h Kd Kc` →「Straight, Nine-high」）；勝率和範圍加 `{ game: 'short-deck' }`，如 `calculateEquity([AA, KK], { game: 'short-deck' })` 翻前精確值 74.2576%（201,376 種公共牌，約 12 毫秒），`parseRange('random', { game: 'short-deck' })` 為 630 手。短牌分數自成一檔（都大於任何德州分數），只能和短牌分數比；`categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 兩種都能用。短牌裡出現 2～5 的牌會報 `CARD_NOT_IN_DECK`，範圍寫法裡出現會報 `INVALID_RANGE`。少數牌室規定三條大於順子，這種規則暫不支援。
- **奧馬哈（Omaha）**：52 張牌，牌型大小同德州，但每手牌必須**正好用 2 張底牌 + 3 張公共牌**。每人 4 張底牌（也支援五張、六張奧馬哈的 5 張、6 張），公共牌 3～5 張，逐個試遍所有組合（4 張底牌、5 張公共牌時共 60 種）。`scoreOmahaHand(hole, board)` 返回可直接比較的整數，零記憶體分配，和德州分數同一尺度，`categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 照常可用；`evaluateOmahaHand(hole, board)` 給出牌型名稱、描述、五張牌，以及用了哪兩張底牌（`holeCards`）、哪三張公共牌（`boardCards`）——如 `Th 9s 8d 7c` 配公共牌 `Ah Kh Qh Jh 2c` 是「Straight, King-high」，手裡只有一張紅心不算同花；`compareOmahaHands(a, b, board)` 比較同一副公共牌上的兩手牌。張數不對報 `INVALID_HAND_SIZE`。勝率加 `{ game: 'omaha' }`，每人底牌張數必須相同（否則報 `INVALID_ARGUMENT`），如 `calculateEquity([AsAhKdQd, JcTc9h8h], { game: 'omaha' })` 翻前精確值 55.4873%（1,086,008 種公共牌，約 0.8 秒）；預設 `exactLimit` 下奧馬哈任何局面都能窮舉（兩人翻前最多），調低 `exactLimit` 則改為按 `iterations` 抽樣。範圍寫法只能描述兩張底牌，所以 `parseRange` 和 `calculateRangeEquity` 遇到 `{ game: 'omaha' }` 會報 `INVALID_ARGUMENT`；奧馬哈高低（Hi-Lo）暫不支援。
- **結算**：`settlePots(contributions, { scores, oddChipOrder })` 算出主池、邊池、每池贏家和每人淨輸贏。

## 驗證與效能

```sh
npm test                    # 單元測試 + 性質測試，含全部 2,598,960 種五張牌
npm run verify:exhaustive   # 全部 133,784,560 種七張牌
npm run verify:crosscheck   # 與 pokersolver 對比 100 萬手 + 100 萬次攤牌
npm run verify:short-deck   # 短牌：全部五張、七張牌 + 100 萬次攤牌，與樸素參考實現對比
npm run verify:omaha        # 奧馬哈：手寫陷阱牌例 + 180 萬次攤牌（4～6 張底牌，翻牌到河牌），與樸素參考實現對比
npm run bench
```

Node 24 單核結果；執行 `npm run bench` 可以在自己的電腦上測。

| | |
|---|---|
| 七張牌窮舉 | 133,784,560 種，2.8 秒；各牌型數量和 4,824 種不同牌力全部吻合 |
| 與 pokersolver 對比 | 100 萬手牌型、100 萬次攤牌，0 處不一致 |
| `scoreHand`（七張） | 約每秒 2000 萬手 |
| AA 對 KK 翻前精確勝率 | 1,712,304 種公共牌，約 80 毫秒；81.2555%，與 pokersolver 窮舉結果完全相同 |
| 範圍對範圍 | 精確結果與逐個發法硬算一致到小數點後 12 位；AA 對隨機手牌抽樣 400 萬次 85.22%（公認值 85.20%） |
| 短牌窮舉 | 全部 376,992 種五張牌各牌型數量與組合數學值一致（1,404 種不同牌力）；全部 8,347,680 種七張牌和 100 萬次攤牌與樸素參考實現對比，0 處不一致 |
| 短牌速度 | `scoreShortDeckHand` 約每秒 1900 萬手；AA 對 KK 翻前精確勝率（201,376 種公共牌）約 12 毫秒，74.2576%，與樸素窮舉結果完全相同 |
| 奧馬哈對比 | 300 萬次四張底牌河牌攤牌，另加 240 萬次 4～6 張底牌在翻牌、轉牌、河牌的攤牌，與逐個試遍「兩張底牌 + 三張公共牌」組合的樸素參考實現對比，0 處不一致；13 個手寫陷阱牌例全部通過 |
| 奧馬哈速度 | `scoreOmahaHand` 約每秒 170 萬手（4 + 5 張，每手 60 種組合）；AsAhKdQd 對 JcTc9h8h 翻前精確勝率（1,086,008 種公共牌）約 0.8 秒，55.4873%，與樸素窮舉結果完全相同 |
| 測試覆蓋率 | 程式碼行、函式 100% |

### 和其他 JavaScript 評估庫對比

同一台機器、Node 24、單執行緒。100 萬手隨機七張牌（pokersolver 太慢，用 5 萬手），每個庫都用它文件裡最快的函式，牌事先轉成它自己的格式；測 5 次取中位數。在 2 萬次測試攤牌裡，每個庫判出的贏家都和 holdem-core 一致。網頁體積是只引入比牌函式時，打包壓縮後的大小。

| 庫 | 七張牌每秒 | 網頁體積 | 載入後記憶體 |
|---|---|---|---|
| [@pokertools/evaluator](https://www.npmjs.com/package/@pokertools/evaluator) 2.1.2 | 約 3000 萬 | 383 KB | 約 3 MB |
| [phe](https://www.npmjs.com/package/phe) 0.6.0 | 約 2600 萬 | 382 KB | 約 3 MB |
| **holdem-core** | **約 2000 萬** | **3.4 KB**（整個庫 21 KB） | **約 1 MB** |
| [poker-evaluator](https://www.npmjs.com/package/poker-evaluator) 2.1.1 | 約 700 萬 | 只能在 Node 用（124 MB 查詢表檔案） | 約 125 MB |
| [pokersolver](https://www.npmjs.com/package/pokersolver) 2.1.4 | 約 12 萬 | 28 KB | 不到 1 MB |
| [poker-hand-evaluator](https://www.npmjs.com/package/poker-hand-evaluator) 1.0.1 | 只支援五張 | 98 KB | 約 1 MB |

兩個查表型的評估庫比 holdem-core 快 1.25～1.5 倍；holdem-core 放進網頁小約 100 倍，而且同一個包裡還有勝率、手牌範圍、短牌、奧馬哈和邊池結算。自己跑這個對比（需要 Node 24）：

```sh
npm install --no-save phe@0.6.0 @pokertools/evaluator@2.1.2 poker-evaluator@2.1.1 poker-hand-evaluator@1.0.1
npm run bench:compare
```

## 需要完整的德州撲克平台？

holdem-core 由 **HoldemForge** 維護。我們還提供可自主部署的德州撲克俱樂部平台，包含多人牌桌、俱樂部、管理後台和 Docker 一鍵部署，僅限娛樂玩法，不含任何真錢功能。詳見 [holdemforge.com](https://holdemforge.com)。

聯絡：[hello@holdemforge.com](mailto:hello@holdemforge.com) · Telegram [@holdemforge](https://t.me/holdemforge)

## 許可

[MIT](LICENSE) © HoldemForge
