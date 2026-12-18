// ai.js — Marrow, the rival keeper. Readable and counterable on purpose:
// its intent line is honest, it respects Guard, checks for lethal, and on
// lower difficulties it visibly fumbles. One action per call so the UI can
// animate each play and attack in sequence.

import { cardById } from './cards.js';
import {
  attackTargets, canAfford, findCreature, needsTarget,
  resonanceBonus, sideOf, spellTargets,
} from './state.js';

const MISTAKE_RATE = { easy: 0.38, normal: 0.12, hard: 0.0 };

function creatureValue(c) {
  let v = c.atk * 1.2 + c.hp;
  if (c.keywords.includes('guard')) v += 2;
  if (c.keywords.includes('drain')) v += 1.5;
  if (c.keywords.includes('swift')) v += 1;
  return v;
}

// Score one possible play; null means "never worth it right now".
function scorePlay(state, handIndex) {
  const me = sideOf(state, 'ai');
  const foe = sideOf(state, 'player');
  const card = cardById(me.hand[handIndex]);
  if (!canAfford(state, 'ai', card)) return null;
  const bonus = resonanceBonus(state, card);
  const n = (card.spell ? card.spell.n : 0) + bonus;
  let score = card.cost * 2 + bonus * 3; // spend energy, chase resonance
  let target = null;

  if (card.kind === 'creature') {
    if (me.board.length >= 6) return null;
    score += card.atk + card.hp * 0.7;
    if (foe.board.some((c) => c.atk >= 4) && card.keywords.includes('guard')) score += 3;
    if (me.life <= 8 && card.keywords.includes('drain')) score += 3;
    return { handIndex, target, score };
  }

  const targets = spellTargets(state, 'ai', card);
  if (needsTarget(card) && targets.length === 0) return null;
  switch (card.spell.type) {
    case 'damage': {
      if (card.spell.target === 'anyTarget' && foe.life <= n) {
        return { handIndex, target: 'hero:player', score: 999 }; // lethal burn
      }
      const killable = foe.board.filter((c) => c.hp <= n)
        .sort((a, b) => creatureValue(b) - creatureValue(a))[0];
      if (killable) { target = killable.uid; score += creatureValue(killable) + 2; }
      else if (card.spell.target === 'anyTarget' && foe.life <= 10) {
        target = 'hero:player'; score += 6;
      } else if (foe.board.length) {
        const biggest = [...foe.board].sort((a, b) => creatureValue(b) - creatureValue(a))[0];
        if (biggest.atk < 3) return null; // hold removal for a real threat
        target = biggest.uid; score += 3;
      } else return null;
      break;
    }
    case 'heal':
      if (me.life > me.maxLife - 4) return null;
      score += Math.min(n, me.maxLife - me.life) * 1.4;
      break;
    case 'freeze': {
      const threat = foe.board.filter((c) => !c.frozen && c.atk >= 3)
        .sort((a, b) => b.atk - a.atk)[0];
      if (!threat) return null;
      target = threat.uid; score += threat.atk * 1.5;
      break;
    }
    case 'buff': {
      const best = [...me.board].sort((a, b) => creatureValue(b) - creatureValue(a))[0];
      if (!best) return null;
      target = best.uid; score += 4;
      break;
    }
    case 'volley': {
      if (foe.board.length === 0) return null;
      const kills = foe.board.filter((c) => c.hp <= n).length;
      if (kills === 0 && foe.board.length < 3) return null;
      score += kills * 5 + foe.board.length * 2;
      break;
    }
    case 'siphon':
      score += foe.life <= n ? 999 : 7;
      break;
    case 'eclipse': {
      const killable = foe.board.filter((c) => c.hp <= n)
        .sort((a, b) => creatureValue(b) - creatureValue(a))[0];
      if (!killable) return null;
      target = killable.uid; score += creatureValue(killable) + 3;
      break;
    }
    default:
      return null;
  }
  return { handIndex, target, score };
}

// Decide one attack for a ready creature; returns a target or null to hold.
function chooseAttack(state, creature, sloppy) {
  const foe = sideOf(state, 'player');
  const targets = attackTargets(state, 'ai');
  const heroTarget = targets.find((t) => t === 'hero:player');
  const readyDamage = sideOf(state, 'ai').board
    .filter((c) => !c.exhausted && !c.frozen)
    .reduce((sum, c) => sum + c.atk, 0);
  if (heroTarget && readyDamage >= foe.life) return heroTarget; // lethal: go face

  const trades = targets
    .filter((t) => typeof t === 'number')
    .map((uid) => findCreature(state, uid).creature)
    .map((def) => {
      const kills = creature.atk >= def.hp;
      const survives = def.atk < creature.hp;
      let value = 0;
      if (kills && survives) value = creatureValue(def) + 4;
      else if (kills && creatureValue(def) > creatureValue(creature)) value = creatureValue(def);
      else if (def.keywords.includes('guard') && kills) value = creatureValue(def) + 2;
      return { uid: def.uid, value };
    })
    .filter((t) => t.value > 0)
    .sort((a, b) => b.value - a.value);

  if (sloppy && heroTarget) return heroTarget; // easy Marrow just swings face
  if (trades.length && (!heroTarget || trades[0].value > creature.atk * 1.6)) return trades[0].uid;
  if (heroTarget) return heroTarget;
  return trades.length ? trades[0].uid : targets[0] ?? null;
}

// The next single action for Marrow, or null when its turn is spent.
// { type:'play', handIndex, target } | { type:'attack', uid, target }
export function aiNextAction(state) {
  if (state.phase !== 'playing' || state.turn !== 'ai') return null;
  const me = sideOf(state, 'ai');
  const sloppy = state.rng() < (MISTAKE_RATE[state.difficulty] ?? 0.12);

  // 1) Play cards while something scores well (curve + resonance aware).
  const plays = me.hand.map((_, i) => scorePlay(state, i)).filter(Boolean)
    .sort((a, b) => b.score - a.score);
  if (plays.length) {
    const pick = sloppy && plays.length > 1
      ? plays[Math.floor(state.rng() * plays.length)]
      : plays[0];
    // A sloppy keeper sometimes just holds its cards and passes the flame.
    if (!(sloppy && state.rng() < 0.3)) {
      return { type: 'play', handIndex: pick.handIndex, target: pick.target };
    }
  }

  // 2) Attack with each ready creature, biggest first.
  const ready = me.board.filter((c) => !c.exhausted && !c.frozen && c.atk > 0)
    .sort((a, b) => b.atk - a.atk);
  for (const creature of ready) {
    const target = chooseAttack(state, creature, sloppy);
    if (target !== null && target !== undefined) {
      return { type: 'attack', uid: creature.uid, target };
    }
    creature.exhausted = true; // decided to hold; do not reconsider forever
  }
  return null;
}

// Honest, readable intent shown to the player before Marrow acts.
export function intentFor(state) {
  const me = sideOf(state, 'ai');
  const foe = sideOf(state, 'player');
  if (state.phase !== 'playing') return '';
  const readyDamage = me.board.filter((c) => !c.exhausted && !c.frozen)
    .reduce((sum, c) => sum + c.atk, 0);
  const guards = foe.board.filter((c) => c.keywords.includes('guard'));
  if (state.turn === 'ai') return 'Marrow is moving — watch the lanterns.';
  if (readyDamage >= foe.life && guards.length === 0 && readyDamage > 0) {
    return `Intent: lethal next turn (${readyDamage} damage ready) — find a Guard or heal!`;
  }
  if (guards.length && readyDamage > 0) {
    return `Intent: ${readyDamage} damage ready, but your Guard (${guards.map((g) => g.name).join(', ')}) blocks the way.`;
  }
  if (me.life <= 8) return 'Intent: Marrow is wounded and will hunt for healing or Drain.';
  if (me.hand.length >= 5) return `Intent: Marrow holds ${me.hand.length} cards and ${me.maxEnergy + 1} energy next turn — expect a combo.`;
  if (readyDamage > 0) return `Intent: ${readyDamage} damage ready to swing at your hero.`;
  return 'Intent: Marrow gathers its light. Build your board.';
}

export const TAUNTS = [
  'Marrow: "Your flame flickers, keeper."',
  'Marrow: "The gloam is patient."',
  'Marrow: "A pretty light. I will keep it."',
  'Marrow: "Resonance? Cute. Watch mine."',
  'Marrow: "Every lantern casts a shadow."',
];
