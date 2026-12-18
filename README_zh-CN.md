# holdem-core

**快速、零依赖的德州扑克工具库（TypeScript / JavaScript），内置短牌（Short Deck / 6+ 德州）和奥马哈（Omaha）。**
提供牌面解析、无偏洗牌、5–7 张牌型判断、手牌范围、精确胜率和边池结算，全部经过穷举验证。

[![CI](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml/badge.svg)](https://github.com/HoldemForge/holdem-core/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/holdem-core.svg)](https://www.npmjs.com/package/holdem-core)
[![license](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)
![types](https://img.shields.io/badge/types-included-blue.svg)
![node](https://img.shields.io/node/v/holdem-core.svg)
![evaluator size](https://img.shields.io/badge/evaluator-3.4_KB-brightgreen.svg)
[![docs](https://img.shields.io/badge/docs-API_reference-blue.svg)](https://holdemforge.github.io/holdem-core/api/)
[![playground](https://img.shields.io/badge/playground-try_it-orange.svg)](https://holdemforge.github.io/holdem-core/)

**在线试用和接口文档**：在 [holdem-core 在线试用](https://holdemforge.github.io/holdem-core/zh/)里，直接在浏览器中比牌、算胜率、结算边池；每个函数的说明见[接口文档（英文）](https://holdemforge.github.io/holdem-core/api/)。

<a href="https://holdemforge.com/zh/poker-odds-calculator/"><img src="docs/odds-calculator.gif" alt="基于 holdem-core 的胜率计算器：翻牌前 AA 对 KK，翻牌发出一张 K 后胜率反转" width="720"></a>

**在线试用**：免费的[扑克胜率计算器](https://holdemforge.com/zh/poker-odds-calculator/)在浏览器里直接运行 holdem-core，支持德州扑克、短牌和奥马哈，可安装、断网能用（[源码](https://github.com/HoldemForge/poker-odds-calculator)）。

**用它算出的数据**：[poker-starting-hand-equity](https://github.com/HoldemForge/poker-starting-hand-equity)——德州扑克和短牌每一手起手牌在 2～9 人桌的翻牌前全押胜率，由 holdem-core 计算，可以逐字节复现（[看胜率表](https://holdemforge.com/zh/poker-starting-hand-chart/)）。

[English](README.md) · [繁體中文](README_zh-Hant.md)

```ts
import { parseCards, evaluateHand, calculateEquity, calculateRangeEquity, settlePots } from 'holdem-core';

evaluateHand(parseCards('Kh Kd Ks Tc Td 2s 3h')).description;
// → "Full House, Kings full of Tens"（葫芦，三条 K 带一对 10）

calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity;
// → 0.812555…（精确值，穷举全部 1,712,304 种公共牌，约 80 毫秒）

calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board: parseCards('Kh 7d 2c') }).players[0].equity;
// → 0.928378…（精确值，两个范围的每种发法、每种转牌河牌都算到）

settlePots(
  [{ id: 'alice', amount: 50 }, { id: 'bob', amount: 100 }, { id: 'carol', amount: 100 }],
  { scores: { alice: 900, bob: 500, carol: 700 } },
).payouts;
// → { alice: 150, bob: 0, carol: 100 }（主池归 Alice，边池归 Carol）
```

## 特点

- **结果可验证。** 持续集成中穷举全部 **133,784,560** 种七张牌组合，各牌型数量与理论值完全一致；随机抽取 100 万手牌和 100 万次摊牌，与 [pokersolver](https://www.npmjs.com/package/pokersolver) 对比，结果零差异。
- **又快又小。** 单核每秒约 **2000 万** 次七张牌判断，是 pokersolver 的 160 多倍。只引入比牌函数时，网页打包只增加 3.4 KB（整个库压缩后 21 KB）；也不依赖巨大的查找表，启动时只生成约 32 KB。见[和其他评估库的对比](#和其他-javascript-评估库对比)。
- **覆盖真实牌局。** 边池、弃牌玩家已投入的筹码、无人跟注时的退还、平分时的零头分配都已处理；每次结算都会校验所有人输赢合计为零。
- **支持手牌范围。** 通用写法（`QQ+`、`AKs`、`T9s-65s`、`random`），自动扣除撞牌；范围对范围的胜率能穷举时给精确值，并与逐个发法硬算的结果核对一致。
- **支持短牌。** 6+ 德州按自己的规则来：36 张牌、同花大于葫芦、A-6-7-8-9 是最小的顺子；比牌、发牌、胜率、手牌范围都能用。全部 8,347,680 种七张牌都与一个独立写的朴素判牌程序核对过。
- **支持奥马哈。** 四张底牌的奥马哈（也支持五张、六张），严格按「正好两张底牌 + 正好三张公共牌」组牌，公共牌上的四张同花、四条不会被误算进去。比牌和精确胜率都能用；540 万次随机摊牌和一组手写的陷阱牌例，都与一个逐个试遍所有组合的独立朴素程序核对过。
- **默认安全。** 洗牌使用 `crypto.getRandomValues` 加拒绝采样，没有取模偏差；另提供可固定种子的随机源，供测试和回放使用。
- **轻量，自带类型。** 零运行时依赖，同时提供 ESM 和 CommonJS 两种格式，附完整类型声明；已在 Node 20 / 22 / 24 上测试，只用标准 Web API，在现代浏览器中也能直接运行。

## 安装

```sh
npm install holdem-core
```

## 用法

能直接运行的示例在 [examples/](examples/)。

完整示例见 [英文说明](README.md#usage)，要点：

- **牌**：`0..51` 的整数（`点数 * 4 + 花色`）。`parseCards('As Kd 10h Q♠')` 解析，`formatCards` 显示。
- **洗牌发牌**：`new Deck()` 用安全随机数洗牌，`deck.deal(n)` 发牌；`new Deck(createSeededRandom('种子'))` 每次顺序相同，只用于测试和回放。
- **比牌**：`scoreHand(cards)` 返回可直接比较的整数（越大越强，相等即平分）；`evaluateHand` 额外给出牌型名称、描述和组成的五张牌。
- **胜率**：`calculateEquity(hands, { board, dead })`，能穷举时给精确值，否则自动蒙特卡洛。
- **手牌范围**：`parseRange('QQ+, AKs')` 展开成具体手牌（22 手）；写法有 `QQ`、`AKs` / `AKo` / `AK`、`QQ+`、`ATs+`、`99-66`、`KTs-K8s`、`T9s-65s`、`AsKs`、`random`。`calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board })` 算范围对范围的胜率：每种不撞牌的发法等概率，与公共牌、死牌撞的手牌自动去掉；能穷举时给精确值（`exactLimit` 按「发法数 × 公共牌种数」算），否则随机抽样。人多且范围重叠多时抽样会变慢（9 人全随机手牌、默认 20 万次约 2 秒）。
- **短牌（6+ 德州）**：36 张牌（去掉 2～5），同花大于葫芦，顺子仍大于三条，A-6-7-8-9 是最小的顺子（按 9 高算，比 6-7-8-9-T 小）。`new ShortDeck()` 洗牌发牌；`scoreShortDeckHand(cards)` 返回可直接比较的整数，`evaluateShortDeckHand(cards)` 给出牌型名称、描述和五张牌（如 `Ah 6d 7c 8s 9h Kd Kc` →「Straight, Nine-high」）；胜率和范围加 `{ game: 'short-deck' }`，如 `calculateEquity([AA, KK], { game: 'short-deck' })` 翻前精确值 74.2576%（201,376 种公共牌，约 12 毫秒），`parseRange('random', { game: 'short-deck' })` 为 630 手。短牌分数自成一档（都大于任何德州分数），只能和短牌分数比；`categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 两种都能用。短牌里出现 2～5 的牌会报 `CARD_NOT_IN_DECK`，范围写法里出现会报 `INVALID_RANGE`。少数牌室规定三条大于顺子，这种规则暂不支持。
- **奥马哈（Omaha）**：52 张牌，牌型大小同德州，但每手牌必须**正好用 2 张底牌 + 3 张公共牌**。每人 4 张底牌（也支持五张、六张奥马哈的 5 张、6 张），公共牌 3～5 张，逐个试遍所有组合（4 张底牌、5 张公共牌时共 60 种）。`scoreOmahaHand(hole, board)` 返回可直接比较的整数，零内存分配，和德州分数同一尺度，`categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 照常可用；`evaluateOmahaHand(hole, board)` 给出牌型名称、描述、五张牌，以及用了哪两张底牌（`holeCards`）、哪三张公共牌（`boardCards`）——如 `Th 9s 8d 7c` 配公共牌 `Ah Kh Qh Jh 2c` 是「Straight, King-high」，手里只有一张红心不算同花；`compareOmahaHands(a, b, board)` 比较同一副公共牌上的两手牌。张数不对报 `INVALID_HAND_SIZE`。胜率加 `{ game: 'omaha' }`，每人底牌张数必须相同（否则报 `INVALID_ARGUMENT`），如 `calculateEquity([AsAhKdQd, JcTc9h8h], { game: 'omaha' })` 翻前精确值 55.4873%（1,086,008 种公共牌，约 0.8 秒）；默认 `exactLimit` 下奥马哈任何局面都能穷举（两人翻前最多），调低 `exactLimit` 则改为按 `iterations` 抽样。范围写法只能描述两张底牌，所以 `parseRange` 和 `calculateRangeEquity` 遇到 `{ game: 'omaha' }` 会报 `INVALID_ARGUMENT`；奥马哈高低（Hi-Lo）暂不支持。
- **结算**：`settlePots(contributions, { scores, oddChipOrder })` 算出主池、边池、每池赢家和每人净输赢。

## 验证与性能

```sh
npm test                    # 单元测试 + 性质测试，含全部 2,598,960 种五张牌
npm run verify:exhaustive   # 全部 133,784,560 种七张牌
npm run verify:crosscheck   # 与 pokersolver 对比 100 万手 + 100 万次摊牌
npm run verify:short-deck   # 短牌：全部五张、七张牌 + 100 万次摊牌，与朴素参考实现对比
npm run verify:omaha        # 奥马哈：手写陷阱牌例 + 180 万次摊牌（4～6 张底牌，翻牌到河牌），与朴素参考实现对比
npm run bench
```

Node 24 单核结果；运行 `npm run bench` 可以在自己的电脑上测。

| | |
|---|---|
| 七张牌穷举 | 133,784,560 种，2.8 秒；各牌型数量和 4,824 种不同牌力全部吻合 |
| 与 pokersolver 对比 | 100 万手牌型、100 万次摊牌，0 处不一致 |
| `scoreHand`（七张） | 约每秒 2000 万手 |
| AA 对 KK 翻前精确胜率 | 1,712,304 种公共牌，约 80 毫秒；81.2555%，与 pokersolver 穷举结果完全相同 |
| 范围对范围 | 精确结果与逐个发法硬算一致到小数点后 12 位；AA 对随机手牌抽样 400 万次 85.22%（公认值 85.20%） |
| 短牌穷举 | 全部 376,992 种五张牌各牌型数量与组合数学值一致（1,404 种不同牌力）；全部 8,347,680 种七张牌和 100 万次摊牌与朴素参考实现对比，0 处不一致 |
| 短牌速度 | `scoreShortDeckHand` 约每秒 1900 万手；AA 对 KK 翻前精确胜率（201,376 种公共牌）约 12 毫秒，74.2576%，与朴素穷举结果完全相同 |
| 奥马哈对比 | 300 万次四张底牌河牌摊牌，另加 240 万次 4～6 张底牌在翻牌、转牌、河牌的摊牌，与逐个试遍「两张底牌 + 三张公共牌」组合的朴素参考实现对比，0 处不一致；13 个手写陷阱牌例全部通过 |
| 奥马哈速度 | `scoreOmahaHand` 约每秒 170 万手（4 + 5 张，每手 60 种组合）；AsAhKdQd 对 JcTc9h8h 翻前精确胜率（1,086,008 种公共牌）约 0.8 秒，55.4873%，与朴素穷举结果完全相同 |
| 测试覆盖率 | 代码行、函数 100% |

### 和其他 JavaScript 评估库对比

同一台机器、Node 24、单线程。100 万手随机七张牌（pokersolver 太慢，用 5 万手），每个库都用它文档里最快的函数，牌事先转成它自己的格式；测 5 次取中位数。在 2 万次测试摊牌里，每个库判出的赢家都和 holdem-core 一致。网页体积是只引入比牌函数时，打包压缩后的大小。

| 库 | 七张牌每秒 | 网页体积 | 加载后内存 |
|---|---|---|---|
| [@pokertools/evaluator](https://www.npmjs.com/package/@pokertools/evaluator) 2.1.2 | 约 3000 万 | 383 KB | 约 3 MB |
| [phe](https://www.npmjs.com/package/phe) 0.6.0 | 约 2600 万 | 382 KB | 约 3 MB |
| **holdem-core** | **约 2000 万** | **3.4 KB**（整个库 21 KB） | **约 1 MB** |
| [poker-evaluator](https://www.npmjs.com/package/poker-evaluator) 2.1.1 | 约 700 万 | 只能在 Node 用（124 MB 查找表文件） | 约 125 MB |
| [pokersolver](https://www.npmjs.com/package/pokersolver) 2.1.4 | 约 12 万 | 28 KB | 不到 1 MB |
| [poker-hand-evaluator](https://www.npmjs.com/package/poker-hand-evaluator) 1.0.1 | 只支持五张 | 98 KB | 约 1 MB |

两个查表型的评估库比 holdem-core 快 1.25～1.5 倍；holdem-core 放进网页小约 100 倍，而且同一个包里还有胜率、手牌范围、短牌、奥马哈和边池结算。自己跑这个对比（需要 Node 24）：

```sh
npm install --no-save phe@0.6.0 @pokertools/evaluator@2.1.2 poker-evaluator@2.1.1 poker-hand-evaluator@1.0.1
npm run bench:compare
```

## 需要完整的德州扑克平台？

holdem-core 由 **HoldemForge** 维护。我们还提供可自主部署的德州扑克俱乐部平台，包含多人牌桌、俱乐部、管理后台和 Docker 一键部署，仅限娱乐玩法，不含任何真钱功能。详见 [holdemforge.com](https://holdemforge.com)。

联系：[hello@holdemforge.com](mailto:hello@holdemforge.com) · Telegram [@holdemforge](https://t.me/holdemforge)

## 许可

[MIT](LICENSE) © HoldemForge
