'use strict';

/* Klondike Solitaire core rules engine — 100% pure, deterministic, JSON-serializable. */
const KlondikeEngine = (() => {
  const SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
  const SUIT_SYMBOLS = ['♠', '♥', '♦', '♣'];
  const RANK_LABELS = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

  const suitOf = card => Math.floor(card / 13);
  const rankOf = card => (card % 13) + 1;
  const isRed = card => {
    const s = suitOf(card);
    return s === 1 || s === 2;
  };
  const cardLabel = card => RANK_LABELS[rankOf(card)] + SUIT_SYMBOLS[suitOf(card)];

  function mulberry32(seed) {
    let a = (seed >>> 0) || 1;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleDeck(seed) {
    const rng = mulberry32(seed);
    const deck = [];
    for (let i = 0; i < 52; i++) deck.push(i);
    for (let i = 51; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    return deck;
  }

  function createDeal(seed, drawCount = 1, meta = {}) {
    const dc = drawCount === 3 ? 3 : 1;
    const cleanSeed = (Number(seed) >>> 0) || 1;
    const deck = shuffleDeck(cleanSeed);
    const tableau = [[], [], [], [], [], [], []];
    let idx = 0;
    for (let c = 0; c < 7; c++) {
      for (let r = 0; r <= c; r++) {
        tableau[c].push({ card: deck[idx++], up: r === c });
      }
    }
    const stock = deck.slice(idx);
    return {
      seed: cleanSeed,
      drawCount: dc,
      guaranteed: Boolean(meta.guaranteed),
      dealIndex: Number(meta.dealIndex) || 0,
      stock,
      waste: [],
      foundations: [[], [], [], []],
      tableau,
      moves: 0,
      score: 0,
      elapsedSec: 0,
      recycles: 0,
      won: false
    };
  }

  function cloneState(s) {
    return {
      seed: s.seed,
      drawCount: s.drawCount,
      guaranteed: s.guaranteed,
      dealIndex: s.dealIndex,
      stock: s.stock.slice(),
      waste: s.waste.slice(),
      foundations: s.foundations.map(f => f.slice()),
      tableau: s.tableau.map(col => col.map(item => ({ card: item.card, up: item.up }))),
      moves: s.moves,
      score: s.score,
      elapsedSec: s.elapsedSec,
      recycles: s.recycles,
      won: s.won
    };
  }

  function countCards(s) {
    let n = s.stock.length + s.waste.length;
    for (const f of s.foundations) n += f.length;
    for (const col of s.tableau) n += col.length;
    return n;
  }

  function isValidState(s) {
    if (!s || typeof s !== 'object') return false;
    if (!Array.isArray(s.stock) || !Array.isArray(s.waste)) return false;
    if (!Array.isArray(s.foundations) || s.foundations.length !== 4) return false;
    if (!Array.isArray(s.tableau) || s.tableau.length !== 7) return false;
    const seen = new Uint8Array(52);
    let total = 0;
    const checkCard = c => {
      if (!Number.isInteger(c) || c < 0 || c >= 52 || seen[c]) return false;
      seen[c] = 1;
      total++;
      return true;
    };
    for (const c of s.stock) if (!checkCard(c)) return false;
    for (const c of s.waste) if (!checkCard(c)) return false;
    for (const f of s.foundations) {
      if (!Array.isArray(f)) return false;
      for (let i = 0; i < f.length; i++) {
        if (!checkCard(f[i])) return false;
        if (rankOf(f[i]) !== i + 1) return false;
        if (i > 0 && suitOf(f[i]) !== suitOf(f[0])) return false;
      }
    }
    for (const col of s.tableau) {
      if (!Array.isArray(col)) return false;
      for (let i = 0; i < col.length; i++) {
        const entry = col[i];
        if (!entry || typeof entry.up !== 'boolean' || !checkCard(entry.card)) return false;
        if (i === col.length - 1 && !entry.up) {
          // Exposed top card should normally be face-up.
          return false;
        }
      }
    }
    return total === 52;
  }

  function canMoveToFoundation(card, fIdx, s) {
    const f = s.foundations[fIdx];
    if (!f) return false;
    if (f.length === 0) return rankOf(card) === 1;
    const top = f[f.length - 1];
    return suitOf(card) === suitOf(top) && rankOf(card) === rankOf(top) + 1;
  }

  function canMoveToTableau(card, tIdx, s) {
    const col = s.tableau[tIdx];
    if (!col) return false;
    if (col.length === 0) return rankOf(card) === 13;
    const top = col[col.length - 1];
    return top.up && isRed(card) !== isRed(top.card) && rankOf(card) === rankOf(top.card) - 1;
  }

  function isValidTableauRun(col, pos) {
    if (pos < 0 || pos >= col.length || !col[pos].up) return false;
    for (let i = pos; i < col.length - 1; i++) {
      const a = col[i].card;
      const b = col[i + 1].card;
      if (!col[i + 1].up) return false;
      if (isRed(a) === isRed(b) || rankOf(a) !== rankOf(b) + 1) return false;
    }
    return true;
  }

  function checkWon(s) {
    return s.foundations.every(f => f.length === 13);
  }

  function canDraw(s) {
    return !s.won && (s.stock.length > 0 || s.waste.length > 0);
  }

  function applyDraw(s) {
    if (s.won) return null;
    if (s.stock.length === 0 && s.waste.length === 0) return null;
    const next = cloneState(s);
    if (next.stock.length > 0) {
      const n = Math.min(next.drawCount, next.stock.length);
      for (let i = 0; i < n; i++) {
        next.waste.push(next.stock.pop());
      }
      next.moves++;
      return { state: next, action: 'draw', drawn: n };
    }
    // Recycle waste back to stock preserving draw order.
    while (next.waste.length > 0) {
      next.stock.push(next.waste.pop());
    }
    next.recycles++;
    next.moves++;
    next.score = Math.max(0, next.score - 20);
    return { state: next, action: 'recycle', drawn: 0 };
  }

  function applyMove(s, from, to) {
    if (s.won) return null;
    let cards = null;
    if (from.zone === 'waste') {
      if (s.waste.length === 0) return null;
      cards = [s.waste[s.waste.length - 1]];
    } else if (from.zone === 'foundation') {
      const f = s.foundations[from.idx];
      if (!f || f.length === 0) return null;
      cards = [f[f.length - 1]];
    } else if (from.zone === 'tableau') {
      const col = s.tableau[from.idx];
      if (!col || !isValidTableauRun(col, from.pos)) return null;
      cards = col.slice(from.pos).map(e => e.card);
    } else {
      return null;
    }

    if (to.zone === 'foundation') {
      if (cards.length !== 1) return null;
      if (from.zone === 'foundation' && from.idx === to.idx) return null;
      if (!canMoveToFoundation(cards[0], to.idx, s)) return null;
    } else if (to.zone === 'tableau') {
      if (from.zone === 'tableau' && from.idx === to.idx) return null;
      if (!canMoveToTableau(cards[0], to.idx, s)) return null;
    } else {
      return null;
    }

    const next = cloneState(s);
    let flipped = false;

    if (from.zone === 'waste') {
      next.waste.pop();
    } else if (from.zone === 'foundation') {
      next.foundations[from.idx].pop();
    } else {
      next.tableau[from.idx].splice(from.pos);
      const srcCol = next.tableau[from.idx];
      if (srcCol.length > 0 && !srcCol[srcCol.length - 1].up) {
        srcCol[srcCol.length - 1].up = true;
        flipped = true;
      }
    }

    if (to.zone === 'foundation') {
      next.foundations[to.idx].push(cards[0]);
      if (from.zone === 'waste' || from.zone === 'tableau') next.score += 10;
    } else {
      for (const c of cards) next.tableau[to.idx].push({ card: c, up: true });
      if (from.zone === 'waste') next.score += 5;
      else if (from.zone === 'foundation') next.score = Math.max(0, next.score - 15);
    }

    if (flipped) next.score += 5;
    next.moves++;
    next.won = checkWon(next);
    return { state: next, action: 'move', from, to, cards, flipped };
  }

  function findFoundationSlot(card, s) {
    // Prefer matching non-empty slot first, then first empty slot.
    const suit = suitOf(card);
    for (let i = 0; i < 4; i++) {
      const f = s.foundations[i];
      if (f.length > 0 && suitOf(f[0]) === suit && canMoveToFoundation(card, i, s)) return i;
    }
    for (let i = 0; i < 4; i++) {
      if (s.foundations[i].length === 0 && canMoveToFoundation(card, i, s)) return i;
    }
    return -1;
  }

  function findBestMoveForSource(s, from) {
    if (s.won) return null;
    let cards = null;
    if (from.zone === 'waste') {
      if (s.waste.length === 0) return null;
      cards = [s.waste[s.waste.length - 1]];
    } else if (from.zone === 'foundation') {
      const f = s.foundations[from.idx];
      if (!f || f.length === 0) return null;
      cards = [f[f.length - 1]];
    } else if (from.zone === 'tableau') {
      const col = s.tableau[from.idx];
      if (!col || !isValidTableauRun(col, from.pos)) return null;
      cards = col.slice(from.pos).map(e => e.card);
    } else {
      return null;
    }

    const head = cards[0];
    // 1. Single card from waste/tableau -> Foundation
    if (cards.length === 1 && from.zone !== 'foundation') {
      const fi = findFoundationSlot(head, s);
      if (fi >= 0) return { from, to: { zone: 'foundation', idx: fi } };
    }

    // 2. Non-empty tableau columns (prefer higher rank match already occupied, or one with fewer face-up cards)
    const nonEmpty = [];
    let emptyIdx = -1;
    for (let ti = 0; ti < 7; ti++) {
      if (from.zone === 'tableau' && from.idx === ti) continue;
      if (!canMoveToTableau(head, ti, s)) continue;
      if (s.tableau[ti].length === 0) {
        if (emptyIdx === -1) emptyIdx = ti;
      } else {
        nonEmpty.push(ti);
      }
    }
    if (nonEmpty.length > 0) {
      return { from, to: { zone: 'tableau', idx: nonEmpty[0] } };
    }

    // 3. Empty tableau column for a King (avoid pointless King-to-empty-from-base swap)
    if (emptyIdx >= 0) {
      if (from.zone === 'tableau' && from.pos === 0) return null;
      return { from, to: { zone: 'tableau', idx: emptyIdx } };
    }
    return null;
  }

  function isSafeFoundationMove(card, s) {
    const r = rankOf(card);
    if (r <= 2) return true;
    const targetRed = isRed(card);
    let minOpp = 13;
    let oppSuitsFound = 0;
    for (const f of s.foundations) {
      if (f.length > 0 && isRed(f[0]) !== targetRed) {
        oppSuitsFound++;
        minOpp = Math.min(minOpp, f.length);
      }
    }
    if (oppSuitsFound < 2) return false;
    return r <= minOpp + 1;
  }

  function allTableauFaceUp(s) {
    for (const col of s.tableau) {
      for (const e of col) if (!e.up) return false;
    }
    return true;
  }

  function canAutoComplete(s) {
    if (s.won) return false;
    if (!allTableauFaceUp(s)) return false;
    if (s.stock.length === 0 && s.waste.length === 0) return true;
    // In Draw 1, check if greedy foundation+drain completes cleanly.
    if (s.drawCount === 1) {
      const test = cloneState(s);
      for (let guard = 0; guard < 180; guard++) {
        if (checkWon(test)) return true;
        const mv = findNextFoundationMove(test);
        if (mv) {
          const res = applyMove(test, mv.from, mv.to);
          if (!res) break;
          Object.assign(test, res.state);
          continue;
        }
        if (test.stock.length > 0) {
          const res = applyDraw(test);
          if (!res) break;
          Object.assign(test, res.state);
        } else {
          break;
        }
      }
      if (checkWon(test)) return true;
    }
    return false;
  }

  function findNextFoundationMove(s) {
    if (s.won) return null;
    if (s.waste.length > 0) {
      const c = s.waste[s.waste.length - 1];
      const fi = findFoundationSlot(c, s);
      if (fi >= 0) return { from: { zone: 'waste' }, to: { zone: 'foundation', idx: fi }, card: c };
    }
    for (let ci = 0; ci < 7; ci++) {
      const col = s.tableau[ci];
      if (col.length === 0) continue;
      const c = col[col.length - 1].card;
      const fi = findFoundationSlot(c, s);
      if (fi >= 0) return { from: { zone: 'tableau', idx: ci, pos: col.length - 1 }, to: { zone: 'foundation', idx: fi }, card: c };
    }
    return null;
  }

  function findHint(s) {
    if (s.won) return null;
    // 1. Safe Foundation move (Ace / 2 / safe rank) from tableau revealing a card or from waste
    const fCandidates = [];
    for (let ci = 0; ci < 7; ci++) {
      const col = s.tableau[ci];
      if (col.length === 0) continue;
      const c = col[col.length - 1].card;
      const fi = findFoundationSlot(c, s);
      if (fi >= 0) {
        const reveals = col.length > 1 && !col[col.length - 2].up;
        const safe = isSafeFoundationMove(c, s);
        fCandidates.push({
          score: (safe ? 100 : 60) + (reveals ? 25 : 0) + (14 - rankOf(c)),
          kind: 'foundation',
          from: { zone: 'tableau', idx: ci, pos: col.length - 1 },
          to: { zone: 'foundation', idx: fi },
          card: c
        });
      }
    }
    if (s.waste.length > 0) {
      const c = s.waste[s.waste.length - 1];
      const fi = findFoundationSlot(c, s);
      if (fi >= 0) {
        fCandidates.push({
          score: (isSafeFoundationMove(c, s) ? 98 : 56) + (14 - rankOf(c)),
          kind: 'foundation',
          from: { zone: 'waste' },
          to: { zone: 'foundation', idx: fi },
          card: c
        });
      }
    }
    // 2. Tableau move that uncovers a face-down card or moves a full non-base King into empty space
    const tCandidates = [];
    for (let ci = 0; ci < 7; ci++) {
      const col = s.tableau[ci];
      if (col.length === 0) continue;
      let firstUp = col.findIndex(e => e.up);
      if (firstUp < 0) continue;
      const head = col[firstUp].card;
      const reveals = firstUp > 0;
      for (let ti = 0; ti < 7; ti++) {
        if (ti === ci) continue;
        if (!canMoveToTableau(head, ti, s)) continue;
        const destEmpty = s.tableau[ti].length === 0;
        if (destEmpty && firstUp === 0) continue; // King moving from empty base to empty col is pointless
        if (!reveals && !destEmpty) {
          // Only suggest if the move actually exposes a card right below that can go to foundation
          continue;
        }
        const hiddenCount = firstUp;
        tCandidates.push({
          score: (reveals ? 88 + hiddenCount * 2 : 52) + (destEmpty ? -4 : 0),
          kind: 'tableau',
          from: { zone: 'tableau', idx: ci, pos: firstUp },
          to: { zone: 'tableau', idx: ti },
          card: head
        });
      }
      // Check if exposing a card higher up lets the card just above go to foundation
      for (let pos = firstUp + 1; pos < col.length; pos++) {
        const below = col[pos - 1].card;
        if (findFoundationSlot(below, s) < 0) continue;
        const moved = col[pos].card;
        for (let ti = 0; ti < 7; ti++) {
          if (ti === ci || !canMoveToTableau(moved, ti, s)) continue;
          tCandidates.push({
            score: 76,
            kind: 'tableau',
            from: { zone: 'tableau', idx: ci, pos },
            to: { zone: 'tableau', idx: ti },
            card: moved
          });
        }
      }
    }
    // 3. Waste -> Tableau
    if (s.waste.length > 0) {
      const c = s.waste[s.waste.length - 1];
      for (let ti = 0; ti < 7; ti++) {
        if (!canMoveToTableau(c, ti, s)) continue;
        tCandidates.push({
          score: s.tableau[ti].length === 0 ? 64 : 74,
          kind: 'tableau',
          from: { zone: 'waste' },
          to: { zone: 'tableau', idx: ti },
          card: c
        });
      }
    }

    const all = fCandidates.concat(tCandidates).sort((a, b) => b.score - a.score);
    if (all.length > 0 && all[0].score >= 52) return all[0];
    if (s.stock.length > 0) return { kind: 'draw' };
    if (s.waste.length > 0) return { kind: 'recycle' };
    if (all.length > 0) return all[0];
    return { kind: 'none' };
  }

  return {
    SUITS,
    SUIT_SYMBOLS,
    RANK_LABELS,
    suitOf,
    rankOf,
    isRed,
    cardLabel,
    createDeal,
    cloneState,
    countCards,
    isValidState,
    canMoveToFoundation,
    canMoveToTableau,
    isValidTableauRun,
    checkWon,
    canDraw,
    applyDraw,
    applyMove,
    findFoundationSlot,
    findBestMoveForSource,
    isSafeFoundationMove,
    allTableauFaceUp,
    canAutoComplete,
    findNextFoundationMove,
    findHint
  };
})();

if (typeof module !== 'undefined') module.exports = KlondikeEngine;
