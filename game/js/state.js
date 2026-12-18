// state.js — Emberlight Duel rules engine. Pure logic, no DOM:
// the same functions drive the browser game, the AI and the node sanity check.

import { cardById, deckList } from './cards.js';

export const MAX_BOARD = 6;
export const MAX_HAND = 8;
export const MAX_ENERGY = 10;

export const DIFFICULTY = {
  easy:   { playerLife: 26, aiLife: 20, aiName: 'Marrow the Gentle' },
  normal: { playerLife: 24, aiLife: 24, aiName: 'Marrow, Keeper of Gloam' },
  hard:   { playerLife: 22, aiLife: 28, aiName: 'Marrow the Inferno' },
};

// Small seeded RNG (mulberry32) so screenshot setups are stable.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(ids, rng) {
  const deck = [...ids];
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

let nextUid = 1;
export function makeCreature(card, bonus = 0) {
  return {
    uid: nextUid++,
    cardId: card.id,
    name: card.name,
    school: card.school,
    atk: card.atk + bonus,
    hp: card.hp + bonus,
    maxHp: card.hp + bonus,
    keywords: [...(card.keywords || [])],
    exhausted: !(card.keywords || []).includes('swift'),
    frozen: false,
    justPlayed: true,
  };
}

function makeSide(name, life, rng) {
  return {
    name, life, maxLife: life,
    energy: 0, maxEnergy: 0,
    deck: shuffled(deckList(), rng),
    hand: [], board: [], discard: [],
    fatigue: 0,
  };
}

export function createGame({ difficulty = 'normal', seed = (Math.random() * 2 ** 31) | 0 } = {}) {
  const cfg = DIFFICULTY[difficulty] || DIFFICULTY.normal;
  const rng = makeRng(seed);
  const state = {
    difficulty,
    rng,
    turn: 'player',
    turnNumber: 1,
    phase: 'playing', // playing | won | lost
    sides: {
      player: makeSide('You, Keeper of Emberlight', cfg.playerLife, rng),
      ai: makeSide(cfg.aiName, cfg.aiLife, rng),
    },
    schoolsThisTurn: {},
    log: [],
    stats: { turns: 1, damageDealt: 0, cardsPlayed: 0, creaturesSlain: 0 },
    lastEvent: null,
  };
  for (let i = 0; i < 5; i++) { drawCard(state, 'player', true); drawCard(state, 'ai', true); }
  beginTurn(state, 'player', true);
  pushLog(state, 'The lanterns are lit. Your move, keeper.');
  return state;
}

export const other = (side) => (side === 'player' ? 'ai' : 'player');
export const sideOf = (state, side) => state.sides[side];

export function pushLog(state, text, tone = '') {
  state.log.push({ text, tone });
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

export function drawCard(state, side, silent = false) {
  const s = sideOf(state, side);
  if (s.deck.length === 0) {
    s.fatigue += 1;
    hurtHero(state, side, s.fatigue, 'fatigue');
    if (!silent) pushLog(state, `${s.name} has no cards left — fatigue bites for ${s.fatigue}.`, 'bad');
    return null;
  }
  const id = s.deck.pop();
  if (s.hand.length >= MAX_HAND) {
    s.discard.push(id);
    if (!silent) pushLog(state, `${s.name}'s hand is full — ${cardById(id).name} burns away.`, 'bad');
    return null;
  }
  s.hand.push(id);
  return id;
}

export function beginTurn(state, side, first = false) {
  const s = sideOf(state, side);
  state.turn = side;
  state.schoolsThisTurn = {};
  s.maxEnergy = Math.min(MAX_ENERGY, s.maxEnergy + 1);
  s.energy = s.maxEnergy;
  for (const c of s.board) {
    c.justPlayed = false;
    if (!c.frozen) c.exhausted = false;
  }
  if (!first) drawCard(state, side);
}

export function endTurn(state) {
  if (state.phase !== 'playing') return;
  const ending = sideOf(state, state.turn);
  for (const c of ending.board) c.frozen = false; // freeze thaws as its keeper's turn ends
  if (state.turn === 'ai') { state.turnNumber += 1; state.stats.turns = state.turnNumber; }
  beginTurn(state, other(state.turn));
  pushLog(state, state.turn === 'player' ? `— Turn ${state.turnNumber}: your flame —` : `— Marrow stirs —`, 'turn');
}

// Resonance: the 2nd card of a school in one turn gets +1, the 3rd +2, ...
export function resonanceBonus(state, card) {
  return state.schoolsThisTurn[card.school] || 0;
}

export function canAfford(state, side, card) {
  return sideOf(state, side).energy >= card.cost;
}

export function needsTarget(card) {
  return card.kind === 'spell' && card.spell.target !== 'none';
}

// Which uids (or 'hero:player' / 'hero:ai') a spell may target right now.
export function spellTargets(state, side, card) {
  if (!needsTarget(card)) return [];
  const foe = other(side);
  const creatures = (who) => sideOf(state, who).board.map((c) => c.uid);
  switch (card.spell.target) {
    case 'enemyCreature': return creatures(foe);
    case 'ownCreature': return creatures(side);
    case 'anyCreature': return [...creatures(side), ...creatures(foe)];
    case 'anyTarget': return [...creatures(side), ...creatures(foe), `hero:${side}`, `hero:${foe}`];
    default: return [];
  }
}

export function findCreature(state, uid) {
  for (const side of ['player', 'ai']) {
    const c = sideOf(state, side).board.find((x) => x.uid === uid);
    if (c) return { creature: c, side };
  }
  return null;
}

function hurtHero(state, side, n, source = '') {
  const s = sideOf(state, side);
  s.life -= n;
  if (side === 'ai' && source !== 'fatigue') state.stats.damageDealt += n;
  state.lastEvent = { type: 'heroHit', side, n };
  checkEnd(state);
}

function healHero(state, side, n) {
  const s = sideOf(state, side);
  const healed = Math.min(n, s.maxLife - s.life);
  s.life += healed;
  state.lastEvent = { type: 'heroHeal', side, n: healed };
  return healed;
}

function damageCreature(state, uid, n) {
  const found = findCreature(state, uid);
  if (!found) return false;
  found.creature.hp -= n;
  state.lastEvent = { type: 'creatureHit', uid, n };
  if (found.creature.hp <= 0) killCreature(state, uid);
  return true;
}

function killCreature(state, uid) {
  const found = findCreature(state, uid);
  if (!found) return;
  const s = sideOf(state, found.side);
  s.board = s.board.filter((c) => c.uid !== uid);
  s.discard.push(found.creature.cardId);
  if (found.side === 'ai') state.stats.creaturesSlain += 1;
  pushLog(state, `${found.creature.name} gutters out.`, found.side === 'ai' ? 'good' : 'bad');
}

export function checkEnd(state) {
  if (state.phase !== 'playing') return state.phase;
  if (state.sides.ai.life <= 0) state.phase = 'won';
  else if (state.sides.player.life <= 0) state.phase = 'lost';
  return state.phase;
}

// Play hand[handIndex] for `side`; target is a uid, 'hero:player'/'hero:ai', or null.
// Returns { ok, reason?, creatureUid?, resonated } — never throws on bad input.
export function playCard(state, side, handIndex, target = null) {
  const s = sideOf(state, side);
  const foe = other(side);
  if (state.phase !== 'playing' || state.turn !== side) return { ok: false, reason: 'not your turn' };
  const cardId = s.hand[handIndex];
  if (!cardId) return { ok: false, reason: 'no such card' };
  const card = cardById(cardId);
  if (!canAfford(state, side, card)) return { ok: false, reason: 'not enough energy' };
  if (card.kind === 'creature' && s.board.length >= MAX_BOARD) return { ok: false, reason: 'board is full' };
  if (needsTarget(card) && !spellTargets(state, side, card).includes(target)) {
    return { ok: false, reason: 'choose a target' };
  }

  const bonus = resonanceBonus(state, card);
  s.energy -= card.cost;
  s.hand.splice(handIndex, 1);
  state.schoolsThisTurn[card.school] = bonus + 1;
  if (side === 'player') state.stats.cardsPlayed += 1;
  const who = side === 'player' ? 'You play' : 'Marrow plays';
  pushLog(state, `${who} ${card.name}${bonus ? ` — resonance +${bonus}!` : ''}`, bonus ? 'combo' : '');

  let creatureUid = null;
  if (card.kind === 'creature') {
    const creature = makeCreature(card, bonus);
    s.board.push(creature);
    creatureUid = creature.uid;
    if (card.spark) applySpark(state, side, card.spark, bonus);
  } else {
    s.discard.push(card.id);
    applySpell(state, side, card, target, bonus);
  }
  checkEnd(state);
  return { ok: true, creatureUid, resonated: bonus > 0, card };
}

function applySpark(state, side, spark, bonus) {
  const n = spark.n + bonus;
  const foe = other(side);
  if (spark.type === 'heroDamage') { hurtHero(state, foe, n); pushLog(state, `Spark singes ${sideOf(state, foe).name} for ${n}.`); }
  if (spark.type === 'draw') { for (let i = 0; i < n; i++) drawCard(state, side); }
  if (spark.type === 'heal') { const h = healHero(state, side, n); if (h) pushLog(state, `Spark mends ${h} life.`); }
  if (spark.type === 'ping') {
    const board = sideOf(state, foe).board;
    if (board.length) {
      const victim = board[Math.floor(state.rng() * board.length)];
      pushLog(state, `A thorn finds ${victim.name} for ${n}.`);
      damageCreature(state, victim.uid, n);
    }
  }
}

function applySpell(state, side, card, target, bonus) {
  const foe = other(side);
  const n = card.spell.n + bonus;
  switch (card.spell.type) {
    case 'damage':
      if (typeof target === 'string' && target.startsWith('hero:')) {
        hurtHero(state, target.slice(5), n);
        pushLog(state, `${card.name} blasts for ${n}.`);
      } else { damageCreature(state, target, n); pushLog(state, `${card.name} deals ${n}.`); }
      break;
    case 'heal': { const h = healHero(state, side, n); pushLog(state, `${card.name} restores ${h} life.`, 'good'); break; }
    case 'freeze': {
      const found = findCreature(state, target);
      if (found) { found.creature.frozen = true; found.creature.exhausted = true; }
      damageCreature(state, target, n);
      pushLog(state, `${card.name} freezes ${found ? found.creature.name : 'its target'}.`);
      break;
    }
    case 'buff': {
      const found = findCreature(state, target);
      if (found) {
        found.creature.atk += n; found.creature.hp += n; found.creature.maxHp += n;
        pushLog(state, `${found.creature.name} grows +${n}/+${n}.`, 'good');
      }
      break;
    }
    case 'volley': {
      const uids = sideOf(state, foe).board.map((c) => c.uid);
      pushLog(state, `${card.name} rains thorns for ${n} on every enemy.`);
      for (const uid of uids) damageCreature(state, uid, n);
      break;
    }
    case 'siphon':
      hurtHero(state, foe, n);
      healHero(state, side, n);
      pushLog(state, `${card.name} drains ${n} life across the table.`);
      break;
    case 'eclipse':
      damageCreature(state, target, n);
      drawCard(state, side);
      pushLog(state, `${card.name} deals ${n}; a card is drawn from the dark.`);
      break;
  }
}

// Attack targets for a ready creature: Guard creatures first if any stand.
export function attackTargets(state, side) {
  const foeBoard = sideOf(state, other(side)).board;
  const guards = foeBoard.filter((c) => c.keywords.includes('guard'));
  if (guards.length) return guards.map((c) => c.uid);
  return [...foeBoard.map((c) => c.uid), `hero:${other(side)}`];
}

export function canAttack(state, side, uid) {
  if (state.phase !== 'playing' || state.turn !== side) return false;
  const found = findCreature(state, uid);
  return !!found && found.side === side && !found.creature.exhausted && !found.creature.frozen && found.creature.atk > 0;
}

// Resolve an attack. Returns { ok, reason?, damageToHero? }.
export function attack(state, side, attackerUid, target) {
  if (!canAttack(state, side, attackerUid)) return { ok: false, reason: 'that creature cannot attack' };
  if (!attackTargets(state, side).includes(target)) {
    return { ok: false, reason: 'a Guard blocks the way' };
  }
  const attacker = findCreature(state, attackerUid).creature;
  attacker.exhausted = true;
  const foe = other(side);
  let dealt = 0;
  if (typeof target === 'string' && target.startsWith('hero:')) {
    dealt = attacker.atk;
    pushLog(state, `${attacker.name} strikes ${sideOf(state, foe).name} for ${dealt}.`, side === 'player' ? 'good' : 'bad');
    hurtHero(state, foe, dealt);
  } else {
    const defender = findCreature(state, target).creature;
    dealt = attacker.atk;
    pushLog(state, `${attacker.name} (${attacker.atk}/${attacker.hp}) clashes with ${defender.name} (${defender.atk}/${defender.hp}).`);
    const back = defender.atk;
    damageCreature(state, target, dealt);
    if (findCreature(state, attackerUid)) damageCreature(state, attackerUid, back);
  }
  if (dealt > 0 && attacker.keywords.includes('drain')) {
    const h = healHero(state, side, dealt);
    if (h) pushLog(state, `Drain mends ${h} life.`, 'good');
  }
  checkEnd(state);
  return { ok: true, damageToHero: dealt };
}

export function concede(state) {
  if (state.phase === 'playing') {
    state.phase = 'lost';
    pushLog(state, 'You snuff your own lantern.', 'bad');
  }
}
