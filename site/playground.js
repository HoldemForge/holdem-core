// holdem-core playground: evaluate hands, calculate equity and settle side pots in the browser.
// Cards are picked from a deck (click an empty slot, then a card), like the HoldemForge odds calculator.
// Uses the same build that is published to npm (copied next to this file as holdem-core.js).
import {
  parseCards, formatCard, evaluateHand, evaluateShortDeckHand, evaluateOmahaHand,
  calculateEquity, scoreHand, scoreShortDeckHand, scoreOmahaHand, settlePots,
} from './holdem-core.js';

const T = JSON.parse(document.getElementById('strings').textContent);
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (x) => (x * 100).toFixed(2) + '%';
const C = (s) => parseCards(s);
const fmt = (cards) => cards.map(formatCard).join(' ');
const SUIT = { s: ['♠', 'k'], h: ['♥', 'r'], d: ['♦', 'r'], c: ['♣', 'k'] };
const RANKS = 'AKQJT98765432', SUITS = 'shcd';
const ranksFor = (game) => (game === 'short-deck' ? RANKS.slice(0, 9) : RANKS);
const holeFor = (game) => (game === 'omaha' ? 4 : 2);
const code = (lines) => `<p class="code-label">${esc(T.code)}</p><pre><code>${esc(lines.join('\n'))}</code></pre>`;
const note = (text) => `<p class="muted">${esc(text)}</p>`;
const fail = (e) => `<p class="err">${esc(T.error)}${esc(e.message)}</p>`;

function face(card, cls = 'pc') {
  const t = formatCard(card), [sym, col] = SUIT[t[1]];
  const b = el('span', `${cls} ${col}`);
  b.append(el('b', null, t[0] === 'T' ? '10' : t[0]), el('i', null, sym));
  return b;
}
const facesHtml = (cards) => cards.map((c) => face(c, 'chip').outerHTML).join('');

// ---------- state: one object per section; card groups are arrays with null for empty slots ----------
const pad = (cards, n) => [...cards, ...Array(Math.max(0, n - cards.length)).fill(null)].slice(0, n);
const DEFAULTS = {
  ev: {
    holdem: { hole: 'Kh Kd', board: 'Ks Tc Th 4s 2d' },
    'short-deck': { hole: 'Ah 6d', board: '7s 8c 9h Kd Ks' },
    omaha: { hole: 'Ah Kh 2c 3d', board: 'Qh Jh Th 9s 8s' },
  },
  eq: {
    holdem: { players: ['As Ah', 'Ks Kh'], board: '' },
    'short-deck': { players: ['As Ah', 'Ks Kh'], board: '' },
    omaha: { players: ['As Ah Kd Qd', 'Jc Tc 9h 8h'], board: '' },
  },
  sp: {
    holdem: { board: 'Ah Kd 7c 7s 2h', players: [['alice', 100, 'As Ac'], ['bob', 300, 'Kh Ks'], ['carol', 300, 'Qd Jd'], ['dave', 50, null]] },
    'short-deck': { board: 'Ah Kd 7c 7s 9h', players: [['alice', 100, 'As Ac'], ['bob', 300, 'Kh Ks'], ['carol', 300, 'Qd Jd'], ['dave', 50, null]] },
    omaha: { board: 'Ah Kd 7c 7s 2h', players: [['alice', 100, 'As Ac 9d 8d'], ['bob', 300, 'Kh Ks Qc Jc'], ['carol', 300, 'Qd Jd Tc 9c'], ['dave', 50, null]] },
  },
};
const S = {};
function reset(sec, game) {
  const d = DEFAULTS[sec][game], h = holeFor(game);
  if (sec === 'ev') S.ev = { game, groups: { hole: pad(C(d.hole), h), board: pad(C(d.board), 5) } };
  if (sec === 'eq') S.eq = { game, n: d.players.length, groups: { board: pad(d.board ? C(d.board) : [], 5), ...Object.fromEntries(d.players.map((p, i) => [`p${i}`, pad(C(p), h)])) } };
  if (sec === 'sp') S.sp = { game, groups: { board: pad(C(d.board), 5), ...Object.fromEntries(d.players.map((p, i) => [`p${i}`, pad(p[2] ? C(p[2]) : [], h)])) },
    rows: d.players.map(([name, chips, cards]) => ({ name, chips, fold: !cards })) };
}
const filled = (g) => g.filter((c) => c != null);
const usedIn = (sec) => new Set(Object.values(S[sec].groups).flatMap(filled));

// ---------- slots ----------
function slotsRow(sec, key, label) {
  const wrap = el('div', 'group');
  if (label) wrap.append(el('span', 'glabel', label));
  const row = el('div', 'slots');
  S[sec].groups[key].forEach((c, j) => {
    const b = el('button', c == null ? 'slot empty' : 'slot');
    b.type = 'button';
    b.setAttribute('aria-label', `${label || ''} ${c == null ? T.pick : formatCard(c)}`.trim());
    if (c == null) b.append(el('span', 'plus', '+')); else b.append(face(c));
    b.addEventListener('click', () => openPicker(sec, key, j, label || T.hole));
    row.append(b);
  });
  wrap.append(row);
  return wrap;
}

// ---------- picker: a dialog with the deck ----------
const dlg = $('picker');
let P = null; // { sec, key, j, label }
function openPicker(sec, key, j, label) {
  P = { sec, key, j, label };
  drawPicker();
  if (!dlg.open) dlg.showModal();
}
function drawPicker() {
  const { sec, key, j, label } = P, g = S[sec].groups[key], used = usedIn(sec), ranks = ranksFor(S[sec].game);
  $('picker-title').textContent = label;
  const mini = $('picker-mini');
  mini.replaceChildren();
  g.forEach((c, k) => {
    const m = el('button', `mini${k === j ? ' on' : ''}${c == null ? ' empty' : ''}`);
    m.type = 'button';
    m.setAttribute('aria-label', c == null ? T.pick : formatCard(c));
    if (c != null) m.append(face(c));
    m.addEventListener('click', () => { P.j = k; drawPicker(); });
    mini.append(m);
  });
  const deck = $('picker-deck');
  deck.replaceChildren();
  deck.className = `deck cols${ranks.length}`;
  for (const s of SUITS) for (const r of ranks) {
    const card = C(r + s)[0], b = el('button', r === ranks[0] ? 'dk first' : 'dk'); // each suit starts a new row
    b.type = 'button';
    b.setAttribute('aria-label', formatCard(card));
    b.append(face(card));
    if (used.has(card) && g[j] !== card) b.disabled = true;
    if (g[j] === card) b.classList.add('on');
    b.addEventListener('click', () => pick(card));
    deck.append(b);
  }
  $('picker-remove').disabled = g[j] == null;
}
function pick(card) {
  const g = S[P.sec].groups[P.key];
  g[P.j] = card;
  const next = g.findIndex((c, k) => c == null && k > P.j), any = g.findIndex((c) => c == null);
  const to = next >= 0 ? next : any;
  render(P.sec);
  if (to < 0) { dlg.close(); return; }
  P.j = to;
  drawPicker();
}
$('picker-remove').addEventListener('click', () => { S[P.sec].groups[P.key][P.j] = null; render(P.sec); drawPicker(); });
$('picker-done').addEventListener('click', () => dlg.close());
$('picker-x').addEventListener('click', () => dlg.close());
dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });

// ---------- 1. Evaluate a hand ----------
function renderEv() {
  const { game, groups } = S.ev;
  $('ev-slots').replaceChildren(slotsRow('ev', 'hole', T.hole), slotsRow('ev', 'board', T.board));
  const out = $('ev-out'), hole = filled(groups.hole), board = filled(groups.board);
  try {
    let r, lines;
    if (game === 'omaha') {
      if (hole.length < 4 || board.length < 3) { out.innerHTML = note(T.needOmaha); return; }
      r = evaluateOmahaHand(hole, board);
      lines = ["import { parseCards, evaluateOmahaHand } from 'holdem-core';", '', `evaluateOmahaHand(parseCards('${fmt(hole)}'), parseCards('${fmt(board)}'));`];
    } else {
      const cards = [...hole, ...board];
      if (cards.length < 5) { out.innerHTML = note(T.needFive.replace('{n}', 5 - cards.length)); return; }
      const fn = game === 'short-deck' ? 'evaluateShortDeckHand' : 'evaluateHand';
      r = (game === 'short-deck' ? evaluateShortDeckHand : evaluateHand)(cards);
      lines = [`import { parseCards, ${fn} } from 'holdem-core';`, '', `${fn}(parseCards('${fmt(cards)}'));`];
    }
    lines.push(`// → { name: '${r.name}', description: '${r.description}', cards: [${r.cards.map((c) => `'${formatCard(c)}'`).join(', ')}] }`);
    const name = T.names && T.names[r.name] ? `${T.names[r.name]}（${r.name}）` : r.name;
    out.innerHTML = `<p class="big">${esc(name)}</p><p>${esc(r.description)}</p><p class="label">${esc(T.bestFive)}</p><p class="hand">${facesHtml(r.cards)}</p>` + code(lines);
  } catch (e) { out.innerHTML = fail(e); }
}

// ---------- 2. Equity ----------
let eqTimer = 0;
function renderEq() {
  const { game, groups, n } = S.eq, box = $('eq-slots');
  box.replaceChildren();
  for (let i = 0; i < n; i++) {
    const row = slotsRow('eq', `p${i}`, `${T.player} ${i + 1}`);
    if (n > 2) { const x = el('button', 'rm', '×'); x.type = 'button'; x.setAttribute('aria-label', T.remove); x.addEventListener('click', () => removeEqPlayer(i)); row.append(x); }
    box.append(row);
  }
  if (n < 6) {
    const add = el('button', 'add', T.addPlayer);
    add.type = 'button';
    add.addEventListener('click', () => { S.eq.groups[`p${S.eq.n}`] = Array(holeFor(game)).fill(null); S.eq.n++; render('eq'); openPicker('eq', `p${S.eq.n - 1}`, 0, `${T.player} ${S.eq.n}`); });
    box.append(add);
  }
  box.append(slotsRow('eq', 'board', T.boardOptional));
  const out = $('eq-out'), hands = [];
  for (let i = 0; i < n; i++) {
    const g = groups[`p${i}`];
    if (filled(g).length < g.length) { out.innerHTML = note(T.needHands); return; }
    hands.push(g);
  }
  const board = filled(groups.board);
  out.innerHTML = note(T.calculating);
  clearTimeout(eqTimer);
  eqTimer = setTimeout(() => {
    try {
      const t0 = performance.now(), r = calculateEquity(hands, { game, board }), ms = Math.round(performance.now() - t0);
      const rows = r.players.map((p, i) => `<tr><td>${esc(T.player)} ${i + 1}</td><td>${facesHtml(hands[i])}</td><td><b>${pct(p.equity)}</b></td><td>${pct(p.win)}</td><td>${pct(p.tie)}</td></tr>`).join('');
      const how = (r.exact ? T.exact : T.monteCarlo).replace('{n}', r.runouts.toLocaleString(document.documentElement.lang)).replace('{ms}', ms);
      const opts = [game !== 'holdem' && `game: '${game}'`, board.length && `board: parseCards('${fmt(board)}')`].filter(Boolean);
      out.innerHTML = `<table><thead><tr><th>${esc(T.player)}</th><th>${esc(T.hand)}</th><th>${esc(T.equity)}</th><th>${esc(T.win)}</th><th>${esc(T.tie)}</th></tr></thead><tbody>${rows}</tbody></table>`
        + note(how) + code(["import { parseCards, calculateEquity } from 'holdem-core';", '',
          `const hands = [${hands.map((h) => `'${fmt(h)}'`).join(', ')}].map((h) => parseCards(h));`,
          `const result = calculateEquity(hands${opts.length ? `, { ${opts.join(', ')} }` : ''});`,
          `// → equity ${r.players.map((p) => pct(p.equity)).join(' / ')}, exact: ${r.exact}, runouts: ${r.runouts}`]);
    } catch (e) { out.innerHTML = fail(e); }
  }, 40);
}
function removeEqPlayer(i) {
  const g = S.eq.groups;
  for (let k = i; k < S.eq.n - 1; k++) g[`p${k}`] = g[`p${k + 1}`];
  delete g[`p${S.eq.n - 1}`];
  S.eq.n--;
  render('eq');
}

// ---------- 3. Side pots ----------
function renderSp() {
  const { game, groups, rows } = S.sp, box = $('sp-slots');
  box.replaceChildren();
  rows.forEach((p, i) => {
    const r = el('div', 'sprow');
    const name = el('input', 'name');
    name.value = p.name;
    name.setAttribute('aria-label', T.name);
    name.addEventListener('change', () => { p.name = name.value.trim() || `${T.player}${i + 1}`; render('sp'); });
    const chips = el('input', 'chips');
    Object.assign(chips, { type: 'number', min: '0', step: '1', value: p.chips });
    chips.setAttribute('aria-label', T.paid);
    chips.addEventListener('change', () => { p.chips = Math.max(0, Number(chips.value) || 0); render('sp'); });
    const fold = el('label', 'fold'), cb = el('input');
    cb.type = 'checkbox';
    cb.checked = p.fold;
    cb.addEventListener('change', () => { p.fold = cb.checked; render('sp'); });
    fold.append(cb, document.createTextNode(T.fold));
    const head = el('div', 'sphead');
    head.append(name, el('span', 'unit', T.chipsUnit), chips, fold);
    if (rows.length > 2) { const x = el('button', 'rm', '×'); x.type = 'button'; x.setAttribute('aria-label', T.remove); x.addEventListener('click', () => removeSpPlayer(i)); head.append(x); }
    r.append(head);
    if (!p.fold) r.append(slotsRow('sp', `p${i}`, null));
    box.append(r);
  });
  if (rows.length < 6) {
    const add = el('button', 'add', T.addPlayer);
    add.type = 'button';
    add.addEventListener('click', () => { const i = rows.length; rows.push({ name: `${T.player}${i + 1}`, chips: 100, fold: false }); groups[`p${i}`] = Array(holeFor(game)).fill(null); render('sp'); openPicker('sp', `p${i}`, 0, rows[i].name); });
    box.append(add);
  }
  box.append(slotsRow('sp', 'board', T.board));
  const out = $('sp-out'), board = filled(groups.board);
  if (board.length < 5) { out.innerHTML = note(T.needBoard); return; }
  try {
    if (new Set(rows.map((p) => p.name)).size < rows.length) throw new Error(T.sameName);
    const scores = {};
    for (let i = 0; i < rows.length; i++) {
      const p = rows[i];
      if (p.fold) continue;
      const hole = groups[`p${i}`];
      if (filled(hole).length < hole.length) { out.innerHTML = note(T.needHands); return; }
      scores[p.name] = game === 'omaha' ? scoreOmahaHand(hole, board) : (game === 'short-deck' ? scoreShortDeckHand : scoreHand)([...hole, ...board]);
    }
    const contributions = rows.map((p) => (p.fold ? { id: p.name, amount: p.chips, folded: true } : { id: p.name, amount: p.chips }));
    const s = settlePots(contributions, { scores });
    const potRows = s.pots.map((p, i) => `<tr><td>${i === 0 ? esc(T.mainPot) : esc(T.sidePot) + ' ' + i}</td><td>${p.amount}</td><td>${esc(p.eligible.join(', '))}</td><td><b>${esc(p.winners.join(', '))}</b></td></tr>`).join('');
    const netRows = rows.map((p) => { const v = s.net[p.name]; return `<tr><td>${esc(p.name)}</td><td>${p.chips}</td><td>${s.payouts[p.name] || 0}</td><td class="${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '+' : ''}${v}</td></tr>`; }).join('');
    const scoreFn = game === 'omaha' ? 'scoreOmahaHand' : game === 'short-deck' ? 'scoreShortDeckHand' : 'scoreHand';
    const q = (v) => `'${String(v).replace(/'/g, "\\'")}'`;
    const scoreOf = (i) => (game === 'omaha' ? `scoreOmahaHand(parseCards('${fmt(groups[`p${i}`])}'), board)` : `${scoreFn}([...parseCards('${fmt(groups[`p${i}`])}'), ...board])`);
    out.innerHTML = `<table><thead><tr><th>${esc(T.pot)}</th><th>${esc(T.amount)}</th><th>${esc(T.eligible)}</th><th>${esc(T.winners)}</th></tr></thead><tbody>${potRows}</tbody></table>`
      + `<table><thead><tr><th>${esc(T.player)}</th><th>${esc(T.paid)}</th><th>${esc(T.won)}</th><th>${esc(T.net)}</th></tr></thead><tbody>${netRows}</tbody></table>`
      + code([`import { parseCards, settlePots, ${scoreFn} } from 'holdem-core';`, '',
        `const board = parseCards('${fmt(board)}');`,
        `const contributions = [${contributions.map((c) => `{ id: ${q(c.id)}, amount: ${c.amount}${c.folded ? ', folded: true' : ''} }`).join(', ')}];`,
        `const scores = { ${rows.map((p, i) => [p, i]).filter(([p]) => !p.fold).map(([p, i]) => `${q(p.name)}: ${scoreOf(i)}`).join(', ')} };`,
        'const { pots, payouts, net } = settlePots(contributions, { scores });',
        `// → net ${rows.map((p) => `${p.name} ${s.net[p.name] > 0 ? '+' : ''}${s.net[p.name]}`).join(', ')}`]);
  } catch (e) { out.innerHTML = fail(e); }
}
function removeSpPlayer(i) {
  const g = S.sp.groups, n = S.sp.rows.length;
  for (let k = i; k < n - 1; k++) g[`p${k}`] = g[`p${k + 1}`];
  delete g[`p${n - 1}`];
  S.sp.rows.splice(i, 1);
  render('sp');
}

const RENDER = { ev: renderEv, eq: renderEq, sp: renderSp };
function render(sec) { RENDER[sec](); }
for (const sec of ['ev', 'eq', 'sp']) {
  const sel = $(`${sec}-game`);
  reset(sec, sel.value);
  sel.addEventListener('change', () => { reset(sec, sel.value); render(sec); });
  $(`${sec}-reset`).addEventListener('click', () => { reset(sec, S[sec].game); render(sec); });
  render(sec);
}
