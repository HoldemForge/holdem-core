// Builds the holdem-core site in site-dist/: the playground in three languages (/, /zh/, /zh-hant/)
// next to the API reference that `typedoc` writes to site-dist/api/. Served at
// https://holdemforge.github.io/holdem-core/ (copied into the HoldemForge.github.io repository).
// Usage: npm run site   (builds the library, runs typedoc, then this script)
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'site-dist');
const BASE = 'https://holdemforge.github.io/holdem-core/';
const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));

const LANGS = {
  en: {
    path: '', hreflang: 'en', htmlLang: 'en',
    title: 'holdem-core playground: poker hand evaluator, equity calculator and side pots in your browser',
    desc: 'Try holdem-core, the zero-dependency TypeScript poker library, in your browser: evaluate Texas Hold\'em, Short Deck and Omaha hands, calculate equity and settle side pots.',
    h1: 'holdem-core playground',
    intro: 'holdem-core is a zero-dependency poker library for TypeScript and JavaScript. Pick some cards and try it here: evaluate hands, calculate equity and settle side pots for Texas Hold\'em, Short Deck and Omaha. Everything runs in your browser, on the same code you install from npm.',
    reset: 'Back to the example', api: 'API reference', games: { holdem: 'Texas Hold\'em', 'short-deck': 'Short Deck', omaha: 'Omaha' }, game: 'Game',
    evH: 'Evaluate a hand', evDesc: 'Pick cards to see the best five-card hand and its name.',
    eqH: 'Equity', eqDesc: 'Each hand\'s chance of winning, counted exactly when the runouts are few enough and simulated otherwise.',
    spH: 'Side pots', spDesc: 'Builds the main and side pots from what each player put in, then pays them out to the best hands.',
    footer: 'Made by <a href="https://holdemforge.com/">HoldemForge</a> · MIT licence · version {v}',
    s: { hole: 'Hole cards', board: 'Board', boardOptional: 'Board (optional)', pick: 'pick a card', needOmaha: 'Pick 4 hole cards and at least 3 board cards.', needFive: 'Pick {n} more: a hand needs at least five cards.', needHands: 'Pick every player\'s hole cards.', needBoard: 'Pick all five board cards.', addPlayer: '+ Add a player', remove: 'Remove this player', name: 'Name', fold: 'Folded', chipsUnit: 'put in', sameName: 'Two players have the same name.', pickerRemove: 'Remove this card', pickerDone: 'Done', close: 'Close', error: 'Check the input: ', code: 'The same in code', bestFive: 'Best five cards', calculating: 'Calculating…', player: 'Player', hand: 'Hand', equity: 'Equity', win: 'Win', tie: 'Tie',
      exact: 'Exact: all {n} runouts, {ms} ms', monteCarlo: 'Monte Carlo: {n} runouts, {ms} ms', mainPot: 'Main pot', sidePot: 'Side pot', pot: 'Pot', amount: 'Amount', eligible: 'Eligible', winners: 'Winners', paid: 'Put in', won: 'Won', net: 'Net', badLine: 'Cannot read this line:' },
  },
  zh: {
    path: 'zh/', hreflang: 'zh-Hans', htmlLang: 'zh-CN',
    title: 'holdem-core 在线试用：德州扑克比牌、胜率计算和边池结算',
    desc: '在浏览器里试用开源扑克库 holdem-core：德州扑克、短牌、奥马哈的比牌、胜率计算和边池结算。零依赖，TypeScript 编写。',
    h1: 'holdem-core 在线试用',
    intro: 'holdem-core 是一个零依赖的开源扑克库，用 TypeScript 编写，JavaScript 项目也能直接用。在这里点选扑克牌就能直接试：比牌、算胜率、结算边池，支持德州扑克、短牌和奥马哈。所有计算都在你的浏览器里完成，用的就是 npm 上发布的同一份代码。',
    reset: '换回示例', api: '接口文档（英文）', games: { holdem: '德州扑克', 'short-deck': '短牌', omaha: '奥马哈' }, game: '玩法',
    evH: '比牌', evDesc: '选好牌，马上给出最好的五张和牌型。',
    eqH: '胜率', eqDesc: '每手牌的胜率：发牌可能不多时逐一精确计算，太多时用模拟估算。',
    spH: '边池结算', spDesc: '按每人投入的筹码分出主池和边池，再分给牌最大的人。',
    footer: '由 <a href="https://holdemforge.com/zh/">HoldemForge</a> 出品 · MIT 许可 · 版本 {v}',
    s: { names: { 'High Card': '高牌', 'Pair': '一对', 'Two Pair': '两对', 'Three of a Kind': '三条', 'Straight': '顺子', 'Flush': '同花', 'Full House': '葫芦', 'Four of a Kind': '四条', 'Straight Flush': '同花顺', 'Royal Flush': '皇家同花顺' }, hole: '底牌', board: '公共牌', boardOptional: '公共牌（可不选）', pick: '选一张牌', needOmaha: '请选 4 张底牌和至少 3 张公共牌。', needFive: '还差 {n} 张：至少 5 张牌才能比牌。', needHands: '请选好每位玩家的底牌。', needBoard: '请选齐 5 张公共牌。', addPlayer: '+ 加一位玩家', remove: '移除这位玩家', name: '名字', fold: '弃牌', chipsUnit: '投入', sameName: '有两位玩家名字相同。', pickerRemove: '移除这张', pickerDone: '完成', close: '关闭', error: '输入有误：', code: '对应的代码', bestFive: '最好的五张', calculating: '正在计算…', player: '玩家', hand: '手牌', equity: '胜率', win: '赢', tie: '平分',
      exact: '精确计算：全部 {n} 种发牌，用时 {ms} 毫秒', monteCarlo: '模拟估算：{n} 次发牌，用时 {ms} 毫秒', mainPot: '主池', sidePot: '边池', pot: '底池', amount: '金额', eligible: '可以分的人', winners: '赢家', paid: '投入', won: '赢得', net: '净输赢', badLine: '这一行看不懂：' },
  },
  'zh-hant': {
    path: 'zh-hant/', hreflang: 'zh-Hant', htmlLang: 'zh-Hant',
    title: 'holdem-core 線上試用：德州撲克比牌、勝率計算和邊池結算',
    desc: '在瀏覽器裡試用開源撲克函式庫 holdem-core：德州撲克、短牌、奧馬哈的比牌、勝率計算和邊池結算。零依賴，TypeScript 撰寫。',
    h1: 'holdem-core 線上試用',
    intro: 'holdem-core 是一個零依賴的開源撲克函式庫，用 TypeScript 撰寫，JavaScript 專案也能直接用。在這裡點選撲克牌就能直接試：比牌、算勝率、結算邊池，支援德州撲克、短牌和奧馬哈。所有計算都在你的瀏覽器裡完成，用的就是 npm 上發布的同一份程式碼。',
    reset: '換回範例', api: 'API 文件（英文）', games: { holdem: '德州撲克', 'short-deck': '短牌', omaha: '奧馬哈' }, game: '玩法',
    evH: '比牌', evDesc: '選好牌，馬上給出最好的五張和牌型。',
    eqH: '勝率', eqDesc: '每手牌的勝率：發牌可能不多時逐一精確計算，太多時用模擬估算。',
    spH: '邊池結算', spDesc: '按每人投入的籌碼分出主池和邊池，再分給牌最大的人。',
    footer: '由 <a href="https://holdemforge.com/zh-hant/">HoldemForge</a> 出品 · MIT 授權 · 版本 {v}',
    s: { names: { 'High Card': '高牌', 'Pair': '一對', 'Two Pair': '兩對', 'Three of a Kind': '三條', 'Straight': '順子', 'Flush': '同花', 'Full House': '葫蘆', 'Four of a Kind': '四條', 'Straight Flush': '同花順', 'Royal Flush': '皇家同花順' }, hole: '底牌', board: '公共牌', boardOptional: '公共牌（可不選）', pick: '選一張牌', needOmaha: '請選 4 張底牌和至少 3 張公共牌。', needFive: '還差 {n} 張：至少 5 張牌才能比牌。', needHands: '請選好每位玩家的底牌。', needBoard: '請選齊 5 張公共牌。', addPlayer: '+ 加一位玩家', remove: '移除這位玩家', name: '名字', fold: '棄牌', chipsUnit: '投入', sameName: '有兩位玩家名字相同。', pickerRemove: '移除這張', pickerDone: '完成', close: '關閉', error: '輸入有誤：', code: '對應的程式碼', bestFive: '最好的五張', calculating: '正在計算…', player: '玩家', hand: '手牌', equity: '勝率', win: '贏', tie: '平分',
      exact: '精確計算：全部 {n} 種發牌，用時 {ms} 毫秒', monteCarlo: '模擬估算：{n} 次發牌，用時 {ms} 毫秒', mainPot: '主池', sidePot: '邊池', pot: '底池', amount: '金額', eligible: '可以分的人', winners: '贏家', paid: '投入', won: '贏得', net: '淨輸贏', badLine: '這一行看不懂：' },
  },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const gameSelect = (id, L, value = 'holdem') => `<select id="${id}">${Object.entries(L.games).map(([k, v]) => `<option value="${k}"${k === value ? ' selected' : ''}>${v}</option>`).join('')}</select>`;

function page(key) {
  const L = LANGS[key], url = BASE + L.path;
  const alternates = Object.values(LANGS).map((o) => `<link rel="alternate" hreflang="${o.hreflang}" href="${BASE + o.path}">`).join('\n')
    + `\n<link rel="alternate" hreflang="x-default" href="${BASE}">`;
  const nav = Object.entries(LANGS).map(([k, o]) => `<a href="/holdem-core/${o.path}"${k === key ? ' aria-current="page"' : ''}>${{ en: 'English', zh: '简体中文', 'zh-hant': '繁體中文' }[k]}</a>`).join('');
  const ld = { '@context': 'https://schema.org', '@type': 'SoftwareSourceCode', name: 'holdem-core', description: L.desc, url,
    codeRepository: 'https://github.com/HoldemForge/holdem-core', programmingLanguage: 'TypeScript', runtimePlatform: 'Node.js, browsers', license: 'https://opensource.org/licenses/MIT', version,
    author: { '@type': 'Organization', name: 'HoldemForge', url: 'https://holdemforge.com/' } };
  return `<!doctype html>
<html lang="${L.htmlLang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(L.title)}</title>
<meta name="description" content="${esc(L.desc)}">
<link rel="canonical" href="${url}">
${alternates}
<meta property="og:title" content="${esc(L.title)}">
<meta property="og:description" content="${esc(L.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:type" content="website">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/holdem-core/playground.css?v=${version}">
<script type="application/ld+json">${JSON.stringify(ld)}</script>
<script type="application/json" id="strings">${JSON.stringify(L.s)}</script>
<script type="module" src="/holdem-core/playground.js?v=${version}"></script>
</head>
<body>
<header>
  <a class="brand" href="/holdem-core/${L.path}"><img src="/logo-dark-bg.svg" alt="HoldemForge" width="150" height="40"><span>holdem-core</span></a>
  <nav>${nav}<a href="/holdem-core/api/">${L.api}</a><a href="https://github.com/HoldemForge/holdem-core">GitHub</a><a href="https://www.npmjs.com/package/holdem-core">npm</a></nav>
</header>
<main>
<h1>${L.h1}</h1>
<p class="intro">${L.intro}</p>
<pre class="install"><code>npm install holdem-core</code></pre>

<section aria-labelledby="ev-h">
  <h2 id="ev-h">${L.evH}</h2>
  <p class="desc">${L.evDesc}</p>
  <div class="grid">
    <div>
      <div class="field gamefield"><label for="ev-game">${L.game}</label>${gameSelect('ev-game', L)}</div>
      <div id="ev-slots" class="slotbox"></div>
      <button type="button" class="ghost" id="ev-reset">${L.reset}</button>
    </div>
    <div class="out" id="ev-out" aria-live="polite"></div>
  </div>
</section>

<section aria-labelledby="eq-h">
  <h2 id="eq-h">${L.eqH}</h2>
  <p class="desc">${L.eqDesc}</p>
  <div class="grid">
    <div>
      <div class="field gamefield"><label for="eq-game">${L.game}</label>${gameSelect('eq-game', L)}</div>
      <div id="eq-slots" class="slotbox"></div>
      <button type="button" class="ghost" id="eq-reset">${L.reset}</button>
    </div>
    <div class="out" id="eq-out" aria-live="polite"></div>
  </div>
</section>

<section aria-labelledby="sp-h">
  <h2 id="sp-h">${L.spH}</h2>
  <p class="desc">${L.spDesc}</p>
  <div class="grid">
    <div>
      <div class="field gamefield"><label for="sp-game">${L.game}</label>${gameSelect('sp-game', L)}</div>
      <div id="sp-slots" class="slotbox"></div>
      <button type="button" class="ghost" id="sp-reset">${L.reset}</button>
    </div>
    <div class="out" id="sp-out" aria-live="polite"></div>
  </div>
</section>
</main>
<dialog id="picker" class="picker" aria-labelledby="picker-title">
  <div class="picker-head"><h2 id="picker-title"></h2><div id="picker-mini" class="picker-mini"></div><button type="button" id="picker-x" class="picker-x" aria-label="${L.s.close}">×</button></div>
  <div id="picker-deck" class="deck"></div>
  <div class="picker-foot"><button type="button" id="picker-remove" class="ghost">${L.s.pickerRemove}</button><button type="button" id="picker-done">${L.s.pickerDone}</button></div>
</dialog>
<footer>${L.footer.replace('{v}', version)}</footer>
</body>
</html>
`;
}

mkdirSync(OUT, { recursive: true });
for (const key of Object.keys(LANGS)) {
  const dir = join(OUT, LANGS[key].path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), page(key));
  console.log(`site-dist/${LANGS[key].path}index.html`);
}
copyFileSync(join(ROOT, 'dist', 'index.js'), join(OUT, 'holdem-core.js'));
for (const f of ['playground.js', 'playground.css']) copyFileSync(join(ROOT, 'site', f), join(OUT, f));
console.log('site-dist/holdem-core.js, playground.js, playground.css');
