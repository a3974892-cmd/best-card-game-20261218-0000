// cards.js — the Emberlight card pool: four schools, 24 original cards.
// Pure data plus tiny lookups; all rules live in state.js.

export const SCHOOLS = {
  ember: { name: 'Ember', sigil: '▲', colour: '#ff7a3c', deep: '#8a2f10', blurb: 'fast fire, direct damage' },
  tide:  { name: 'Tide',  sigil: '●', colour: '#38b6e3', deep: '#0d4a66', blurb: 'mending, drawing, frost' },
  thorn: { name: 'Thorn', sigil: '◆', colour: '#58c96b', deep: '#1d5c2a', blurb: 'big guards, growth' },
  gloam: { name: 'Gloam', sigil: '☾', colour: '#b07fe8', deep: '#47246e', blurb: 'drain, swift shadows' },
};

// kind: 'creature' | 'spell'
// keywords: guard | swift | drain
// spark: on-play effect { type: 'heroDamage'|'draw'|'heal'|'ping', n }
// spell: { type, n, target } target: enemyCreature|anyCreature|ownCreature|enemyHero|anyHero|none
export const CARDS = [
  // ---- Ember: ▲ orange triangles ----
  { id: 'cinder-imp',   name: 'Cinder Imp',   school: 'ember', cost: 1, kind: 'creature', atk: 2, hp: 1, rarity: 'common',
    keywords: ['swift'], art: 'imp', text: 'Swift. A spark with opinions.' },
  { id: 'coalfox',      name: 'Coalfox',      school: 'ember', cost: 2, kind: 'creature', atk: 3, hp: 2, rarity: 'common',
    keywords: [], spark: { type: 'heroDamage', n: 1 }, art: 'fox', text: 'Spark: deal 1 to the rival hero.' },
  { id: 'ashwarden',    name: 'Ashwarden',    school: 'ember', cost: 3, kind: 'creature', atk: 3, hp: 4, rarity: 'rare',
    keywords: ['guard'], art: 'warden', text: 'Guard. Holds the gate of ash.' },
  { id: 'pyre-dancer',  name: 'Pyre Dancer',  school: 'ember', cost: 4, kind: 'creature', atk: 5, hp: 3, rarity: 'rare',
    keywords: ['swift'], art: 'dancer', text: 'Swift. She dances on the coals.' },
  { id: 'kindle-burst', name: 'Kindle Burst', school: 'ember', cost: 2, kind: 'spell', rarity: 'common',
    spell: { type: 'damage', n: 3, target: 'anyCreature' }, art: 'burst', text: 'Deal 3 damage to a creature.' },
  { id: 'beacon-blast', name: 'Beacon Blast', school: 'ember', cost: 5, kind: 'spell', rarity: 'epic',
    spell: { type: 'damage', n: 5, target: 'anyTarget' }, art: 'beacon', text: 'Deal 5 damage to any creature or hero.' },

  // ---- Tide: ● blue circles ----
  { id: 'mist-koi',     name: 'Mist Koi',     school: 'tide', cost: 1, kind: 'creature', atk: 1, hp: 3, rarity: 'common',
    keywords: ['guard'], art: 'koi', text: 'Guard. Calm water, hard to pass.' },
  { id: 'tidecaller',   name: 'Tidecaller',   school: 'tide', cost: 2, kind: 'creature', atk: 2, hp: 3, rarity: 'common',
    keywords: [], spark: { type: 'draw', n: 1 }, art: 'caller', text: 'Spark: draw a card.' },
  { id: 'wave-serpent', name: 'Wave Serpent', school: 'tide', cost: 4, kind: 'creature', atk: 4, hp: 4, rarity: 'rare',
    keywords: ['drain'], art: 'serpent', text: 'Drain. The tide gives back.' },
  { id: 'brine-golem',  name: 'Brine Golem',  school: 'tide', cost: 5, kind: 'creature', atk: 4, hp: 7, rarity: 'epic',
    keywords: ['guard'], art: 'golem', text: 'Guard. Salt, stone and patience.' },
  { id: 'mend-lamp',    name: 'Mend the Lamp', school: 'tide', cost: 2, kind: 'spell', rarity: 'common',
    spell: { type: 'heal', n: 6, target: 'none' }, art: 'lamp', text: 'Restore 6 life to your hero.' },
  { id: 'frostbind',    name: 'Frostbind',    school: 'tide', cost: 3, kind: 'spell', rarity: 'rare',
    spell: { type: 'freeze', n: 1, target: 'enemyCreature' }, art: 'frost', text: 'Deal 1 to an enemy creature and Freeze it.' },

  // ---- Thorn: ◆ green diamonds ----
  { id: 'thornpup',     name: 'Thornpup',     school: 'thorn', cost: 1, kind: 'creature', atk: 1, hp: 2, rarity: 'common',
    keywords: [], spark: { type: 'heal', n: 2 }, art: 'pup', text: 'Spark: restore 2 life to your hero.' },
  { id: 'bramble-bear', name: 'Bramble Bear', school: 'thorn', cost: 3, kind: 'creature', atk: 3, hp: 5, rarity: 'common',
    keywords: ['guard'], art: 'bear', text: 'Guard. Do not hug the bear.' },
  { id: 'vine-archer',  name: 'Vine Archer',  school: 'thorn', cost: 3, kind: 'creature', atk: 4, hp: 2, rarity: 'rare',
    keywords: [], spark: { type: 'ping', n: 1 }, art: 'archer', text: 'Spark: deal 1 to a random enemy creature.' },
  { id: 'elder-treant', name: 'Elder Treant', school: 'thorn', cost: 6, kind: 'creature', atk: 6, hp: 8, rarity: 'legendary',
    keywords: ['guard', 'drain'], art: 'treant', text: 'Guard. Drain. Older than the road.' },
  { id: 'wild-growth',  name: 'Wild Growth',  school: 'thorn', cost: 2, kind: 'spell', rarity: 'common',
    spell: { type: 'buff', n: 2, target: 'ownCreature' }, art: 'growth', text: 'Give a friendly creature +2/+2.' },
  { id: 'thorn-volley', name: 'Thorn Volley', school: 'thorn', cost: 4, kind: 'spell', rarity: 'epic',
    spell: { type: 'volley', n: 2, target: 'none' }, art: 'volley', text: 'Deal 2 damage to all enemy creatures.' },

  // ---- Gloam: ☾ purple moons ----
  { id: 'dusk-moth',    name: 'Dusk Moth',    school: 'gloam', cost: 2, kind: 'creature', atk: 2, hp: 2, rarity: 'common',
    keywords: ['drain'], art: 'moth', text: 'Drain. It drinks the lamplight.' },
  { id: 'shade-duelist', name: 'Shade Duelist', school: 'gloam', cost: 3, kind: 'creature', atk: 4, hp: 3, rarity: 'rare',
    keywords: ['swift'], art: 'duelist', text: 'Swift. Already behind you.' },
  { id: 'umbral-warden', name: 'Umbral Warden', school: 'gloam', cost: 4, kind: 'creature', atk: 2, hp: 6, rarity: 'rare',
    keywords: ['guard'], spark: { type: 'heroDamage', n: 1 }, art: 'umbral', text: 'Guard. Spark: deal 1 to the rival hero.' },
  { id: 'void-herald',  name: 'Void Herald',  school: 'gloam', cost: 7, kind: 'creature', atk: 8, hp: 7, rarity: 'legendary',
    keywords: [], art: 'herald', text: 'It announces the dark, politely.' },
  { id: 'soul-siphon',  name: 'Soul Siphon',  school: 'gloam', cost: 3, kind: 'spell', rarity: 'rare',
    spell: { type: 'siphon', n: 3, target: 'none' }, art: 'siphon', text: 'Deal 3 to the rival hero. Restore 3 life.' },
  { id: 'eclipse',      name: 'Eclipse',      school: 'gloam', cost: 6, kind: 'spell', rarity: 'epic',
    spell: { type: 'eclipse', n: 5, target: 'anyCreature' }, art: 'eclipse', text: 'Deal 5 to a creature. Draw a card.' },
];

export const CARD_BY_ID = Object.fromEntries(CARDS.map((c) => [c.id, c]));
export const cardById = (id) => CARD_BY_ID[id];

// A 30-card deck: the full pool plus a second copy of six cheap commons,
// so early turns always have plays and combos to hunt for.
const EXTRA_COPIES = ['cinder-imp', 'coalfox', 'mist-koi', 'tidecaller', 'thornpup', 'dusk-moth'];
export function deckList() {
  return [...CARDS.map((c) => c.id), ...EXTRA_COPIES];
}

export const RARITY = {
  common:    { label: 'Common',    colour: '#c8ccd4' },
  rare:      { label: 'Rare',      colour: '#4db2ff' },
  epic:      { label: 'Epic',      colour: '#c77dff' },
  legendary: { label: 'Legendary', colour: '#ffb703' },
};

export const KEYWORD_TEXT = {
  guard: 'Guard — attacks must target this first',
  swift: 'Swift — can attack at once',
  drain: 'Drain — heals its hero for damage dealt',
};
