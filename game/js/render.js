// render.js — turns game state into the table DOM. Full re-render on every
// change (the board is small); main.js owns input via event delegation on
// data-action attributes, fx.js layers animation on top after each render.

import { KEYWORD_TEXT, RARITY, SCHOOLS, cardById } from './cards.js';
import { attackTargets, canAfford, sideOf, spellTargets } from './state.js';
import { intentFor } from './ai.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Original geometric card art: each spirit is a little arrangement of shapes
// in its school colour over a deep gradient — no images, no borrowed art.
const ART_SHAPES = {
  imp: '<circle cx="50" cy="42" r="17"/><path d="M36 32 L28 12 L46 24 Z"/><path d="M64 32 L72 12 L54 24 Z"/><circle cx="43" cy="42" r="3.4" fill="#1b1026"/><circle cx="57" cy="42" r="3.4" fill="#1b1026"/>',
  fox: '<path d="M22 66 L50 30 L78 66 L62 78 L38 78 Z"/><path d="M30 34 L24 14 L44 26 Z"/><path d="M70 34 L76 14 L56 26 Z"/><circle cx="42" cy="52" r="3.2" fill="#1b1026"/><circle cx="58" cy="52" r="3.2" fill="#1b1026"/>',
  warden: '<rect x="34" y="22" width="32" height="48" rx="7"/><path d="M50 8 L64 24 L36 24 Z"/><rect x="44" y="38" width="12" height="18" rx="5" fill="#ffe9b0"/>',
  dancer: '<path d="M50 10 Q72 38 58 62 Q50 76 42 62 Q28 38 50 10 Z"/><circle cx="50" cy="46" r="6" fill="#ffe9b0"/>',
  burst: '<path d="M50 8 L58 38 L88 30 L64 50 L84 72 L55 60 L50 90 L45 60 L16 72 L36 50 L12 30 L42 38 Z"/>',
  beacon: '<path d="M42 86 L50 26 L58 86 Z"/><circle cx="50" cy="20" r="11" fill="#ffe9b0"/><path d="M18 34 L38 26 L20 46 Z" opacity=".65"/><path d="M82 34 L62 26 L80 46 Z" opacity=".65"/>',
  koi: '<path d="M18 52 Q42 28 66 44 Q84 56 66 68 Q42 82 18 52 Z"/><path d="M18 52 L6 38 L8 66 Z"/><circle cx="62" cy="50" r="3.4" fill="#0b2233"/>',
  caller: '<circle cx="50" cy="34" r="14"/><path d="M28 84 Q50 52 72 84 Z"/><path d="M14 66 Q26 58 38 66" stroke-width="5" fill="none"/><path d="M62 66 Q74 58 86 66" stroke-width="5" fill="none"/>',
  serpent: '<path d="M14 72 Q34 40 54 62 Q72 82 88 44" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="88" cy="40" r="9"/><circle cx="90" cy="38" r="2.6" fill="#0b2233"/>',
  golem: '<rect x="28" y="30" width="44" height="46" rx="9"/><rect x="38" y="12" width="24" height="20" rx="6"/><circle cx="44" cy="22" r="3" fill="#dff4ff"/><circle cx="56" cy="22" r="3" fill="#dff4ff"/><rect x="14" y="38" width="13" height="30" rx="6"/><rect x="73" y="38" width="13" height="30" rx="6"/>',
  lamp: '<path d="M38 18 h24 l5 14 h-34 Z"/><rect x="36" y="34" width="28" height="34" rx="8"/><path d="M50 42 Q60 54 50 64 Q40 54 50 42 Z" fill="#ffe9b0"/><rect x="40" y="72" width="20" height="7" rx="3"/>',
  frost: '<path d="M50 8 V90 M16 30 L84 70 M84 30 L16 70" stroke-width="7" stroke-linecap="round"/><circle cx="50" cy="49" r="9" fill="#eaf7ff"/>',
  pup: '<circle cx="50" cy="52" r="21"/><path d="M34 40 L26 18 L46 30 Z"/><path d="M66 40 L74 18 L54 30 Z"/><circle cx="43" cy="50" r="3.2" fill="#10260f"/><circle cx="57" cy="50" r="3.2" fill="#10260f"/><path d="M50 60 l-5 6 h10 Z" fill="#10260f"/>',
  bear: '<circle cx="50" cy="54" r="25"/><circle cx="30" cy="34" r="10"/><circle cx="70" cy="34" r="10"/><ellipse cx="50" cy="64" rx="11" ry="8" fill="#e8f5df"/><circle cx="41" cy="50" r="3.2" fill="#10260f"/><circle cx="59" cy="50" r="3.2" fill="#10260f"/>',
  archer: '<path d="M34 10 Q74 50 34 90" stroke-width="7" fill="none"/><path d="M34 10 L34 90" stroke-width="3"/><path d="M24 50 H82 M70 40 L84 50 L70 60" stroke-width="6" fill="none"/>',
  treant: '<rect x="43" y="44" width="14" height="42" rx="6"/><circle cx="50" cy="30" r="23"/><circle cx="30" cy="42" r="14"/><circle cx="70" cy="42" r="14"/><circle cx="43" cy="30" r="3" fill="#10260f"/><circle cx="57" cy="30" r="3" fill="#10260f"/>',
  growth: '<path d="M50 88 V46" stroke-width="7" stroke-linecap="round"/><path d="M50 52 Q24 52 18 26 Q46 28 50 52 Z"/><path d="M50 42 Q76 42 82 16 Q54 18 50 42 Z"/>',
  volley: '<path d="M16 14 L44 66 M38 10 L58 62 M60 10 L72 58 M82 16 L84 54" stroke-width="6" stroke-linecap="round"/><path d="M44 66 l-9 2 l6 8 Z M58 62 l-9 1 l5 8 Z M72 58 l-9 0 l4 8 Z"/>',
  moth: '<ellipse cx="30" cy="44" rx="20" ry="13" transform="rotate(-28 30 44)"/><ellipse cx="70" cy="44" rx="20" ry="13" transform="rotate(28 70 44)"/><ellipse cx="50" cy="54" rx="8" ry="20"/><path d="M44 36 Q34 20 24 18 M56 36 Q66 20 76 18" stroke-width="4" fill="none"/>',
  duelist: '<circle cx="42" cy="30" r="13"/><path d="M28 86 Q34 52 52 48 L70 62 L62 72 L48 62 L44 86 Z"/><path d="M58 44 L88 18" stroke-width="6" stroke-linecap="round"/>',
  umbral: '<path d="M50 8 Q78 30 74 58 Q70 84 50 92 Q30 84 26 58 Q22 30 50 8 Z"/><circle cx="41" cy="44" r="4" fill="#f3e8ff"/><circle cx="59" cy="44" r="4" fill="#f3e8ff"/>',
  herald: '<circle cx="50" cy="26" r="14"/><path d="M30 90 L42 44 h16 L70 90 Z"/><path d="M20 44 Q50 30 80 44" stroke-width="6" fill="none"/><circle cx="50" cy="26" r="5" fill="#f3e8ff"/>',
  siphon: '<path d="M28 16 Q50 44 72 16 Q66 52 50 58 Q34 52 28 16 Z"/><path d="M50 58 V84" stroke-width="6" stroke-linecap="round"/><circle cx="50" cy="90" r="5"/>',
  eclipse: '<circle cx="50" cy="50" r="27" fill="#241536"/><circle cx="50" cy="50" r="33" fill="none" stroke-width="5"/><path d="M50 4 V16 M50 84 V96 M4 50 H16 M84 50 H96" stroke-width="5" stroke-linecap="round"/>',
};

export function artSvg(card, cls = 'card-art') {
  const school = SCHOOLS[card.school];
  const shapes = ART_SHAPES[card.art] || ART_SHAPES.lamp;
  return `<svg class="${cls}" viewBox="0 0 100 100" aria-hidden="true">
    <defs><linearGradient id="g-${card.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${school.deep}"/><stop offset="1" stop-color="#17102a"/>
    </linearGradient></defs>
    <rect width="100" height="100" fill="url(#g-${card.id})"/>
    <circle cx="50" cy="50" r="36" fill="${school.colour}" opacity="0.16"/>
    <g fill="${school.colour}" stroke="${school.colour}">${shapes}</g>
  </svg>`;
}

function keywordChips(card) {
  const kws = [...(card.keywords || [])];
  if (card.spark) kws.push('spark');
  return kws.map((k) =>
    `<span class="kw kw-${k}" title="${esc(KEYWORD_TEXT[k] || 'Spark — effect when played')}">${k}</span>`).join('');
}

// A full readable card, as held in the player's hand (and on the title screen).
export function handCardHtml(card, { index = null, playable = false, selected = false, resonating = false } = {}) {
  const school = SCHOOLS[card.school];
  const stats = card.kind === 'creature'
    ? `<span class="stat atk" title="Attack">${card.atk}</span><span class="stat hp" title="Health">${card.hp}</span>`
    : `<span class="stat spell-mark" title="Spell">✦</span>`;
  return `<article class="card school-${card.school} ${playable ? 'playable' : 'unplayable'} ${selected ? 'selected' : ''}"
      ${index !== null ? `data-action="hand" data-index="${index}"` : ''}
      style="--school:${school.colour};--deep:${school.deep}"
      title="${esc(card.name)} — ${esc(card.text)}">
    <header><span class="cost" title="Energy cost">${card.cost}</span>
      <span class="card-name">${esc(card.name)}</span>
      <span class="sigil" title="${school.name}">${school.sigil}</span></header>
    ${artSvg(card)}
    <div class="type-line">${school.name} ${card.kind}${resonating ? ' · <b class="resonates">resonates +1</b>' : ''}</div>
    <p class="card-text">${esc(card.text)}</p>
    <footer>${keywordChips(card)}<span class="rarity" style="--gem:${RARITY[card.rarity].colour}" title="${RARITY[card.rarity].label}"></span>${stats}</footer>
    ${index !== null ? `<span class="key-hint">${index + 1}</span>` : ''}
  </article>`;
}

// A creature standing on the board: compact, but cost/attack/health stay big.
export function boardCardHtml(creature, { targetable = false, selected = false, ready = false } = {}) {
  const card = cardById(creature.cardId);
  const school = SCHOOLS[creature.school];
  const hurt = creature.hp < creature.maxHp;
  return `<article class="board-card school-${creature.school}
      ${creature.exhausted ? 'exhausted' : ''} ${creature.frozen ? 'frozen' : ''}
      ${targetable ? 'targetable' : ''} ${selected ? 'selected' : ''} ${ready ? 'ready' : ''}
      ${creature.justPlayed ? 'just-played' : ''}"
    data-action="creature" data-uid="${creature.uid}"
    style="--school:${school.colour};--deep:${school.deep}"
    title="${esc(creature.name)} ${creature.atk}/${creature.hp} — ${esc(card.text)}">
    <header><span class="cost small">${card.cost}</span><span class="card-name">${esc(creature.name)}</span>
      <span class="sigil">${school.sigil}</span></header>
    ${artSvg(card, 'board-art')}
    <div class="board-kws">${keywordChips(card)}${creature.frozen ? '<span class="kw kw-frozen">frozen</span>' : ''}</div>
    <footer><span class="stat atk">${creature.atk}</span><span class="stat hp ${hurt ? 'hurt' : ''}">${creature.hp}</span></footer>
  </article>`;
}

function energyOrbs(s) {
  let orbs = '';
  for (let i = 0; i < s.maxEnergy; i++) {
    orbs += `<span class="orb ${i < s.energy ? 'full' : 'spent'}"></span>`;
  }
  return `<span class="orbs" title="Energy ${s.energy}/${s.maxEnergy}">${orbs}</span>`;
}

function heroPanel(state, side, ui) {
  const s = sideOf(state, side);
  const isAi = side === 'ai';
  const targetable = ui.targets.has(`hero:${side}`);
  const lifePct = Math.max(0, Math.min(100, (s.life / s.maxLife) * 100));
  return `<div class="hero-panel ${isAi ? 'hero-ai' : 'hero-player'} ${targetable ? 'targetable' : ''}"
      data-action="hero" data-side="${side}" id="hero-${side}">
    <div class="hero-portrait ${isAi ? 'portrait-gloam' : 'portrait-ember'}">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d="M38 14 h24 l6 16 h-36 Z" fill="currentColor" opacity=".55"/>
        <rect x="34" y="32" width="32" height="42" rx="9" fill="none" stroke="currentColor" stroke-width="5"/>
        <path d="M50 42 Q63 56 50 68 Q37 56 50 42 Z" fill="#ffe9b0"/>
        <rect x="40" y="78" width="20" height="7" rx="3" fill="currentColor" opacity=".55"/>
      </svg>
    </div>
    <div class="hero-meta">
      <div class="hero-name">${esc(s.name)}</div>
      <div class="life-row">
        <span class="life-num ${s.life <= 6 ? 'life-low' : ''}" title="Life">${s.life}</span>
        <span class="life-bar"><span style="width:${lifePct}%"></span></span>
        <span class="life-max">/ ${s.maxLife} life</span>
      </div>
      <div class="hero-sub">${energyOrbs(s)}<span class="energy-num">${s.energy}/${s.maxEnergy}</span>
        <span class="pile" title="Cards left in deck">deck ${s.deck.length}</span>
        <span class="pile" title="Discarded cards">discard ${s.discard.length}</span></div>
    </div>
  </div>`;
}

function cardBacks(count) {
  let backs = '';
  for (let i = 0; i < count; i++) {
    backs += `<div class="card-back" style="--tilt:${(i - (count - 1) / 2) * 4}deg" title="Marrow's hand"></div>`;
  }
  return `<div class="opp-hand" aria-label="Rival hand, ${count} cards">${backs}
    <span class="opp-hand-count">${count} in hand</span></div>`;
}

function laneHtml(state, side, ui) {
  const board = sideOf(state, side).board;
  if (!board.length) {
    return `<div class="lane-empty">${side === 'ai' ? 'Marrow has no creatures standing' : 'Your lane is empty — play a creature'}</div>`;
  }
  return board.map((c) => boardCardHtml(c, {
    targetable: ui.targets.has(c.uid),
    selected: ui.selectedAttacker === c.uid,
    ready: side === 'player' && state.turn === 'player' && !c.exhausted && !c.frozen && c.atk > 0,
  })).join('');
}

export function currentTargets(state, ui) {
  const targets = new Set();
  if (state.phase !== 'playing' || state.turn !== 'player' || ui.busy) return targets;
  if (ui.selectedHand !== null) {
    const card = cardById(sideOf(state, 'player').hand[ui.selectedHand]);
    if (card) for (const t of spellTargets(state, 'player', card)) targets.add(t);
  } else if (ui.selectedAttacker !== null) {
    for (const t of attackTargets(state, 'player')) targets.add(t);
  }
  return targets;
}

export function renderGame(state, ui) {
  ui.targets = currentTargets(state, ui);
  const player = sideOf(state, 'player');
  const ai = sideOf(state, 'ai');
  const myTurn = state.turn === 'player' && state.phase === 'playing' && !ui.busy;

  document.getElementById('opp-row').innerHTML =
    heroPanel(state, 'ai', ui) + cardBacks(ai.hand.length) +
    `<div class="opp-note">Turn ${state.turnNumber}<br>${state.difficulty} duel</div>`;
  document.getElementById('opp-lane').innerHTML = laneHtml(state, 'ai', ui);
  document.getElementById('player-lane').innerHTML = laneHtml(state, 'player', ui);

  const hand = player.hand.map((id, i) => {
    const card = cardById(id);
    return handCardHtml(card, {
      index: i,
      playable: myTurn && canAfford(state, 'player', card),
      selected: ui.selectedHand === i,
      resonating: (state.schoolsThisTurn[card.school] || 0) > 0,
    });
  }).join('');
  document.getElementById('player-row').innerHTML =
    heroPanel(state, 'player', ui) +
    `<div class="player-hand ${player.hand.length > 6 ? 'crowded' : ''}">${hand || '<div class="lane-empty">No cards in hand</div>'}</div>` +
    `<div class="controls">
       <div class="energy-big" title="Your energy">${player.energy}<small>/${player.maxEnergy} energy</small></div>
       <button id="btn-end" class="end-btn ${ui.endArmed ? 'end-armed' : ''}" data-action="end" ${myTurn ? '' : 'disabled'}>
         ${state.turn !== 'player' ? 'Marrow…' : ui.endArmed ? 'End anyway?' : 'End Turn'}</button>
       <div class="controls-hint">${ui.endArmed ? 'moves remain — click again' : 'E / Space'}</div>
     </div>`;

  const banner = document.getElementById('turn-banner');
  banner.textContent = state.phase !== 'playing'
    ? (state.phase === 'won' ? 'The rival flame is out!' : 'Your flame has guttered…')
    : state.turn === 'player' ? `Turn ${state.turnNumber} — your flame` : `Turn ${state.turnNumber} — Marrow's flame`;
  banner.className = state.turn === 'player' ? 'banner-player' : 'banner-ai';

  const played = Object.entries(state.schoolsThisTurn).filter(([, n]) => n > 0);
  document.getElementById('combo-meter').innerHTML = played.length
    ? 'Resonance: ' + played.map(([school, n]) =>
        `<span class="combo-pip" style="--school:${SCHOOLS[school].colour}">${SCHOOLS[school].sigil} ${SCHOOLS[school].name} ×${n}${n >= 1 ? ' — next +1' : ''}</span>`).join(' ')
    : 'Resonance: play two of a school in one turn to strengthen the second';
  document.getElementById('hint-line').textContent = ui.hint || '';

  document.getElementById('intent-box').innerHTML =
    `<div class="intent-title">Marrow's intent</div><div>${esc(intentFor(state))}</div>`;
  const logEl = document.getElementById('log');
  logEl.innerHTML = state.log.slice(-26).map((entry) =>
    `<div class="log-line log-${entry.tone || 'plain'}">${esc(entry.text)}</div>`).join('');
  logEl.scrollTop = logEl.scrollHeight;
  document.getElementById('glossary-mini').innerHTML =
    '<b>Guard</b> blocks attacks · <b>Swift</b> strikes at once · <b>Drain</b> heals · <b>Spark</b> fires on play · spells slip past Guard';
}
