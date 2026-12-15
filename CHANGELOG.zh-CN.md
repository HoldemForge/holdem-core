# 更新记录

本项目所有值得一提的改动都记在这里，版本号遵循[语义化版本](https://semver.org/lang/zh-CN/)。[English](CHANGELOG.md) · [繁體中文](CHANGELOG.zh-Hant.md)

## 1.0.0 — 接口稳定

- 从这个版本起接口稳定：以后会让现有代码出错的改动，只会出现在新的主版本里。库的代码和 0.4.1 相同。
- npm 页面改为显示英文说明；简体、繁体中文说明改名为 `README_zh-CN.md`、`README_zh-Hant.md`。

## 0.4.1 — 文档

- 库的代码没有改动。说明里加了和另外 5 个 JavaScript 比牌库的速度、网页体积和内存对比，以及复现用的脚本（`npm run bench:compare`）。npm 页面换成最新的说明。

## 0.4.0 — 奥马哈

- 比牌：新增 `scoreOmahaHand(hole, board)`（零内存分配）、`evaluateOmahaHand` 和 `compareOmahaHands`。奥马哈必须**正好用 2 张底牌 + 3 张公共牌**组牌，牌型大小同德州；支持 4、5、6 张底牌，公共牌 3～5 张。分数就是实际组成的那五张牌的德州分数，所以 `categoryOf`、`handName`、`describeScore`、`winners`、`settlePots` 不用改就能用。`evaluateOmahaHand` 返回 `OmahaHandResult`，还会列出用了哪两张底牌、哪三张公共牌。
- 胜率：`calculateEquity` 新增选项 `game: 'omaha'`（默认仍是 `'holdem'`），每人底牌张数必须相同（4～6 张）。`exactLimit` 和 `iterations` 用法不变；默认上限下奥马哈任何局面都能穷举，两人翻前共 1,086,008 种公共牌。
- 手牌范围：范围写法只能描述两张底牌，所以 `parseRange` 和 `calculateRangeEquity` 遇到 `game: 'omaha'` 会报 `INVALID_ARGUMENT`。
- 类型：`Game` 现在是 `'holdem' | 'short-deck' | 'omaha'`；如果你的代码对每种 `Game` 分支处理，要补上奥马哈。
- 验证：`npm run verify:omaha` 用手写的陷阱牌例和随机摊牌（河牌 4 张底牌，外加翻牌、转牌、河牌各阶段 4～6 张底牌），与一个逐个试遍「两张底牌 + 三张公共牌」所有组合的独立朴素程序核对；这个朴素程序本身先用全部 2,598,960 种五张牌核过。持续集成和发版流程都会跑。
- 德州和短牌不变：所有已有函数对同样的输入返回同样的结果。唯一的变化是 `game` 写错时的报错信息里多列了 `"omaha"`。

## 0.3.0 — 短牌（6+ 德州）

- 比牌：新增 `scoreShortDeckHand`（零内存分配，5～7 张）、`evaluateShortDeckHand` 和 `compareShortDeckHands`，用于 36 张牌的短牌：同花大于葫芦，顺子仍大于三条，A-6-7-8-9 是最小的顺子（按 9 高算）。短牌分数自成一档，比任何德州分数都大；`categoryOf`、`handName`、`describeScore` 两种都能读。
- 牌堆：新增 `createShortDeck` 和 `ShortDeck`（去掉 2～5 的 `Deck`）。
- 胜率和手牌范围：`calculateEquity`、`calculateRangeEquity`、`parseRange` 新增选项 `game: 'short-deck'`（默认 `'holdem'`）。短牌里 `random` 是 630 手；AA 对 KK 翻前精确值 74.2576%，穷举 201,376 种公共牌。
- 报错：新增 `CARD_NOT_IN_DECK`，短牌里传入 2～5 时报；范围写法里出现 2～5 报 `INVALID_RANGE`。
- 验证：`npm run verify:short-deck` 把全部 376,992 种五张牌与组合数学算出的各牌型数量核对，再把全部 8,347,680 种七张牌和 100 万次随机摊牌与一个独立的朴素判牌程序（21 种五张组合里取最大）核对；持续集成会跑。
- 德州不变：所有已有函数对同样的输入返回同样的结果。
- npm 包主页改为基于本库的免费在线胜率计算器（https://holdemforge.com/poker-odds-calculator/）。

## 0.2.0 — 手牌范围

- 范围：`parseRange` 读取通用写法——`QQ`、`AKs` / `AKo` / `AK`、`QQ+`、`ATs+`、`99-66`、`KTs-K8s`、`T9s-65s`、`AsKs` 这样的具体手牌，以及 `random`——展开成不重复的具体两张牌；`comboClass` 给出一手牌属于哪一类（如 `"AKs"`）。
- 胜率：`calculateRangeEquity` 支持 2～10 个范围对抗，可去掉公共牌和死牌。每种不撞牌的发法概率相同；「发法数 × 公共牌种数」在 `exactLimit` 以内时穷举，否则随机抽样（可固定种子）。穷举结果与逐个发法硬算的结果一致到小数点后 12 位。
- 报错：新增 `INVALID_RANGE`。
- `calculateEquity` 与范围计算共用同一套摊牌统计，结果不变。
- 发版改为从 GitHub Actions 暂存到 npm（Trusted Publishing，带来源证明），维护者用两步验证批准后才公开。

## 0.1.0 — 首个版本

- 牌：解析（`"As"`、`"10h"`、`"K♠"`）、显示、点数和花色工具函数、重复牌检查。
- 随机数：基于 `crypto.getRandomValues` 加拒绝采样的安全随机源；可固定种子的 xoshiro128** 随机源，供测试和回放。
- 牌堆：无偏 Fisher–Yates 洗牌 `shuffle` / `shuffled`，可排除指定牌的 `Deck`。
- 比牌：5～7 张牌零内存分配的 `scoreHand`，`evaluateHand` 给出最大的五张牌和牌型描述，以及比较工具函数。
- 胜率：200 万种公共牌以内穷举，超过则蒙特卡洛；支持公共牌、死牌，2～10 人。
- 底池：主池和边池、弃牌玩家已投入的筹码、无人跟注时的退还、平分零头的分配顺序；每次结算输赢合计为零。
- 验证：穷举全部 133,784,560 种七张牌；与 pokersolver 对比 100 万手牌；结算有性质测试。
