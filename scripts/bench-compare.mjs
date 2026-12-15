/**
 * Compare holdem-core with other JavaScript hand evaluators. Needs Node 24 (for @pokertools/evaluator).
 *
 *   npm install --no-save phe@0.6.0 @pokertools/evaluator@2.1.2 poker-evaluator@2.1.1 poker-hand-evaluator@1.0.1
 *   npm run bench:compare
 *
 * pokersolver is already a dev dependency. holdem-core is measured from dist/ (the build that is published).
 * 1. Correctness: on 20,000 showdowns (two hands sharing a board) every library must pick the same winner as holdem-core.
 * 2. Speed: each library in its own process, one thread, on the same seeded hands; each is called through its fastest
 *    documented function with the cards already converted to its own format (conversion is not timed); one warm-up
 *    pass, then the median of 5 timed passes.
 * 3. Memory: resident memory added by loading the library and evaluating one hand.
 * 4. Browser size: minified bundle when only the evaluator is imported (esbuild, which tsup already installs).
 */
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const SCRIPT = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(SCRIPT), '..');
const DIST = pathToFileURL(path.join(ROOT, 'dist/index.js')).href;
const LIBS = ['holdem-core', '@pokertools/evaluator', 'phe', 'poker-evaluator', 'pokersolver', 'poker-hand-evaluator'];

// Same hands in every process: a seeded generator (mulberry32) and a partial Fisher-Yates shuffle.
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const DECK = [];
for (const r of 'AKQJT98765432') for (const s of 'shdc') DECK.push(r + s);
function deal(random, cards) {
  const d = DECK.slice();
  for (let k = 0; k < cards; k++) {
    const j = k + Math.floor(random() * (52 - k));
    [d[k], d[j]] = [d[j], d[k]];
  }
  return d.slice(0, cards);
}

// Each adapter: prep(cardStrings) → the library's own input; score(input) → a number; better: +1 if higher wins, -1 if lower wins.
async function adapter(lib) {
  switch (lib) {
    case 'holdem-core': {
      const hc = await import(DIST);
      return { cards: [5, 7], prep: (h) => hc.parseCards(h.join(' ')), score: hc.scoreHand, better: 1 };
    }
    case 'phe': {
      const phe = require('phe');
      return { cards: [5, 7], prep: (h) => phe.cardCodes(h), score: phe.evaluateCardCodes, better: -1 };
    }
    case '@pokertools/evaluator': {
      const pt = await import('@pokertools/evaluator');
      return { cards: [5, 7], prep: (h) => pt.getCardCodes(h), score: pt.evaluate, better: -1 };
    }
    case 'poker-evaluator': {
      const pe = require('poker-evaluator');
      const { DECK: codes } = require('poker-evaluator/lib/constants');
      return { cards: [5, 7], prep: (h) => h.map((c) => codes[c.toLowerCase()]), score: (h) => pe.evalHand(h).value, better: 1 };
    }
    case 'pokersolver': {
      const { Hand } = require('pokersolver');
      // .rank is only the category, so showdowns use Hand.winners; speed uses Hand.solve, the call that does the work.
      return { cards: [5, 7], prep: (h) => h, score: (h) => Hand.solve(h).rank, compare: (a, b) => { const x = Hand.solve(a), y = Hand.solve(b); const w = Hand.winners([x, y]); return w.length === 2 ? 0 : w[0] === x ? 1 : -1; } };
    }
    case 'poker-hand-evaluator': {
      const PokerHand = require('poker-hand-evaluator');
      return { cards: [5], prep: (h) => h.map((c) => c.toUpperCase()).join(' '), score: (h) => new PokerHand(h).getScore(), better: -1 };
    }
  }
  throw new Error(`unknown library ${lib}`);
}

const [mode, lib] = process.argv.slice(2);

if (mode === 'speed') {
  const a = await adapter(lib);
  const random = seeded(20261215);
  const count = lib === 'pokersolver' ? 50_000 : 1_000_000;
  const input = Array.from({ length: count }, () => a.prep(deal(random, 7)));
  let sink = 0;
  const pass = () => { for (const h of input) sink ^= a.score(h); };
  pass();
  const rates = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    pass();
    rates.push((count / (performance.now() - t0)) * 1000);
  }
  rates.sort((x, y) => x - y);
  console.log(JSON.stringify({ rate: rates[2], sink: sink & 1 }));
} else if (mode === 'memory') {
  globalThis.gc();
  const before = process.memoryUsage().rss;
  const a = await adapter(lib);
  a.score(a.prep(['As', 'Ks', 'Qs', 'Js', 'Ts', '2c', '3d'].slice(0, a.cards.at(-1))));
  globalThis.gc();
  console.log(JSON.stringify({ mb: (process.memoryUsage().rss - before) / 1048576 }));
} else {
  const available = [];
  for (const l of LIBS) {
    try { await adapter(l); available.push(l); } catch { console.log(`${l}: not installed, skipped (see the install line at the top of this file)`); }
  }

  // 1. Correctness against holdem-core
  const ref = await adapter('holdem-core');
  const sign = (x) => (x > 0 ? 1 : x < 0 ? -1 : 0);
  const outcome = (a, x, y) => (a.compare ? a.compare(x, y) : sign((a.score(a.prep(x)) - a.score(a.prep(y))) * a.better));
  console.log('Same winner as holdem-core on 20,000 showdowns:');
  for (const l of available.filter((x) => x !== 'holdem-core')) {
    const a = await adapter(l);
    const cards = a.cards.at(-1);
    const random = seeded(777);
    let same = 0;
    for (let i = 0; i < 20_000; i++) {
      const d = deal(random, cards + 2);
      const board = d.slice(4);
      const x = [d[0], d[1], ...board], y = [d[2], d[3], ...board];
      if (outcome(a, x, y) === outcome(ref, x, y)) same++;
    }
    console.log(`  ${l.padEnd(24)} ${same.toLocaleString('en-US')} / 20,000 (${cards} cards)`);
  }

  // 4. Browser size
  const sizes = {};
  let esbuild = null;
  try { esbuild = await import('esbuild'); } catch { /* sizes are skipped */ }
  const entries = {
    'holdem-core': `import { scoreHand, parseCards } from ${JSON.stringify(path.join(ROOT, 'dist/index.js'))}; globalThis.r = scoreHand(parseCards('As Ks Qs Js Ts 2c 3d'));`,
    'holdem-core (whole library)': `export * from ${JSON.stringify(path.join(ROOT, 'dist/index.js'))};`,
    phe: `import phe from 'phe'; globalThis.r = phe.evaluateCardCodes(phe.cardCodes(['As','Ks','Qs','Js','Ts','2c','3d']));`,
    '@pokertools/evaluator': `import { evaluate, getCardCodes } from '@pokertools/evaluator'; globalThis.r = evaluate(getCardCodes(['As','Ks','Qs','Js','Ts','2c','3d']));`,
    'poker-evaluator': `import pe from 'poker-evaluator'; globalThis.r = pe.evalHand(['As','Ks','Qs','Js','Ts','2c','3d']);`,
    pokersolver: `import ps from 'pokersolver'; globalThis.r = ps.Hand.solve(['As','Ks','Qs','Js','Ts','2c','3d']).rank;`,
    'poker-hand-evaluator': `import PokerHand from 'poker-hand-evaluator'; globalThis.r = new PokerHand('AS KS QS JS TS').getScore();`,
  };
  for (const [name, contents] of Object.entries(esbuild ? entries : {})) {
    if (!available.includes(name.replace(' (whole library)', ''))) continue;
    try {
      const out = await esbuild.build({ stdin: { contents, resolveDir: ROOT }, bundle: true, minify: true, platform: 'browser', format: 'esm', write: false, logLevel: 'silent' });
      sizes[name] = `${(out.outputFiles[0].contents.length / 1024).toFixed(1)} KB`;
    } catch {
      sizes[name] = 'Node only';
    }
  }

  // 2 and 3. Speed and memory, one process per library
  const child = (args) => JSON.parse(spawnSync(process.execPath, ['--expose-gc', SCRIPT, ...args], { encoding: 'utf8' }).stdout.trim().split('\n').at(-1));
  console.log(`\nNode ${process.version}, one thread. 7-card hands per second (median of 5 runs):`);
  console.log(`  ${'Library'.padEnd(24)} ${'7-card hands/s'.padStart(16)} ${'Browser size'.padStart(14)} ${'Memory'.padStart(10)}`);
  for (const l of available) {
    const a = await adapter(l);
    const speed = a.cards.includes(7) ? `${(child(['speed', l]).rate / 1e6).toFixed(2)} M` : '5 cards only';
    const memory = `${child(['memory', l]).mb.toFixed(1)} MB`;
    const size = l === 'holdem-core' && sizes['holdem-core'] ? `${sizes['holdem-core']} (all ${sizes['holdem-core (whole library)']})` : sizes[l] ?? '-';
    console.log(`  ${l.padEnd(24)} ${speed.padStart(16)} ${size.padStart(14)} ${memory.padStart(10)}`);
  }
}
