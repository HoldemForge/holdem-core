# holdem-core

**快速、零依赖的德州扑克工具库（TypeScript / JavaScript）。**
牌的解析、无偏洗牌、5–7 张牌型判断、精确胜率、边池结算——并且做了穷举验证。

[English](README.md)

```ts
import { parseCards, evaluateHand, calculateEquity, settlePots } from 'holdem-core';

evaluateHand(parseCards('Kh Kd Ks Tc Td 2s 3h')).description;
// → "Full House, Kings full of Tens"（葫芦，三条 K 带一对 10）

calculateEquity([parseCards('As Ah'), parseCards('Kd Kc')]).players[0].equity;
// → 0.812555…（精确值，穷举全部 1,712,304 种公共牌，约 75 毫秒）

settlePots(
  [{ id: 'alice', amount: 50 }, { id: 'bob', amount: 100 }, { id: 'carol', amount: 100 }],
  { scores: { alice: 900, bob: 500, carol: 700 } },
).payouts;
// → { alice: 150, bob: 0, carol: 100 }（主池归 Alice，边池归 Carol）
```

## 特点

- **结果对，而且有证明。** CI 里穷举全部 **133,784,560** 种七张牌组合，各牌型数量与公认的组合数学结果完全一致；随机 100 万手牌、100 万次摊牌比大小，与 [pokersolver](https://www.npmjs.com/package/pokersolver) 结果 0 处不一致。
- **快。** 单核每秒约 **2000 万** 次七张牌判断；不枚举 21 种组合、不分配内存、不需要几十 MB 的查找表（启动时生成约 24 KB）。
- **够真实牌局用。** 边池、弃牌玩家的筹码、没人跟的下注退回、平分时的零头规则都处理了；每次结算都校验「所有人输赢合计为 0」。
- **默认安全。** 洗牌用 `crypto.getRandomValues` + 拒绝采样，没有取模偏差；另有可固定种子的随机源，给测试和回放用。
- **小而带类型。** 零运行依赖，同时提供 ESM 和 CommonJS，自带类型声明；在 Node 20 / 22 / 24 上测试，只用标准 Web API，也能在现代浏览器里运行。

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
- **结算**：`settlePots(contributions, { scores, oddChipOrder })` 算出主池、边池、每池赢家和每人净输赢。

## 验证与性能

```sh
npm test                    # 单元测试 + 性质测试，含全部 2,598,960 种五张牌
npm run verify:exhaustive   # 全部 133,784,560 种七张牌
npm run verify:crosscheck   # 与 pokersolver 对比 100 万手 + 100 万次摊牌
npm run bench
```

Node 24、Apple M5 上的结果：

| | |
|---|---|
| 七张牌穷举 | 133,784,560 种，2.8 秒；各牌型数量和 4,824 种不同牌力全部吻合 |
| 与 pokersolver 对比 | 100 万手牌型、100 万次摊牌，0 处不一致 |
| `scoreHand`（七张） | 约每秒 2000 万手（pokersolver 约每秒 12 万手，慢约 166 倍） |
| AA 对 KK 翻前精确胜率 | 1,712,304 种公共牌，74 毫秒；81.2555%，与 pokersolver 穷举结果完全相同 |
| 测试覆盖率 | 代码行、函数 100% |

## 需要完整的德州扑克平台？

holdem-core 由 **HoldemForge** 维护。HoldemForge 也提供可自行部署的德州扑克俱乐部平台：多人牌桌、俱乐部、管理后台、Docker 一键部署，面向娱乐玩法（没有任何真钱功能）。详见 [holdemforge.com](https://holdemforge.com)。

联系：[hello@holdemforge.com](mailto:hello@holdemforge.com) · Telegram [@holdemforge](https://t.me/holdemforge)

## 许可

[MIT](LICENSE) © HoldemForge
