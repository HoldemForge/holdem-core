# holdem-core

**快速、零依赖的德州扑克工具库（TypeScript / JavaScript），内置短牌（Short Deck / 6+ 德州）。**
提供牌面解析、无偏洗牌、5–7 张牌型判断、手牌范围、精确胜率和边池结算，全部经过穷举验证。

[English](README.md)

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
- **速度快。** 单核每秒约 **2000 万** 次七张牌判断：无需枚举 21 种组合，计算过程零内存分配，也不依赖几十 MB 的查找表（启动时仅生成约 32 KB）。
- **覆盖真实牌局。** 边池、弃牌玩家已投入的筹码、无人跟注时的退还、平分时的零头分配都已处理；每次结算都会校验所有人输赢合计为零。
- **支持手牌范围。** 通用写法（`QQ+`、`AKs`、`T9s-65s`、`random`），自动扣除撞牌；范围对范围的胜率能穷举时给精确值，并与逐个发法硬算的结果核对一致。
- **支持短牌。** 6+ 德州按自己的规则来：36 张牌、同花大于葫芦、A-6-7-8-9 是最小的顺子；比牌、发牌、胜率、手牌范围都能用。全部 8,347,680 种七张牌都与一个独立写的朴素判牌程序核对过。
- **默认安全。** 洗牌使用 `crypto.getRandomValues` 加拒绝采样，没有取模偏差；另提供可固定种子的随机源，供测试和回放使用。
- **轻量，自带类型。** 零运行时依赖，同时提供 ESM 和 CommonJS 两种格式，附完整类型声明；已在 Node 20 / 22 / 24 上测试，只用标准 Web API，在现代浏览器中也能直接运行。

## 安装

```sh
npm install holdem-core
```

## 用法

完整示例见 [英文说明](README.md#usage)，要点：

- **牌**：`0..51` 的整数（`点数 * 4 + 花色`）。`parseCards('As Kd 10h Q♠')` 解析，`formatCards` 显示。
- **洗牌发牌**：`new Deck()` 用安全随机数洗牌，`deck.deal(n)` 发牌；`new Deck(createSeededRandom('种子'))` 每次顺序相同，只用于测试和回放。
- **比牌**：`scoreHand(cards)` 返回可直接比较的整数（越大越强，相等即平分）；`evaluateHand` 额外给出牌型名称、描述和组成的五张牌。
- **胜率**：`calculateEquity(hands, { board, dead })`，能穷举时给精确值，否则自动蒙特卡洛。
- **手牌范围**：`parseRange('QQ+, AKs')` 展开成具体手牌（22 手）；写法有 `QQ`、`AKs` / `AKo` / `AK`、`QQ+`、`ATs+`、`99-66`、`KTs-K8s`、`T9s-65s`、`AsKs`、`random`。`calculateRangeEquity(['QQ+, AKs', 'JJ-99, AQs'], { board })` 算范围对范围的胜率：每种不撞牌的发法等概率，与公共牌、死牌撞的手牌自动去掉；能穷举时给精确值（`exactLimit` 按「发法数 × 公共牌种数」算），否则随机抽样。人多且范围重叠多时抽样会变慢（9 人全随机手牌、默认 20 万次约 2 秒）。
- **短牌（6+ 德州）**：36 张牌（去掉 2～5），同花大于葫芦，顺子仍大于三条，A-6-7-8-9 是最小的顺子（按 9 高算，比 6-7-8-9-T 小）。`new ShortDeck()` 洗牌发牌；`scoreShortDeckHand(cards)` 返回可直接比较的整数，`evaluateShortDeckHand(cards)` 给出牌型名称、描述和五张牌（如 `Ah 6d 7c 8s 9h Kd Kc` →「Straight, Nine-high」）；胜率和范围加 `{ game: 'short-deck' }`，如 `calculateEquity([AA, KK], { game: 'short-deck' })` 翻前精确值 74.2576%（201,376 种公共牌，约 12 毫秒），`parseRange('random', { game: 'short-deck' })` 为 630 手。短牌分数自成一档（都大于任何德州分数），只能和短牌分数比；`categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 两种都能用。短牌里出现 2～5 的牌会报 `CARD_NOT_IN_DECK`，范围写法里出现会报 `INVALID_RANGE`。少数牌室规定三条大于顺子，这种规则暂不支持。
- **结算**：`settlePots(contributions, { scores, oddChipOrder })` 算出主池、边池、每池赢家和每人净输赢。

## 验证与性能

```sh
npm test                    # 单元测试 + 性质测试，含全部 2,598,960 种五张牌
npm run verify:exhaustive   # 全部 133,784,560 种七张牌
npm run verify:crosscheck   # 与 pokersolver 对比 100 万手 + 100 万次摊牌
npm run verify:short-deck   # 短牌：全部五张、七张牌 + 100 万次摊牌，与朴素参考实现对比
npm run bench
```

Node 24、Apple M5 上的结果：

| | |
|---|---|
| 七张牌穷举 | 133,784,560 种，2.8 秒；各牌型数量和 4,824 种不同牌力全部吻合 |
| 与 pokersolver 对比 | 100 万手牌型、100 万次摊牌，0 处不一致 |
| `scoreHand`（七张） | 约每秒 2000 万手（pokersolver 约每秒 12 万手，慢约 166 倍） |
| AA 对 KK 翻前精确胜率 | 1,712,304 种公共牌，约 80 毫秒；81.2555%，与 pokersolver 穷举结果完全相同 |
| 范围对范围 | 精确结果与逐个发法硬算一致到小数点后 12 位；AA 对随机手牌抽样 400 万次 85.22%（公认值 85.20%） |
| 短牌穷举 | 全部 376,992 种五张牌各牌型数量与组合数学值一致（1,404 种不同牌力）；全部 8,347,680 种七张牌和 100 万次摊牌与朴素参考实现对比，0 处不一致 |
| 短牌速度 | `scoreShortDeckHand` 约每秒 1900 万手；AA 对 KK 翻前精确胜率（201,376 种公共牌）约 12 毫秒，74.2576%，与朴素穷举结果完全相同 |
| 测试覆盖率 | 代码行、函数 100% |

## 需要完整的德州扑克平台？

holdem-core 由 **HoldemForge** 维护。我们还提供可自主部署的德州扑克俱乐部平台，包含多人牌桌、俱乐部、管理后台和 Docker 一键部署，仅限娱乐玩法，不含任何真钱功能。详见 [holdemforge.com](https://holdemforge.com)。

联系：[hello@holdemforge.com](mailto:hello@holdemforge.com) · Telegram [@holdemforge](https://t.me/holdemforge)

## 许可

[MIT](LICENSE) © HoldemForge
