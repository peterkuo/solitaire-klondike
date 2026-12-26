'use strict';

/* Pure SVG minimalist playing card artwork — zero external images or CDN. */
const KlondikeCards = (() => {
  const PIP_PATHS = [
    // 0: Spade
    '<path d="M12 2C12 2 4 9.2 4 14.3a4.3 4.3 0 0 0 6.8 3.5c-.4 1.8-1.4 3.2-2.6 4.2h7.6c-1.2-1-2.2-2.4-2.6-4.2A4.3 4.3 0 0 0 20 14.3C20 9.2 12 2 12 2Z" fill="currentColor"/>',
    // 1: Heart
    '<path d="M12 21.2s-8.2-5.4-8.2-11.2A4.8 4.8 0 0 1 12 6.8a4.8 4.8 0 0 1 8.2 3.2c0 5.8-8.2 11.2-8.2 11.2Z" fill="currentColor"/>',
    // 2: Diamond
    '<path d="M12 2.2 20 12l-8 9.8L4 12 12 2.2Z" fill="currentColor"/>',
    // 3: Club
    '<path d="M12 2.4a4.1 4.1 0 0 0-3.2 6.7 4 4 0 1 0 1.8 6.8c-.4 1.9-1.4 3.5-2.6 4.7h8c-1.2-1.2-2.2-2.8-2.6-4.7a4 4 0 1 0 1.8-6.8A4.1 4.1 0 0 0 12 2.4Z" fill="currentColor"/>'
  ];

  // Classic crisp geometric pip positions inside a 100x140 coordinate space (center region)
  const PIP_GRID = {
    1: [[50, 74, 1]],
    2: [[50, 48], [50, 102, 0, 1]],
    3: [[50, 46], [50, 75], [50, 104, 0, 1]],
    4: [[32, 48], [68, 48], [32, 102, 0, 1], [68, 102, 0, 1]],
    5: [[32, 48], [68, 48], [50, 75], [32, 102, 0, 1], [68, 102, 0, 1]],
    6: [[32, 46], [68, 46], [32, 75], [68, 75], [32, 104, 0, 1], [68, 104, 0, 1]],
    7: [[32, 46], [68, 46], [50, 60], [32, 75], [68, 75], [32, 104, 0, 1], [68, 104, 0, 1]],
    8: [[32, 46], [68, 46], [50, 60], [32, 75], [68, 75], [50, 90, 0, 1], [32, 104, 0, 1], [68, 104, 0, 1]],
    9: [[32, 43], [68, 43], [32, 64], [68, 64], [50, 75], [32, 86, 0, 1], [68, 86, 0, 1], [32, 107, 0, 1], [68, 107, 0, 1]],
    10: [[32, 43], [68, 43], [50, 54], [32, 64], [68, 64], [32, 86, 0, 1], [68, 86, 0, 1], [50, 96, 0, 1], [32, 107, 0, 1], [68, 107, 0, 1]]
  };

  function pipSVG(suit, cls = 'pip') {
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${PIP_PATHS[suit]}</svg>`;
  }

  function courtGlyph(rank, suit) {
    // Minimalist architectural/geometric crest for J, Q, K
    const crown = rank === 13
      ? '<path d="M24 52 30 40 38 47 50 36 62 47 70 40 76 52Z" fill="currentColor" opacity=".88"/>'
      : rank === 12
        ? '<path d="M28 52 Q36 39 50 44 Q64 39 72 52Z" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="50" cy="39" r="3" fill="currentColor"/>'
        : '<path d="M32 50 L50 38 L68 50 L50 56Z" fill="none" stroke="currentColor" stroke-width="2.2"/>';
    return `<svg class="card-art" viewBox="0 0 100 140" aria-hidden="true">` +
      `<rect x="16" y="34" width="68" height="78" rx="6" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".28"/>` +
      crown +
      `<g transform="translate(36 62) scale(1.16)">${PIP_PATHS[suit]}</g>` +
      `<text x="50" y="103" text-anchor="middle" font-size="14" font-weight="600" letter-spacing="2" fill="currentColor" opacity=".55">${rank === 13 ? 'KING' : rank === 12 ? 'QUEEN' : 'JACK'}</text>` +
      `</svg>`;
  }

  function centerArt(rank, suit) {
    if (rank >= 11) return courtGlyph(rank, suit);
    if (rank === 1) {
      return `<svg class="card-art" viewBox="0 0 100 140" aria-hidden="true">` +
        `<g transform="translate(26 49) scale(2)">${PIP_PATHS[suit]}</g>` +
        `</svg>`;
    }
    const pts = PIP_GRID[rank];
    let body = '';
    for (const [x, y, , flip] of pts) {
      const tf = flip
        ? `translate(${x + 8} ${y + 8}) rotate(180) scale(0.68)`
        : `translate(${x - 8} ${y - 8}) scale(0.68)`;
      body += `<g transform="${tf}">${PIP_PATHS[suit]}</g>`;
    }
    return `<svg class="card-art" viewBox="0 0 100 140" aria-hidden="true">${body}</svg>`;
  }

  const faceCache = new Map();
  function faceInnerHTML(card) {
    if (faceCache.has(card)) return faceCache.get(card);
    const suit = KlondikeEngine.suitOf(card);
    const rank = KlondikeEngine.rankOf(card);
    const label = KlondikeEngine.RANK_LABELS[rank];
    const html =
      `<div class="card-head">` +
      `<span class="card-rank">${label}</span>` +
      pipSVG(suit, 'card-suit') +
      `</div>` +
      `<div class="card-center-sm">${pipSVG(suit, 'card-pip-sm')}</div>` +
      centerArt(rank, suit);
    faceCache.set(card, html);
    return html;
  }

  function createCardElement(card, up) {
    const el = document.createElement('div');
    const suit = KlondikeEngine.suitOf(card);
    const rank = KlondikeEngine.rankOf(card);
    el.className = 'card ' + (up ? 'face-up' : 'face-down') + ' suit-' + suit;
    el.dataset.card = String(card);
    if (up) {
      el.setAttribute('aria-label', KlondikeEngine.cardLabel(card));
      el.innerHTML = faceInnerHTML(card);
      if (rank === 10) el.classList.add('rank-10');
    } else {
      el.setAttribute('aria-label', 'Card');
    }
    return el;
  }

  return { pipSVG, faceInnerHTML, createCardElement };
})();
