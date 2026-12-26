// Double Série : règles du jeu, partagées par le serveur (Node) et le navigateur (partie contre l'ordinateur)
(function (X) {
'use strict';
// ** = coin Joker (case libre pour les deux équipes). T = 10.
const B = `** TD 9D 8D 7D 7S 8S 9S TS **
TC KC 6D 5D 4D 4S 5S 6S KH TH
9C 6C QC 3D 2D 2S 3S QH 6H 9H
8C 5C 3C QD AD AS QS 3H 5H 8H
7C 4C 2C AC KD KS AH 2H 4H 7H
7H 4H 2H AH KS KD AC 2C 4C 7C
8H 5H 3H QS AS AD QD 3C 5C 8C
9H 6H QH 3S 2S 2D 3D QC 6C 9C
TH KH 6S 5S 4S 4D 5D 6D KC TC
** TS 9S 8S 7S 7D 8D 9D TD **`.split(/\s+/);
const corner = i => B[i] === '**';
const wild = c => c[0] === 'J' && 'DC'.includes(c[1]);   // valet qui pose n'importe où
const remover = c => c[0] === 'J' && 'SH'.includes(c[1]); // valet qui retire un jeton adverse
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
const rnd = n => [...globalThis.crypto.getRandomValues(new Uint8Array(n))].map(x => x.toString(16).padStart(2, '0')).join('');
const fail = m => { throw new Error(m); };

// pub : partie publique, affichée sur l'accueil tant qu'elle attend des joueurs
const newRoom = (id, max, col, pub = false) => ({ id, max, col, pub, players: [], started: false, chips: Array(100).fill(null), lock: Array(100).fill(false),
  deck: [], discard: [], hands: {}, order: [], turn: 0, seq: [0, 0], winner: null, last: null, log: [], deadUsed: false, upd: Date.now() });

// r peut être une salle complète ou la vue reçue par un joueur
const legal = (r, team, card, c) => {
  const ch = r.chips[c];
  if (wild(card)) return ch === null && !corner(c);
  if (remover(card)) return ch !== null && ch !== team && !r.lock[c];
  return B[c] === card && ch === null;
};
const isDead = (r, card) => card[0] !== 'J' && B.every((x, i) => x !== card || r.chips[i] !== null);
const moves = (r, team, hand) => {
  const out = [];
  for (const card of new Set(hand)) for (let c = 0; c < 100; c++) if (legal(r, team, card, c)) out.push({ card, cell: c });
  return out;
};

const draw = (r, t) => {
  if (!r.deck.length) { r.deck = shuffle(r.discard); r.discard = []; }
  if (r.deck.length) r.hands[t].push(r.deck.pop());
};

// Toutes les lignes de 5 cases, et pour chaque case celles qui la traversent
const LINES = [], THRU = B.map(() => []);
for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
  const ex = x + 4 * dx, ey = y + 4 * dy;
  if (ex > 9 || ey > 9 || ey < 0) continue;
  const w = [0, 1, 2, 3, 4].map(i => (y + i * dy) * 10 + x + i * dx);
  LINES.push(w); w.forEach(c => THRU[c].push(w));
}

// Détecte et verrouille les nouvelles séries passant par la case c (max. 1 jeton déjà verrouillé partagé)
function sequences(r, team, c) {
  let n = 0;
  for (const cells of THRU[c]) {
    if (!cells.every(i => corner(i) || r.chips[i] === team) || cells.filter(i => r.lock[i]).length > 1) continue;
    cells.forEach(i => { if (!corner(i)) r.lock[i] = true; });
    n++;
  }
  return n;
}

const current = r => r.players.find(p => p.token === r.order[r.turn]);
const record = (r, e) => { r.last = e; r.log = [...(r.log || []), e].slice(-12); };

// Fait passer les joueurs qui n'ont ni coup possible ni carte morte à échanger (sinon la partie resterait bloquée)
function settle(r) {
  if (!r.started || r.winner !== null) return;
  for (let k = 0; k < r.order.length; k++) {
    const p = current(r), h = r.hands[p.token];
    if (moves(r, p.team, h).length || (!r.deadUsed && h.some(c => isDead(r, c)))) return;
    record(r, { p: p.name, id: p.id, team: p.team, card: null, cell: -1, type: 'pass', seq: 0 });
    next(r);
  }
}
function next(r) { r.turn = (r.turn + 1) % r.order.length; r.deadUsed = false; }

function deal(r) {
  const n = r.order.length;
  r.deck = shuffle(['S', 'H', 'D', 'C'].flatMap(s => [...'A23456789TJQK'].map(x => x + s)).flatMap(c => [c, c]));
  r.discard = []; r.hands = {};
  r.order.forEach(t => { r.hands[t] = r.deck.splice(0, 8 - n / 2); });
  r.started = true;
}

const actions = {
  join(r, b) {
    if (r.started) fail('La partie a déjà commencé');
    const name = String(b.name || '').trim().slice(0, 20), team = +b.team;
    if (!name || (team !== 0 && team !== 1)) fail('Nom ou équipe invalide');
    if (r.players.length >= (r.max || 10) || r.players.filter(p => p.team === team).length >= (r.max || 10) / 2) fail('Équipe complète');
    const p = { id: rnd(3), token: rnd(12), name, team };
    r.players.push(p);
    if (r.pub && r.players.length === r.max) actions.start(r); // partie publique : démarre dès qu'elle est complète
    return p.token;
  },
  leave(r, b, p) {
    if (r.started) fail('La partie a déjà commencé');
    r.players = r.players.filter(x => x !== p);
  },
  start(r) {
    const n = r.players.length, ts = [0, 1].map(t => r.players.filter(p => p.team === t));
    if (r.started) return;
    if (r.max && n !== r.max) fail('La salle n’est pas complète');
    if (![2, 4, 6, 8, 10].includes(n) || ts[0].length !== ts[1].length) fail('Il faut deux équipes de même taille (2 à 10 joueurs)');
    r.order = []; for (let i = 0; i < n / 2; i++) r.order.push(ts[0][i].token, ts[1][i].token);
    deal(r);
  },
  play(r, b, p) {
    if (r.winner !== null) fail('Partie terminée');
    if (r.order[r.turn] !== p.token) fail('Ce n’est pas votre tour');
    const h = r.hands[p.token], i = h.indexOf(b.card), c = +b.cell;
    if (i < 0 || !(Number.isInteger(c) && c >= 0 && c < 100)) fail('Coup invalide');
    if (!legal(r, p.team, b.card, c)) fail(remover(b.card) ? 'Jeton non retirable' : 'Case invalide');
    const type = remover(b.card) ? 'remove' : 'place';
    r.chips[c] = type === 'remove' ? null : p.team;
    h.splice(i, 1); r.discard.push(b.card); draw(r, p.token);
    const s = type === 'place' ? sequences(r, p.team, c) : 0;
    r.seq[p.team] += s; if (r.seq[p.team] >= 2) r.winner = p.team;
    record(r, { p: p.name, id: p.id, team: p.team, card: b.card, cell: c, type, seq: s });
    if (r.winner === null) { next(r); settle(r); }
  },
  dead(r, b, p) {
    if (r.order[r.turn] !== p.token || r.deadUsed || r.winner !== null) fail('Échange impossible');
    const h = r.hands[p.token], i = h.indexOf(b.card);
    if (i < 0 || !isDead(r, b.card)) fail('Cette carte n’est pas morte');
    h.splice(i, 1); r.discard.push(b.card); draw(r, p.token); r.deadUsed = true;
    record(r, { p: p.name, id: p.id, team: p.team, card: b.card, cell: -1, type: 'dead', seq: 0 });
    settle(r);
  },
  // Réaction : e = numéro de l'émoji, n = compteur qui permet à chacun de savoir ce qu'il n'a pas encore vu
  react(r, b, p) {
    if (!r.started || !(Number.isInteger(b.e) && b.e >= 0 && b.e < 6)) fail('Réaction invalide');
    const l = r.reac || [];
    r.reac = [...l, { id: p.id, e: b.e, n: l.length ? l[l.length - 1].n + 1 : 1 }].slice(-10);
  },
  // Même salle, mêmes équipes : l'équipe perdante commence
  rematch(r) {
    if (r.winner === null) fail('La partie n’est pas terminée');
    const lose = 1 - r.winner, ts = [lose, 1 - lose].map(t => r.players.filter(p => p.team === t).map(p => p.token));
    r.order = ts[0].flatMap((t, i) => [t, ts[1][i]]);
    Object.assign(r, { chips: Array(100).fill(null), lock: Array(100).fill(false), turn: 0, seq: [0, 0], winner: null, last: null, log: [], deadUsed: false });
    deal(r);
  },
};

// Vérifie le joueur puis exécute l'action demandée. b.t = jeton du joueur
function apply(r, name, b) {
  if (!Object.hasOwn(actions, name)) fail('Action inconnue');
  const p = r.players.find(x => x.token === b.t);
  if (name !== 'join' && !p) fail(name === 'start' ? 'Rejoignez la partie d’abord' : 'Joueur inconnu');
  const out = actions[name](r, b, p); r.upd = Date.now();
  return out;
}

// Contrôle une salle lue dans Firebase : n'importe qui ayant le lien peut y écrire, et son contenu est affiché dans la page
function valid(r) {
  const str = (x, re) => typeof x === 'string' && re.test(x), int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
  const card = x => str(x, /^[A2-9TJQK][SHDC]$/), cards = a => Array.isArray(a) && a.length <= 104 && a.every(card);
  const hex = x => str(x, /^[0-9a-f]{1,40}$/), name = x => typeof x === 'string' && x.length <= 20;
  const move = e => !!e && name(e.p) && hex(e.id) && int(e.team, 0, 1) && (e.card === null || card(e.card)) && int(e.cell, -1, 99)
    && ['place', 'remove', 'dead', 'pass'].includes(e.type) && int(e.seq, 0, 9);
  try {
    return hex(r.id) && [2, 4, 6, 8, 10].includes(r.max) && r.col.length === 2 && r.col.every(c => str(c, /^#[0-9a-f]{6}$/i))
      && Array.isArray(r.players) && r.players.length <= r.max && r.players.every(p => hex(p.id) && hex(p.token) && name(p.name) && int(p.team, 0, 1))
      && (r.pub === undefined || typeof r.pub === 'boolean') && typeof r.started === 'boolean' && typeof r.deadUsed === 'boolean' && (r.winner === null || int(r.winner, 0, 1))
      && r.chips.length === 100 && r.chips.every(x => x === null || int(x, 0, 1)) && r.lock.length === 100 && r.lock.every(x => typeof x === 'boolean')
      && cards(r.deck) && cards(r.discard) && Object.values(r.hands).every(cards) && r.seq.length === 2 && r.seq.every(x => int(x, 0, 9))
      && Array.isArray(r.order) && r.order.length === (r.started ? r.max : 0) && r.order.every(t => r.hands[t] && r.players.some(p => p.token === t)) && int(r.turn, 0, 9)
      && (r.reac === undefined || (Array.isArray(r.reac) && r.reac.length <= 10 && r.reac.every(x => !!x && hex(x.id) && int(x.e, 0, 5) && int(x.n, 1, 1e9))))
      && (r.last === null || move(r.last)) && Array.isArray(r.log) && r.log.length <= 12 && r.log.every(move);
  } catch { return false; }
}

const view = (r, tok) => {
  const me = r.players.find(p => p.token === tok), cur = current(r);
  return { id: r.id, max: r.max, col: r.col, pub: !!r.pub, started: r.started, chips: r.chips, lock: r.lock, seq: r.seq, winner: r.winner, last: r.last, log: r.log || [], reac: r.reac || [],
    deadUsed: r.deadUsed, deck: r.deck.length, turn: cur ? cur.id : null, hand: me ? (r.hands[tok] || []) : [],
    players: r.players.map(p => ({ id: p.id, name: p.name, team: p.team, n: (r.hands[p.token] || []).length, mine: p.token === tok })) };
};

// ---- Ordinateur : note chaque coup selon les lignes de 5 qu'il construit ou qu'il bloque. Il ne regarde que sa propre main.
const OWN = [1, 6, 30, 150, 5000], BLOCK = [0, 2, 14, 105, 3500];
function rate(r, team, { card, cell }) {
  let s = Math.random();
  const count = (w, t) => {
    let n = 0, locked = 0;
    for (const i of w) {
      if (corner(i)) n++;
      else if (r.chips[i] === t) { n++; if (r.lock[i]) locked++; }
      else if (r.chips[i] !== null && i !== cell) return -1; // ligne déjà coupée
    }
    return locked > 1 ? -1 : n;
  };
  for (const w of THRU[cell]) {
    const mine = count(w, team), opp = count(w, 1 - team);
    if (remover(card)) {
      if (opp > 0) s += BLOCK[opp - 1];
      if (mine > 0) s += OWN[mine] / 8;
    } else {
      if (mine >= 0) s += OWN[mine];
      if (opp >= 0) s += BLOCK[opp];
    }
  }
  return s - (wild(card) ? 130 : remover(card) ? 70 : 0); // garde les valets pour les moments utiles
}
// Joue une action pour le joueur dont c'est le tour
function bot(r) {
  const p = current(r), h = r.hands[p.token], dead = !r.deadUsed && h.find(c => isDead(r, c));
  if (dead) return actions.dead(r, { card: dead }, p);
  const best = moves(r, p.team, h).map(m => [rate(r, p.team, m), m]).sort((a, b) => b[0] - a[0])[0][1];
  actions.play(r, best, p);
}

Object.assign(X, { B, LINES, corner, wild, remover, legal, isDead, moves, rnd, fail, newRoom, current, settle, actions, apply, valid, view, rate, bot });
})(typeof module === 'object' ? module.exports : (window.DS = {}));
