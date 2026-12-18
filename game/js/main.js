// main.js — boot, screens, input and turn sequencing for Emberlight Duel.
// Rules live in state.js, Marrow's brain in ai.js, DOM in render.js.

import { SCHOOLS, cardById } from './cards.js';
import {
  attack, canAfford, concede, createGame, endTurn, findCreature,
  makeCreature, needsTarget, playCard, pushLog, sideOf,
} from './state.js';
import { TAUNTS, aiNextAction } from './ai.js';
import { handCardHtml, renderGame } from './render.js';
import { flash, floatText, isMuted, setMuted, shake, sfx, sparkBurst, victoryRain } from './fx.js';

const $ = (id) => document.getElementById(id);
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
const SHOT = new URLSearchParams(location.search).get('shot');

let state = null;
let difficulty = 'normal';
const ui = { selectedHand: null, selectedAttacker: null, busy: false, hint: '', targets: new Set() };

function show(screenId) {
  for (const id of ['screen-title', 'screen-game', 'screen-end']) {
    $(id).classList.toggle('hidden', id !== screenId);
  }
}

function render() { if (state) renderGame(state, ui); }
function clearSelection() { ui.selectedHand = null; ui.selectedAttacker = null; ui.hint = ''; ui.endArmed = false; }

function heroEl(side) { return $(`hero-${side}`); }
function creatureEl(uid) { return document.querySelector(`.board-card[data-uid="${uid}"]`); }

// Float life changes and flashes after any resolved action.
function showLifeChanges(before) {
  for (const side of ['player', 'ai']) {
    const diff = sideOf(state, side).life - before[side];
    if (diff < 0) { floatText(heroEl(side), `${diff}`); flash(heroEl(side)); shake(heroEl(side)); }
    if (diff > 0) floatText(heroEl(side), `+${diff}`, 'heal');
  }
}
const lifeSnapshot = () => ({ player: state.sides.player.life, ai: state.sides.ai.life });

async function maybeGameOver() {
  if (state.phase === 'playing') return false;
  render();
  await delay(SHOT ? 0 : 900);
  showEnd();
  return true;
}

function showEnd() {
  const won = state.phase === 'won';
  const end = $('screen-end');
  end.className = `screen ${won ? 'end-won' : 'end-lost'}`;
  $('end-art').textContent = won ? '✦ ▲ ● ◆ ☾ ✦' : '☾ · · ·';
  $('end-art').style.color = won ? '#ffb703' : '#8d7bb5';
  $('end-title').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('end-sub').textContent = won
    ? 'Marrow\'s lantern gutters out. The road stays lit tonight — thanks to you, keeper.'
    : 'Your flame sinks into the gloam. Marrow keeps the road… this time.';
  const s = state.stats;
  $('end-stats').innerHTML = [
    [s.turns, 'turns'], [s.damageDealt, 'damage dealt'],
    [s.cardsPlayed, 'cards played'], [s.creaturesSlain, 'spirits snuffed'],
  ].map(([n, label]) => `<div class="stat-box"><b>${n}</b><span>${label}</span></div>`).join('');
  show('screen-end');
  if (!SHOT) { won ? (sfx.win(), victoryRain()) : sfx.lose(); }
}

function startGame() {
  state = createGame({ difficulty });
  clearSelection();
  ui.busy = false;
  show('screen-game');
  render();
  sfx.turn();
}

// ---- player actions -------------------------------------------------------

async function doPlay(handIndex, target) {
  const card = cardById(sideOf(state, 'player').hand[handIndex]);
  const before = lifeSnapshot();
  const result = playCard(state, 'player', handIndex, target);
  if (!result.ok) { ui.hint = result.reason; sfx.error(); render(); return; }
  clearSelection();
  render();
  card.kind === 'spell' ? sfx.spell() : sfx.play();
  if (result.resonated) {
    sfx.resonance();
    const el = result.creatureUid ? creatureEl(result.creatureUid) : heroEl('player');
    floatText(el, 'RESONANCE +1', 'combo');
    if (el) { const r = el.getBoundingClientRect(); sparkBurst(r.left + r.width / 2, r.top + 20, 16); }
  }
  showLifeChanges(before);
  await maybeGameOver();
}

async function doAttack(attackerUid, target) {
  const attackerEl = creatureEl(attackerUid);
  if (attackerEl && !SHOT) {
    attackerEl.style.setProperty('--lunge-y', '-36px');
    attackerEl.classList.add('lunge');
    await delay(210);
  }
  const before = lifeSnapshot();
  const result = attack(state, 'player', attackerUid, target);
  if (!result.ok) { ui.hint = result.reason; sfx.error(); render(); return; }
  clearSelection();
  render();
  sfx.hit();
  if (typeof target === 'number') { shake(creatureEl(target)); flash(creatureEl(target)); }
  showLifeChanges(before);
  await maybeGameOver();
}

// Moves the player would throw away by ending now: affordable cards
// (creatures only while the lane has room) plus ready attackers.
function movesRemaining() {
  const me = sideOf(state, 'player');
  const playable = me.hand.filter((id) => {
    const card = cardById(id);
    return canAfford(state, 'player', card) && (card.kind !== 'creature' || me.board.length < 6);
  }).length;
  const attackers = me.board.filter((c) => !c.exhausted && !c.frozen && c.atk > 0).length;
  return { playable, attackers };
}

async function doEndTurn() {
  if (!state || state.turn !== 'player' || ui.busy || state.phase !== 'playing') return;
  const { playable, attackers } = movesRemaining();
  if ((playable > 0 || attackers > 0) && !ui.endArmed) {
    // First press only arms the button — a stray click or Space can't
    // waste a turn that still has plays in it. Any other action disarms
    // it again via clearSelection().
    ui.endArmed = true;
    const parts = [];
    if (playable) parts.push(`${playable} playable card${playable > 1 ? 's' : ''}`);
    if (attackers) parts.push(`${attackers} ready attacker${attackers > 1 ? 's' : ''}`);
    ui.hint = `Still have ${parts.join(' and ')} — press End Turn again to end anyway.`;
    sfx.error();
    render();
    return;
  }
  clearSelection();
  endTurn(state);
  ui.busy = true;
  render();
  sfx.turn();
  await delay(650);
  await runAiTurn();
}

async function runAiTurn() {
  if (state.rng() < 0.4) pushLog(state, TAUNTS[Math.floor(state.rng() * TAUNTS.length)], 'combo');
  render();
  let guard = 0;
  while (state.phase === 'playing' && guard++ < 24) {
    const action = aiNextAction(state);
    if (!action) break;
    const before = lifeSnapshot();
    if (action.type === 'play') {
      const result = playCard(state, 'ai', action.handIndex, action.target);
      render();
      if (result.ok) {
        result.card.kind === 'spell' ? sfx.spell() : sfx.play();
        if (result.resonated) {
          sfx.resonance();
          floatText(result.creatureUid ? creatureEl(result.creatureUid) : heroEl('ai'), 'RESONANCE +1', 'combo');
        }
      }
      showLifeChanges(before);
      await delay(780);
    } else {
      const el = creatureEl(action.uid);
      if (el) { el.style.setProperty('--lunge-y', '36px'); el.classList.add('lunge'); await delay(220); }
      const result = attack(state, 'ai', action.uid, action.target);
      render();
      if (result.ok) {
        sfx.hit();
        if (typeof action.target === 'number') { shake(creatureEl(action.target)); flash(creatureEl(action.target)); }
      }
      showLifeChanges(before);
      await delay(620);
    }
    if (await maybeGameOver()) { ui.busy = false; return; }
  }
  if (state.phase === 'playing') {
    endTurn(state);
    ui.busy = false;
    ui.hint = 'Your flame — draw, play, attack.';
    render();
    sfx.draw();
  } else {
    ui.busy = false;
  }
}

// ---- input ----------------------------------------------------------------

function onTableClick(event) {
  if (!state || ui.busy || state.phase !== 'playing' || state.turn !== 'player') return;
  const node = event.target.closest('[data-action]');
  if (!node) { clearSelection(); render(); return; }
  const { action } = node.dataset;

  if (action === 'end') { doEndTurn(); return; }

  if (action === 'hand') {
    const index = Number(node.dataset.index);
    const card = cardById(sideOf(state, 'player').hand[index]);
    if (!canAfford(state, 'player', card)) {
      ui.hint = `${card.name} costs ${card.cost} — you have ${sideOf(state, 'player').energy}.`;
      sfx.error(); render(); return;
    }
    if (needsTarget(card)) {
      ui.selectedHand = ui.selectedHand === index ? null : index;
      ui.selectedAttacker = null;
      ui.hint = ui.selectedHand === null ? '' : `Choose a target for ${card.name} (Esc cancels)`;
      sfx.select(); render();
    } else {
      doPlay(index, null);
    }
    return;
  }

  if (action === 'creature') {
    const uid = Number(node.dataset.uid);
    if (ui.selectedHand !== null && ui.targets.has(uid)) { doPlay(ui.selectedHand, uid); return; }
    if (ui.selectedAttacker !== null && ui.targets.has(uid)) { doAttack(ui.selectedAttacker, uid); return; }
    const found = findCreature(state, uid);
    if (found && found.side === 'player' && !found.creature.exhausted && !found.creature.frozen) {
      ui.selectedAttacker = ui.selectedAttacker === uid ? null : uid;
      ui.selectedHand = null;
      ui.hint = ui.selectedAttacker === null ? '' : `${found.creature.name} attacks — choose a target (Guard first!)`;
      sfx.select(); render();
    } else if (found && found.side === 'player') {
      ui.hint = found.creature.frozen ? `${found.creature.name} is frozen.` : `${found.creature.name} has already acted.`;
      sfx.error(); render();
    }
    return;
  }

  if (action === 'hero') {
    const target = `hero:${node.dataset.side}`;
    if (ui.selectedHand !== null && ui.targets.has(target)) doPlay(ui.selectedHand, target);
    else if (ui.selectedAttacker !== null && ui.targets.has(target)) doAttack(ui.selectedAttacker, target);
  }
}

function onKey(event) {
  if (event.key === 'm' || event.key === 'M') { toggleMute(); return; }
  if (!$('overlay-how').classList.contains('hidden')) {
    if (event.key === 'Escape') $('overlay-how').classList.add('hidden');
    return;
  }
  if (!state || ui.busy || state.phase !== 'playing' || state.turn !== 'player') return;
  if (event.key === 'Escape') { clearSelection(); render(); }
  else if (event.key === 'e' || event.key === 'E' || event.key === ' ') { event.preventDefault(); doEndTurn(); }
  else if (/^[1-8]$/.test(event.key)) {
    const index = Number(event.key) - 1;
    const el = document.querySelector(`.card[data-index="${index}"]`);
    if (el) el.click();
  }
}

function toggleMute() {
  setMuted(!isMuted());
  $('btn-mute').textContent = isMuted() ? '✕' : '♪';
  $('btn-mute').title = isMuted() ? 'Unmute (M)' : 'Mute (M)';
}

// ---- screenshot setups (real state through the same render code) ----------

function shotGame() {
  state = createGame({ difficulty: 'normal', seed: 20261218 });
  const player = sideOf(state, 'player');
  const ai = sideOf(state, 'ai');
  state.turnNumber = 6;
  state.stats = { turns: 6, damageDealt: 13, cardsPlayed: 9, creaturesSlain: 3 };
  player.life = 17; ai.life = 15;
  player.maxEnergy = 6; player.energy = 4;
  ai.maxEnergy = 6; ai.energy = 6;
  player.hand = ['pyre-dancer', 'kindle-burst', 'tidecaller', 'wild-growth', 'soul-siphon'];
  ai.hand = ['eclipse', 'dusk-moth', 'mist-koi', 'beacon-blast'];
  player.deck = player.deck.slice(0, 17); ai.deck = ai.deck.slice(0, 16);
  player.discard = ['cinder-imp', 'thornpup', 'mend-lamp'];
  ai.discard = ['coalfox', 'vine-archer'];
  const put = (side, id, tweak = {}) => {
    const c = makeCreature(cardById(id));
    Object.assign(c, { exhausted: false, justPlayed: false }, tweak);
    sideOf(state, side).board.push(c);
    return c;
  };
  put('ai', 'bramble-bear', { hp: 3 });
  put('ai', 'shade-duelist');
  put('ai', 'dusk-moth', { exhausted: true });
  put('player', 'ashwarden', { hp: 2 });
  put('player', 'wave-serpent');
  put('player', 'coalfox', { exhausted: true });
  state.schoolsThisTurn = { ember: 1 };
  state.log = [
    { text: '— Turn 5: your flame —', tone: 'turn' },
    { text: 'You play Ashwarden', tone: '' },
    { text: 'You play Coalfox — resonance +1!', tone: 'combo' },
    { text: 'Spark singes Marrow, Keeper of Gloam for 2.', tone: '' },
    { text: '— Marrow stirs —', tone: 'turn' },
    { text: 'Marrow: "Every lantern casts a shadow."', tone: 'combo' },
    { text: 'Marrow plays Bramble Bear', tone: '' },
    { text: 'Shade Duelist (4/3) clashes with Ashwarden (3/4).', tone: '' },
    { text: '— Turn 6: your flame —', tone: 'turn' },
  ];
  ui.hint = 'Pyre Dancer resonates — Ember was already played!';
  show('screen-game');
  render();
}

function shotEnd(won) {
  state = createGame({ difficulty: 'normal', seed: 4242 });
  state.phase = won ? 'won' : 'lost';
  state.stats = won
    ? { turns: 9, damageDealt: 27, cardsPlayed: 16, creaturesSlain: 7 }
    : { turns: 11, damageDealt: 19, cardsPlayed: 15, creaturesSlain: 5 };
  showEnd();
}

// ---- boot -----------------------------------------------------------------

function boot() {
  $('title-cards').innerHTML = ['pyre-dancer', 'wave-serpent', 'elder-treant', 'shade-duelist']
    .map((id) => handCardHtml(cardById(id), { playable: true })).join('');
  $('how-schools').innerHTML = Object.values(SCHOOLS).map((s) =>
    `<li><b style="color:${s.colour}">${s.sigil} ${s.name}</b> — ${s.blurb}</li>`).join('');

  document.querySelectorAll('.diff-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      difficulty = btn.dataset.diff;
      document.querySelectorAll('.diff-btn').forEach((b) => b.classList.toggle('selected', b === btn));
      sfx.select();
    });
  });
  $('btn-play').addEventListener('click', startGame);
  $('btn-again').addEventListener('click', startGame);
  $('btn-menu').addEventListener('click', () => show('screen-title'));
  $('btn-how').addEventListener('click', () => $('overlay-how').classList.remove('hidden'));
  $('btn-help2').addEventListener('click', () => $('overlay-how').classList.remove('hidden'));
  $('btn-how-close').addEventListener('click', () => $('overlay-how').classList.add('hidden'));
  $('btn-mute').addEventListener('click', toggleMute);
  $('btn-concede').addEventListener('click', async () => {
    if (!state || state.phase !== 'playing' || ui.busy) return;
    concede(state);
    render();
    await delay(500);
    showEnd();
  });
  $('table').addEventListener('click', onTableClick);
  document.addEventListener('keydown', onKey);

  if (SHOT === 'play') shotGame();
  else if (SHOT === 'win') shotEnd(true);
  else if (SHOT === 'lose') shotEnd(false);
  else show('screen-title');
}

boot();
