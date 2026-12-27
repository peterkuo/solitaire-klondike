'use strict';

/* Klondike Solitaire UI controller — tap-to-move, smooth pointer drag, unlimited undo/forward. */
const el = id => document.getElementById(id);

const KEYS = {
  lang: 'solitaire-klondike.language',
  prefs: 'solitaire-klondike.prefs',
  stats: 'solitaire-klondike.stats',
  game: 'solitaire-klondike.state'
};

const DEFAULT_PREFS = {
  drawCount: 1,
  guaranteed: true,
  suits: 'classic',
  theme: 'pine',
  shellTheme: 'warm',
  shellCustomColor: '#e6dfd3',
  sound: false
};

const DEFAULT_STATS = {
  played: 0,
  won: 0,
  bestScore: 0,
  bestTime: null,
  streak: 0,
  maxStreak: 0,
  poolCursor1: 0,
  poolCursor3: 0
};

let prefs = { ...DEFAULT_PREFS };
let stats = { ...DEFAULT_STATS };
let gameState = null;
let undoStack = [];
let redoStack = [];
let activeHint = null;
let autoCompleting = false;
let autoTimer = 0;
let tickTimer = 0;
let dragCtx = null;
let toastTimer = 0;
let resetArmedUntil = 0;
let audioCtx = null;
let currentLang = 'en';
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));

const language = el('language');
const helpDialog = el('helpDialog');
const shareDialog = el('shareDialog');
const winDialog = el('winDialog');
const toast = el('toast');

function safeReadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function loadPrefs() {
  const saved = safeReadJSON(KEYS.prefs, {});
  prefs = {
    drawCount: saved.drawCount === 3 ? 3 : 1,
    guaranteed: typeof saved.guaranteed === 'boolean' ? saved.guaranteed : true,
    suits: saved.suits === 'four' ? 'four' : 'classic',
    theme: ['pine', 'linen', 'navy', 'night'].includes(saved.theme) ? saved.theme : 'pine',
    shellTheme: ['warm', 'parchment', 'moss', 'stone', 'pineDark', 'walnut', 'custom'].includes(saved.shellTheme) ? saved.shellTheme : 'warm',
    shellCustomColor: typeof saved.shellCustomColor === 'string' ? saved.shellCustomColor : '#e6dfd3',
    sound: Boolean(saved.sound)
  };
}

function loadStats() {
  const s = safeReadJSON(KEYS.stats, {});
  const num = (v, min = 0) => (Number.isFinite(v) && v >= min ? Math.floor(v) : min);
  stats = {
    played: num(s.played),
    won: num(s.won),
    bestScore: num(s.bestScore),
    bestTime: Number.isFinite(s.bestTime) && s.bestTime > 0 ? Math.floor(s.bestTime) : null,
    streak: num(s.streak),
    maxStreak: num(s.maxStreak),
    poolCursor1: num(s.poolCursor1),
    poolCursor3: num(s.poolCursor3)
  };
}

function savePrefs() { safeWriteJSON(KEYS.prefs, prefs); }
function saveStats() { safeWriteJSON(KEYS.stats, stats); }
function saveGame() {
  if (!gameState) return;
  safeWriteJSON(KEYS.game, {
    state: gameState,
    undo: undoStack.slice(-250) // persist generous recent history while keeping storage light
  });
}

function t(key, vars) {
  const dict = messages[currentLang] || messages.en;
  let str = dict[key] ?? messages.en[key] ?? '';
  if (vars) {
    for (const [k, v] of Object.entries(vars)) str = str.replaceAll('{' + k + '}', String(v));
  }
  return str;
}

function showToast(message, durationMs = 1900) {
  if (!toast) return;
  clearTimeout(toastTimer);
  toast.textContent = String(message ?? '');
  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(() => {
    toast.classList.remove('show');
    if (typeof toast.hidePopover === 'function') {
      try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    }
  }, durationMs);
}

function playSound(kind) {
  if (!prefs.sound) return;
  try {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    if (!audioCtx) audioCtx = new AudioCtor();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    if (kind === 'win') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.setValueAtTime(659.25, now + 0.08);
      osc.frequency.setValueAtTime(783.99, now + 0.16);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (kind === 'foundation') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(480, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.06);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(kind === 'draw' ? 280 : 340, now);
      osc.frequency.exponentialRampToValueAtTime(kind === 'draw' ? 190 : 250, now + 0.035);
      gain.gain.setValueAtTime(0.035, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  } catch {}
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m + ':' + String(r).padStart(2, '0');
}

const SHELL_PRESETS = {
  warm: { tone: 'light' },
  parchment: { tone: 'light' },
  moss: { tone: 'light' },
  stone: { tone: 'light' },
  pineDark: { tone: 'dark' },
  walnut: { tone: 'dark' }
};
const SHELL_CUSTOM_VARS = ['--bg', '--surface', '--surface-alt', '--line', '--ink', '--ink-soft', '--accent-ui', '--accent-ui-ink', '--danger'];
function parseHexColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return null;
  const v = parseInt(m[1], 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
function rgbToHex(rgb) {
  return '#' + rgb.map(n => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')).join('');
}
function mixRgb(a, b, r) {
  return [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r, a[2] + (b[2] - a[2]) * r];
}
function relLum(rgb) {
  const f = c => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrastRatio(a, b) {
  const l1 = relLum(a), l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
function applyShellTheme() {
  const root = document.documentElement;
  const theme = prefs.shellTheme || 'warm';
  const customHex = parseHexColor(prefs.shellCustomColor) ? prefs.shellCustomColor : '#e6dfd3';
  for (const v of SHELL_CUSTOM_VARS) root.style.removeProperty(v);
  if (theme === 'custom') {
    const bg = parseHexColor(customHex);
    const isDark = relLum(bg) < 0.25;
    const white = [255, 255, 255], black = [0, 0, 0];
    const surface = isDark ? mixRgb(bg, white, 0.065) : mixRgb(bg, white, relLum(bg) > 0.78 ? 0.55 : 0.28);
    const surfaceAlt = isDark ? mixRgb(bg, white, 0.13) : mixRgb(bg, black, 0.075);
    const line = isDark ? mixRgb(bg, white, 0.26) : mixRgb(bg, black, 0.18);
    let ink = isDark ? [237, 244, 240] : [22, 24, 21];
    if (contrastRatio(ink, bg) < 7 || contrastRatio(ink, surface) < 7) {
      ink = contrastRatio(white, bg) >= contrastRatio(black, bg) ? white : black;
    }
    const tone = relLum(ink) > 0.5 ? 'dark' : 'light';
    let muted = mixRgb(ink, surface, 0.28);
    if (contrastRatio(muted, surface) < 4.8) muted = mixRgb(ink, surface, 0.16);
    root.dataset.shell = 'custom';
    root.dataset.themeTone = tone;
    root.style.setProperty('--bg', rgbToHex(bg));
    root.style.setProperty('--surface', rgbToHex(surface));
    root.style.setProperty('--surface-alt', rgbToHex(surfaceAlt));
    root.style.setProperty('--line', rgbToHex(line));
    root.style.setProperty('--ink', rgbToHex(ink));
    root.style.setProperty('--ink-soft', rgbToHex(muted));
    root.style.setProperty('--accent-ui', tone === 'dark' ? '#83d4ad' : '#284a3b');
    root.style.setProperty('--accent-ui-ink', tone === 'dark' ? '#102019' : '#f7f4ec');
    root.style.setProperty('--danger', tone === 'dark' ? '#ff8a80' : '#a8261c');
  } else {
    const preset = SHELL_PRESETS[theme] || SHELL_PRESETS.warm;
    root.dataset.shell = SHELL_PRESETS[theme] ? theme : 'warm';
    root.dataset.themeTone = preset.tone;
  }
  document.querySelectorAll('#helpShellSwatches .shell-swatch').forEach(btn => {
    const on = btn.dataset.swatch === (SHELL_PRESETS[theme] ? theme : (theme === 'custom' ? '' : 'warm'));
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-checked', String(on));
  });
  const customInp = el('helpShellColor');
  if (customInp) customInp.value = customHex;
  const customWrap = customInp?.closest('.shell-swatch-custom');
  if (customWrap) customWrap.classList.toggle('active', theme === 'custom');
}

function applyAppearance() {
  document.documentElement.dataset.theme = prefs.theme;
  document.documentElement.dataset.suits = prefs.suits;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    const colors = { pine: '#2e4d3f', linen: '#e6e2d5', navy: '#26384b', night: '#222524' };
    metaTheme.setAttribute('content', colors[prefs.theme] || '#2e4d3f');
  }
  el('optDraw1').setAttribute('aria-pressed', String(prefs.drawCount === 1));
  el('optDraw3').setAttribute('aria-pressed', String(prefs.drawCount === 3));
  el('solvableToggle').checked = prefs.guaranteed;
  el('optSuitClassic').setAttribute('aria-pressed', String(prefs.suits === 'classic'));
  el('optSuitFour').setAttribute('aria-pressed', String(prefs.suits === 'four'));
  for (const name of ['pine', 'linen', 'navy', 'night']) {
    el('theme' + name[0].toUpperCase() + name.slice(1)).setAttribute('aria-pressed', String(prefs.theme === name));
  }
  el('soundToggle').checked = prefs.sound;
  applyShellTheme();
}

function initLanguage() {
  try { choice ||= matchLanguage(localStorage.getItem(KEYS.lang)); } catch {}
  el('version').textContent = RELEASE + ' · Beta';
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));
}

function translate() {
  currentLang = choice || detectLanguage(navigator.languages, navigator.language);
  const dict = messages[currentLang] || messages.en;
  document.documentElement.lang = currentLang;
  document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
  document.title = dict.title;
  language.options[0].textContent = dict.auto;
  language.value = choice || 'auto';
  el('language').setAttribute('aria-label', dict.language);
  el('help').setAttribute('aria-label', dict.help);
  el('close').setAttribute('aria-label', dict.close);
  el('closeShare').setAttribute('aria-label', dict.close);
  el('closeWin').setAttribute('aria-label', dict.close);
  el('shareBtn').setAttribute('aria-label', dict.shareBtnLabel);
  const swatchKeys = {
    warm: 'shellWarm', parchment: 'shellParchment', moss: 'shellMoss',
    stone: 'shellStone', pineDark: 'shellPineDark', walnut: 'shellWalnut'
  };
  document.querySelectorAll('#helpShellSwatches .shell-swatch').forEach(btn => {
    const label = t(swatchKeys[btn.dataset.swatch] || 'shellWarm');
    if (label) { btn.setAttribute('aria-label', label); btn.title = label; }
  });
  const shellGrp = el('helpShellSwatches');
  if (shellGrp) shellGrp.setAttribute('aria-label', t('shellTheme'));
  const customInp = el('helpShellColor');
  if (customInp) customInp.setAttribute('aria-label', t('shellCustom'));
  const customWrap = customInp?.closest('.shell-swatch-custom');
  if (customWrap) customWrap.title = t('shellCustom');
  for (const node of document.querySelectorAll('[data-text]')) {
    const k = node.dataset.text;
    if (dict[k]) node.textContent = dict[k];
  }
  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'solitaire-klondike', v: RELEASE, lang: currentLang });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  renderHud();
  renderStatsGrid();
}

function renderHud() {
  if (!gameState) return;
  el('scoreVal').textContent = String(gameState.score);
  el('movesVal').textContent = String(gameState.moves);
  el('timeVal').textContent = formatTime(gameState.elapsedSec);
  const modeLabel = gameState.drawCount === 3 ? t('draw3') : t('draw1');
  el('drawModeBtn').textContent = modeLabel;
  const tag = gameState.guaranteed ? t('solvableTag') : t('randomTag');
  const num = gameState.dealIndex > 0 ? gameState.dealIndex : (gameState.seed % 10000);
  el('dealBadge').textContent = '#' + num + ' · ' + tag;
  el('undoBtn').disabled = undoStack.length === 0 || autoCompleting;
  el('redoBtn').disabled = redoStack.length === 0 || autoCompleting;
  const canAuto = !autoCompleting && KlondikeEngine.canAutoComplete(gameState);
  el('autoBtn').hidden = !canAuto;
}

function renderStatsGrid() {
  const grid = el('statsGrid');
  if (!grid) return;
  const rate = stats.played > 0 ? Math.round((stats.won / stats.played) * 100) + '%' : '0%';
  const items = [
    [t('statPlayed'), stats.played],
    [t('statWon'), stats.won],
    [t('statRate'), rate],
    [t('statBestScore'), stats.bestScore],
    [t('statBestTime'), stats.bestTime ? formatTime(stats.bestTime) : '—'],
    [t('statStreak'), stats.streak]
  ];
  grid.replaceChildren();
  for (const [label, value] of items) {
    const card = document.createElement('div');
    card.className = 'stat-card';
    const strong = document.createElement('strong');
    strong.textContent = String(value);
    const span = document.createElement('span');
    span.textContent = label;
    card.append(strong, span);
    grid.append(card);
  }
}

function getColumnOffsets(col, colWidth) {
  const baseDown = Math.max(7, Math.min(13, Math.round(colWidth * 0.14)));
  const baseUp = Math.max(20, Math.min(34, Math.round(colWidth * 0.31)));
  // Dynamically tighten tall columns so they remain readable on short screens.
  const topSpace = window.innerHeight < 520 ? 150 : 250;
  const avail = Math.max(220, window.innerHeight - topSpace - Math.round(colWidth * 1.4));
  let downCount = 0;
  let upGaps = 0;
  for (let i = 0; i < col.length - 1; i++) {
    if (col[i].up) upGaps++;
    else downCount++;
  }
  const rawHeight = downCount * baseDown + upGaps * baseUp;
  if (rawHeight <= avail || rawHeight === 0) return { down: baseDown, up: baseUp };
  const scale = avail / rawHeight;
  return {
    down: Math.max(5, Math.floor(baseDown * scale)),
    up: Math.max(15, Math.floor(baseUp * scale))
  };
}

function isHintCard(zone, idx, pos) {
  if (!activeHint) return false;
  if (activeHint.kind === 'draw' || activeHint.kind === 'recycle') {
    return zone === 'stock';
  }
  const f = activeHint.from;
  if (!f || f.zone !== zone) return false;
  if (zone === 'waste') return true;
  if (zone === 'tableau') return f.idx === idx && pos >= f.pos;
  return false;
}

function isHintDest(zone, idx) {
  if (!activeHint || !activeHint.to) return false;
  return activeHint.to.zone === zone && activeHint.to.idx === idx;
}

function renderBoard() {
  if (!gameState) return;
  const stockEl = el('stockSlot');
  const wasteEl = el('wasteSlot');

  // Stock
  stockEl.replaceChildren();
  stockEl.classList.toggle('is-hint', isHintCard('stock'));
  if (gameState.stock.length > 0) {
    const back = KlondikeCards.createCardElement(gameState.stock[gameState.stock.length - 1], false);
    stockEl.append(back);
    const badge = document.createElement('span');
    badge.className = 'stock-badge';
    badge.textContent = String(gameState.stock.length);
    stockEl.append(badge);
  } else {
    const icon = document.createElement('div');
    icon.className = 'stock-empty';
    icon.innerHTML = gameState.waste.length > 0
      ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'
      : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="12" cy="12" r="7" opacity="0.45"/></svg>';
    stockEl.append(icon);
  }

  // Waste (Draw 3 fans up to 3 top cards gently toward col 3)
  wasteEl.replaceChildren();
  const wasteLen = gameState.waste.length;
  if (wasteLen > 0) {
    const showCount = gameState.drawCount === 3 ? Math.min(3, wasteLen) : 1;
    const startIdx = wasteLen - showCount;
    const colWidth = wasteEl.getBoundingClientRect().width || 60;
    const fanStep = Math.max(14, Math.min(26, Math.round(colWidth * 0.34)));
    for (let i = 0; i < showCount; i++) {
      const c = gameState.waste[startIdx + i];
      const node = KlondikeCards.createCardElement(c, true);
      const isTop = i === showCount - 1;
      node.style.left = (i * fanStep) + 'px';
      node.style.zIndex = String(i + 1);
      if (isTop) {
        node.dataset.zone = 'waste';
        node.dataset.pos = String(wasteLen - 1);
        if (isHintCard('waste')) node.classList.add('is-hint');
      } else {
        node.style.pointerEvents = 'none';
      }
      wasteEl.append(node);
    }
  }

  // Foundations
  for (let fi = 0; fi < 4; fi++) {
    const fEl = el('found' + fi);
    const pile = gameState.foundations[fi];
    fEl.replaceChildren();
    fEl.classList.toggle('has-cards', pile.length > 0);
    fEl.classList.toggle('is-hint', isHintDest('foundation', fi));
    if (pile.length > 0) {
      const top = pile[pile.length - 1];
      const node = KlondikeCards.createCardElement(top, true);
      node.dataset.zone = 'foundation';
      node.dataset.idx = String(fi);
      fEl.append(node);
    }
  }

  // Tableau
  const sampleWidth = el('tab0').getBoundingClientRect().width || 60;
  for (let ci = 0; ci < 7; ci++) {
    const tEl = el('tab' + ci);
    const col = gameState.tableau[ci];
    tEl.replaceChildren();
    tEl.classList.toggle('has-cards', col.length > 0);
    tEl.classList.toggle('is-hint', isHintDest('tableau', ci) && col.length === 0);
    const offsets = getColumnOffsets(col, sampleWidth);
    let y = 0;
    for (let pi = 0; pi < col.length; pi++) {
      const item = col[pi];
      const node = KlondikeCards.createCardElement(item.card, item.up);
      node.style.top = y + 'px';
      node.style.zIndex = String(pi + 1);
      if (item.up) {
        node.dataset.zone = 'tableau';
        node.dataset.idx = String(ci);
        node.dataset.pos = String(pi);
        if (isHintCard('tableau', ci, pi)) node.classList.add('is-hint');
        if (isHintDest('tableau', ci) && pi === col.length - 1) node.classList.add('is-hint');
      }
      tEl.append(node);
      if (pi < col.length - 1) y += item.up ? offsets.up : offsets.down;
    }
    const cardH = Math.round(sampleWidth * 1.4);
    tEl.style.minHeight = Math.max(cardH, y + cardH) + 'px';
  }

  renderHud();
}

function stopAutoComplete() {
  if (autoTimer) {
    clearTimeout(autoTimer);
    autoTimer = 0;
  }
  autoCompleting = false;
}

function clearHint() {
  activeHint = null;
}

function commitTransition(nextState, soundKind = 'move') {
  undoStack.push(gameState);
  redoStack = [];
  clearHint();
  gameState = nextState;
  playSound(nextState.won ? 'win' : soundKind);
  saveGame();
  renderBoard();
  if (nextState.won) handleWin();
}

function handleDraw() {
  if (autoCompleting || !gameState || gameState.won) return;
  const res = KlondikeEngine.applyDraw(gameState);
  if (!res) return;
  commitTransition(res.state, 'draw');
}

function handleUndo() {
  if (autoCompleting || undoStack.length === 0) return;
  redoStack.push(gameState);
  gameState = undoStack.pop();
  clearHint();
  playSound('draw');
  saveGame();
  renderBoard();
}

function handleRedo() {
  if (autoCompleting || redoStack.length === 0) return;
  undoStack.push(gameState);
  gameState = redoStack.pop();
  clearHint();
  playSound('move');
  saveGame();
  renderBoard();
  if (gameState.won) handleWin();
}

function handleHint() {
  if (autoCompleting || !gameState || gameState.won) return;
  const h = KlondikeEngine.findHint(gameState);
  activeHint = h;
  renderBoard();
  if (h.kind === 'draw') showToast(t('hintDraw'));
  else if (h.kind === 'recycle') showToast(t('hintRecycle'));
  else if (h.kind === 'none') showToast(t('hintNone'));
  else showToast(t('hintMove', { card: KlondikeEngine.cardLabel(h.card) }));
}

function runAutoCompleteStep() {
  if (!autoCompleting || !gameState || gameState.won) {
    stopAutoComplete();
    renderHud();
    return;
  }
  const mv = KlondikeEngine.findNextFoundationMove(gameState);
  if (mv) {
    const res = KlondikeEngine.applyMove(gameState, mv.from, mv.to);
    if (res) {
      undoStack.push(gameState);
      redoStack = [];
      gameState = res.state;
      playSound(gameState.won ? 'win' : 'foundation');
      saveGame();
      renderBoard();
      if (gameState.won) {
        stopAutoComplete();
        handleWin();
        return;
      }
      autoTimer = setTimeout(runAutoCompleteStep, 65);
      return;
    }
  }
  if (gameState.stock.length > 0 && gameState.drawCount === 1) {
    const res = KlondikeEngine.applyDraw(gameState);
    if (res) {
      undoStack.push(gameState);
      redoStack = [];
      gameState = res.state;
      renderBoard();
      autoTimer = setTimeout(runAutoCompleteStep, 55);
      return;
    }
  }
  stopAutoComplete();
  renderHud();
}

function startAutoComplete() {
  if (autoCompleting || !gameState || !KlondikeEngine.canAutoComplete(gameState)) return;
  clearHint();
  autoCompleting = true;
  renderHud();
  runAutoCompleteStep();
}

function handleWin() {
  stopAutoComplete();
  stats.won++;
  stats.streak++;
  if (stats.streak > stats.maxStreak) stats.maxStreak = stats.streak;
  if (gameState.score > stats.bestScore) stats.bestScore = gameState.score;
  if (gameState.elapsedSec > 0 && (stats.bestTime === null || gameState.elapsedSec < stats.bestTime)) {
    stats.bestTime = gameState.elapsedSec;
  }
  saveStats();
  renderStatsGrid();

  const box = el('winStats');
  box.replaceChildren();
  const rows = [
    [t('score'), gameState.score],
    [t('moves'), gameState.moves],
    [t('time'), formatTime(gameState.elapsedSec)],
    [t('statBestScore'), stats.bestScore],
    [t('statStreak'), stats.streak],
    [t('statWon'), stats.won]
  ];
  for (const [label, val] of rows) {
    const card = document.createElement('div');
    card.className = 'stat-card';
    const strong = document.createElement('strong');
    strong.textContent = String(val);
    const span = document.createElement('span');
    span.textContent = label;
    card.append(strong, span);
    box.append(card);
  }
  if (!winDialog.open) winDialog.showModal();
}

function nextSeedAndMeta(drawCount, guaranteed) {
  if (guaranteed && typeof KlondikeSolvable !== 'undefined') {
    const pool = drawCount === 3 ? KlondikeSolvable.draw3 : KlondikeSolvable.draw1;
    const key = drawCount === 3 ? 'poolCursor3' : 'poolCursor1';
    const idx = stats[key] % pool.length;
    stats[key] = idx + 1;
    saveStats();
    return { seed: pool[idx], guaranteed: true, dealIndex: idx + 1 };
  }
  const buf = new Uint32Array(1);
  if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(buf);
  else buf[0] = (Date.now() ^ Math.floor(Math.random() * 1e9)) >>> 0;
  return { seed: (buf[0] >>> 0) || 1, guaranteed: false, dealIndex: 0 };
}

function startNewGame(opts = {}) {
  stopAutoComplete();
  const savePrevious = Boolean(opts.undoable && gameState);
  const prevState = savePrevious ? gameState : null;
  if (gameState && gameState.moves > 0 && !gameState.won && !opts.replay && !opts.keepStreak) {
    stats.streak = 0;
    saveStats();
  }
  const drawCount = opts.drawCount === 3 ? 3 : opts.drawCount === 1 ? 1 : prefs.drawCount;
  const guaranteed = typeof opts.guaranteed === 'boolean' ? opts.guaranteed : prefs.guaranteed;
  let seed, dealIndex, isGuaranteed;
  if (Number.isFinite(opts.seed)) {
    seed = (opts.seed >>> 0) || 1;
    isGuaranteed = Boolean(opts.guaranteed);
    dealIndex = Number(opts.dealIndex) || 0;
  } else if (opts.replay && gameState) {
    seed = gameState.seed;
    isGuaranteed = gameState.guaranteed;
    dealIndex = gameState.dealIndex;
  } else {
    const picked = nextSeedAndMeta(drawCount, guaranteed);
    seed = picked.seed;
    isGuaranteed = picked.guaranteed;
    dealIndex = picked.dealIndex;
  }
  if (!opts.replay && !opts.fromRestore) {
    stats.played++;
    saveStats();
  }
  clearHint();
  gameState = KlondikeEngine.createDeal(seed, drawCount, { guaranteed: isGuaranteed, dealIndex });
  undoStack = prevState ? [prevState] : [];
  redoStack = [];
  saveGame();
  renderBoard();
  renderStatsGrid();
  if (opts.toast) showToast(opts.toast);
  else if (opts.replay) showToast(t('replayedToast'));
  else if (!opts.silent) {
    const num = dealIndex > 0 ? dealIndex : (seed % 10000);
    showToast(t('newDealToast', { num }));
  }
}

function shakeCard(cardEl) {
  if (!cardEl) return;
  cardEl.classList.remove('shake');
  void cardEl.offsetWidth;
  cardEl.classList.add('shake');
  setTimeout(() => cardEl.classList.remove('shake'), 240);
}

function tryTapAutoMove(source, cardEl) {
  if (autoCompleting || !gameState || gameState.won) return;
  const best = KlondikeEngine.findBestMoveForSource(gameState, source);
  if (!best) {
    shakeCard(cardEl);
    showToast(t('noLegalMove'), 1200);
    return;
  }
  const res = KlondikeEngine.applyMove(gameState, best.from, best.to);
  if (res) {
    commitTransition(res.state, best.to.zone === 'foundation' ? 'foundation' : 'move');
  }
}

function getDropTarget(clientX, clientY, source) {
  const candidates = [];
  for (let fi = 0; fi < 4; fi++) {
    const r = el('found' + fi).getBoundingClientRect();
    if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 8 && clientY <= r.bottom + 8) {
      candidates.push({ zone: 'foundation', idx: fi, el: el('found' + fi), dist: Math.hypot(clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2)) });
    }
  }
  for (let ci = 0; ci < 7; ci++) {
    if (source.zone === 'tableau' && source.idx === ci) continue;
    const tEl = el('tab' + ci);
    const r = tEl.getBoundingClientRect();
    if (clientX >= r.left - 8 && clientX <= r.right + 8 && clientY >= r.top - 8 && clientY <= Math.max(r.bottom + 24, r.top + 160)) {
      candidates.push({ zone: 'tableau', idx: ci, el: tEl, dist: Math.abs(clientX - (r.left + r.width / 2)) });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates[0] || null;
}

function bindBoardPointers() {
  const stockEl = el('stockSlot');
  stockEl.addEventListener('click', () => handleDraw());
  stockEl.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleDraw();
    }
  });

  const board = el('board');
  board.addEventListener('pointerdown', e => {
    if (e.button !== 0 || autoCompleting || !gameState || gameState.won) return;
    const cardEl = e.target.closest('.card.face-up');
    if (!cardEl || !cardEl.dataset.zone) return;
    const zone = cardEl.dataset.zone;
    const idx = Number(cardEl.dataset.idx);
    const pos = Number(cardEl.dataset.pos);
    const source = zone === 'waste'
      ? { zone: 'waste' }
      : zone === 'foundation'
        ? { zone: 'foundation', idx }
        : { zone: 'tableau', idx, pos };

    // Verify valid movable run
    if (zone === 'tableau' && !KlondikeEngine.isValidTableauRun(gameState.tableau[idx], pos)) return;

    const cards = zone === 'waste'
      ? [gameState.waste[gameState.waste.length - 1]]
      : zone === 'foundation'
        ? [gameState.foundations[idx][gameState.foundations[idx].length - 1]]
        : gameState.tableau[idx].slice(pos).map(item => item.card);

    const rect = cardEl.getBoundingClientRect();
    dragCtx = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      cardWidth: rect.width,
      cardHeight: rect.height,
      source,
      cards,
      sourceEl: cardEl,
      dragging: false,
      ghost: null,
      originNodes: [],
      hoverEl: null
    };
    try { cardEl.setPointerCapture(e.pointerId); } catch {}
  });

  board.addEventListener('pointermove', e => {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;
    const dx = e.clientX - dragCtx.startX;
    const dy = e.clientY - dragCtx.startY;
    if (!dragCtx.dragging && Math.hypot(dx, dy) > 6) {
      dragCtx.dragging = true;
      const ghost = document.createElement('div');
      ghost.className = 'drag-ghost';
      ghost.style.width = dragCtx.cardWidth + 'px';
      const step = Math.max(20, Math.min(32, Math.round(dragCtx.cardWidth * 0.3)));
      dragCtx.cards.forEach((c, i) => {
        const gCard = KlondikeCards.createCardElement(c, true);
        gCard.style.width = dragCtx.cardWidth + 'px';
        gCard.style.top = (i * step) + 'px';
        gCard.style.zIndex = String(i + 1);
        ghost.append(gCard);
      });
      document.body.append(ghost);
      dragCtx.ghost = ghost;

      // Dim original dragged card(s)
      if (dragCtx.source.zone === 'tableau') {
        const colEl = el('tab' + dragCtx.source.idx);
        const nodes = [...colEl.querySelectorAll('.card')].slice(dragCtx.source.pos);
        nodes.forEach(n => n.classList.add('is-dragging'));
        dragCtx.originNodes = nodes;
      } else {
        dragCtx.sourceEl.classList.add('is-dragging');
        dragCtx.originNodes = [dragCtx.sourceEl];
      }
    }
    if (dragCtx.dragging && dragCtx.ghost) {
      const gx = e.clientX - dragCtx.offsetX;
      const gy = e.clientY - dragCtx.offsetY;
      dragCtx.ghost.style.transform = `translate3d(${gx}px, ${gy}px, 0)`;
      if (dragCtx.hoverEl) {
        dragCtx.hoverEl.classList.remove('drop-hover');
        dragCtx.hoverEl = null;
      }
      const target = getDropTarget(e.clientX, e.clientY, dragCtx.source);
      if (target) {
        const valid = target.zone === 'foundation'
          ? (dragCtx.cards.length === 1 && KlondikeEngine.canMoveToFoundation(dragCtx.cards[0], target.idx, gameState))
          : KlondikeEngine.canMoveToTableau(dragCtx.cards[0], target.idx, gameState);
        if (valid) {
          target.el.classList.add('drop-hover');
          dragCtx.hoverEl = target.el;
        }
      }
    }
  });

  const endDrag = e => {
    if (!dragCtx || e.pointerId !== dragCtx.pointerId) return;
    const ctx = dragCtx;
    dragCtx = null;
    if (ctx.hoverEl) ctx.hoverEl.classList.remove('drop-hover');
    if (ctx.ghost) ctx.ghost.remove();
    for (const n of ctx.originNodes) n.classList.remove('is-dragging');

    if (!ctx.dragging) {
      tryTapAutoMove(ctx.source, ctx.sourceEl);
      return;
    }
    const target = getDropTarget(e.clientX, e.clientY, ctx.source);
    if (target) {
      const res = KlondikeEngine.applyMove(gameState, ctx.source, { zone: target.zone, idx: target.idx });
      if (res) {
        commitTransition(res.state, target.zone === 'foundation' ? 'foundation' : 'move');
        return;
      }
    }
    renderBoard();
  };

  board.addEventListener('pointerup', endDrag);
  board.addEventListener('pointercancel', endDrag);
}

function shareURLForCurrent() {
  if (!gameState) return location.href;
  const params = new URLSearchParams();
  params.set('deal', String(gameState.seed));
  params.set('draw', String(gameState.drawCount));
  if (gameState.guaranteed) params.set('solv', '1');
  if (location.protocol === 'file:') {
    return 'https://peterkuo.github.io/solitaire-klondike/?' + params.toString();
  }
  return location.origin + location.pathname + '?' + params.toString();
}

function openShareModal() {
  if (!gameState) return;
  const url = shareURLForCurrent();
  const mode = gameState.drawCount === 3 ? t('draw3') : t('draw1');
  const num = gameState.dealIndex > 0 ? gameState.dealIndex : (gameState.seed % 10000);
  el('shareMeta').textContent = gameState.guaranteed
    ? t('shareMetaSolvable', { num, mode })
    : t('shareMetaRandom', { num: gameState.seed, mode });
  el('shareUrl').value = url;

  const qrBox = el('shareQr');
  qrBox.replaceChildren();
  if (typeof QrEncode === 'function') {
    try {
      qrBox.innerHTML = QrEncode(url, 'svg');
    } catch {
      qrBox.textContent = url;
    }
  }
  if (!shareDialog.open) shareDialog.showModal();
}

async function copyText(text, okKey) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      showToast(t(okKey));
      return;
    }
  } catch {}
  try {
    const inp = document.createElement('textarea');
    inp.value = text;
    inp.style.position = 'fixed';
    inp.style.opacity = '0';
    document.body.append(inp);
    inp.select();
    const ok = document.execCommand('copy');
    inp.remove();
    showToast(t(ok ? okKey : 'copyFailed'));
  } catch {
    showToast(t('copyFailed'));
  }
}

function exportStatsJSON() {
  const payload = { app: 'solitaire-klondike', version: RELEASE, exportedAt: new Date().toISOString(), prefs, stats };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.setAttribute('href', URL.createObjectURL(blob));
  a.download = 'solitaire-klondike-stats.json';
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast(t('exportedStats'));
}

function importStatsJSON(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''));
      if (!data || typeof data !== 'object' || !data.stats) throw Error('bad');
      const s = data.stats;
      const num = v => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
      stats = {
        played: num(s.played),
        won: num(s.won),
        bestScore: num(s.bestScore),
        bestTime: Number.isFinite(s.bestTime) && s.bestTime > 0 ? Math.floor(s.bestTime) : null,
        streak: num(s.streak),
        maxStreak: num(s.maxStreak),
        poolCursor1: num(s.poolCursor1),
        poolCursor3: num(s.poolCursor3)
      };
      if (data.prefs && typeof data.prefs === 'object') {
        safeWriteJSON(KEYS.prefs, data.prefs);
        loadPrefs();
        applyAppearance();
      }
      saveStats();
      renderStatsGrid();
      renderBoard();
      showToast(t('importedStats'));
    } catch {
      showToast(t('importFailed'));
    }
  };
  reader.readAsText(file);
}

function setDrawCount(nextDraw) {
  const dc = nextDraw === 3 ? 3 : 1;
  if (prefs.drawCount === dc && gameState && gameState.drawCount === dc) return;
  prefs.drawCount = dc;
  savePrefs();
  applyAppearance();
  const modeLabel = dc === 3 ? t('draw3') : t('draw1');
  startNewGame({ drawCount: dc, undoable: true, keepStreak: true, toast: t('switchedDraw', { mode: modeLabel }) });
}

function bindControls() {
  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(KEYS.lang, choice);
      else localStorage.removeItem(KEYS.lang);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  el('help').onclick = () => { renderStatsGrid(); helpDialog.showModal(); };
  el('shareBtn').onclick = () => openShareModal();
  el('drawModeBtn').onclick = () => setDrawCount(prefs.drawCount === 1 ? 3 : 1);
  el('undoBtn').onclick = () => handleUndo();
  el('redoBtn').onclick = () => handleRedo();
  el('hintBtn').onclick = () => handleHint();
  el('newGameBtn').onclick = () => startNewGame({ undoable: true });
  el('autoBtn').onclick = () => startAutoComplete();

  el('optDraw1').onclick = () => setDrawCount(1);
  el('optDraw3').onclick = () => setDrawCount(3);
  el('solvableToggle').onchange = e => {
    prefs.guaranteed = e.target.checked;
    savePrefs();
  };
  el('optSuitClassic').onclick = () => { prefs.suits = 'classic'; savePrefs(); applyAppearance(); };
  el('optSuitFour').onclick = () => { prefs.suits = 'four'; savePrefs(); applyAppearance(); };
  for (const name of ['pine', 'linen', 'navy', 'night']) {
    el('theme' + name[0].toUpperCase() + name.slice(1)).onclick = () => {
      prefs.theme = name;
      savePrefs();
      applyAppearance();
    };
  }
  el('soundToggle').onchange = e => { prefs.sound = e.target.checked; savePrefs(); };
  document.querySelectorAll('#helpShellSwatches .shell-swatch').forEach(btn => {
    btn.onclick = () => {
      prefs.shellTheme = btn.dataset.swatch || 'warm';
      savePrefs();
      applyShellTheme();
    };
  });
  const helpShellColor = el('helpShellColor');
  if (helpShellColor) {
    helpShellColor.oninput = e => {
      prefs.shellCustomColor = e.target.value;
      prefs.shellTheme = 'custom';
      savePrefs();
      applyShellTheme();
    };
  }
  el('restartDealBtn').onclick = () => { helpDialog.close(); startNewGame({ replay: true }); };

  el('exportStatsBtn').onclick = () => exportStatsJSON();
  el('importStatsBtn').onclick = () => el('importStatsFile').click();
  el('importStatsFile').onchange = e => {
    const file = e.target.files?.[0];
    importStatsJSON(file);
    e.target.value = '';
  };
  el('resetStatsBtn').onclick = () => {
    const now = Date.now();
    if (now > resetArmedUntil) {
      resetArmedUntil = now + 4000;
      showToast(t('resetConfirm'), 3000);
      return;
    }
    resetArmedUntil = 0;
    stats = { ...DEFAULT_STATS };
    saveStats();
    renderStatsGrid();
    showToast(t('statsReset'));
  };

  el('copyShareUrl').onclick = () => copyText(el('shareUrl').value, 'copiedLink');
  el('copyShareText').onclick = () => {
    const mode = gameState.drawCount === 3 ? t('draw3') : t('draw1');
    const num = gameState.dealIndex > 0 ? gameState.dealIndex : (gameState.seed % 10000);
    const summary = t('shareSummary', { num, mode, score: gameState.score, moves: gameState.moves, time: formatTime(gameState.elapsedSec) });
    copyText(summary + '\n' + el('shareUrl').value, 'copiedSummary');
  };

  el('winNewGame').onclick = () => { winDialog.close(); startNewGame(); };
  el('winShare').onclick = () => { winDialog.close(); openShareModal(); };

  document.addEventListener('keydown', e => {
    if (helpDialog.open || shareDialog.open || winDialog.open) return;
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === 'z') {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
    } else if ((e.ctrlKey || e.metaKey) && key === 'y') {
      e.preventDefault();
      handleRedo();
    } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
      if (key === 'z') handleUndo();
      else if (key === 'y') handleRedo();
      else if (key === 'h') handleHint();
      else if (key === ' ') { e.preventDefault(); handleDraw(); }
      else if (key === 'a') startAutoComplete();
    }
  });

  window.addEventListener('resize', () => renderBoard());
}

function startTimer() {
  if (tickTimer) clearInterval(tickTimer);
  tickTimer = setInterval(() => {
    if (!gameState || gameState.won || gameState.moves === 0 || document.hidden || helpDialog.open || shareDialog.open) return;
    gameState.elapsedSec++;
    el('timeVal').textContent = formatTime(gameState.elapsedSec);
    if (gameState.elapsedSec % 5 === 0) saveGame();
  }, 1000);
}

function boot() {
  loadPrefs();
  loadStats();
  applyAppearance();
  initLanguage();
  bindControls();
  bindBoardPointers();
  translate();

  const params = new URLSearchParams(location.search);
  const urlDeal = Number(params.get('deal'));
  const urlDraw = Number(params.get('draw'));
  if (Number.isInteger(urlDeal) && urlDeal > 0) {
    const dc = urlDraw === 3 ? 3 : urlDraw === 1 ? 1 : prefs.drawCount;
    prefs.drawCount = dc;
    savePrefs();
    applyAppearance();
    const isSolv = params.get('solv') === '1';
    const pool = dc === 3 ? KlondikeSolvable.draw3 : KlondikeSolvable.draw1;
    const poolIdx = pool.indexOf(urlDeal >>> 0);
    startNewGame({
      seed: urlDeal >>> 0,
      drawCount: dc,
      guaranteed: isSolv || poolIdx >= 0,
      dealIndex: poolIdx >= 0 ? poolIdx + 1 : 0,
      silent: true
    });
  } else {
    const saved = safeReadJSON(KEYS.game, null);
    if (saved && KlondikeEngine.isValidState(saved.state)) {
      gameState = saved.state;
      undoStack = Array.isArray(saved.undo) ? saved.undo.filter(s => KlondikeEngine.isValidState(s)) : [];
      prefs.drawCount = gameState.drawCount === 3 ? 3 : 1;
      applyAppearance();
      renderBoard();
    } else {
      startNewGame({ silent: true });
    }
  }
  startTimer();
}

boot();
