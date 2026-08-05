// All game tuning lives here. Numbers are playtest-tunable.
// (location guard: this module is also imported by Node-side unit tests)
export const DEBUG = typeof location !== 'undefined' &&
  new URLSearchParams(location.search).has('debug');

export const WORLD = { w: 2400, h: 2400 };
export const VIEW = { w: 960, h: 640 };

export const INVENTORY_SIZE = 6;
// Shelf must fit the full catalog PLUS a full player inventory: selling an item
// bought in any earlier wave always has shelf space to return to.
export const SHOP_STOCK_SIZE = 14;
export const SELL_RATIO = 0.5;

export const JOBS = {
  gunner: {
    name: 'Gunner',
    baseStats: {
      maxHp: 100,
      speed: 200,        // px/s
      damage: 10,        // per bullet
      bulletSpeed: 500,  // px/s
      bulletRange: 400,  // px
      turnRate: 4.0,     // rad/s
      pierce: 1,         // enemies hit per bullet
    },
    baseAttributes: { str: 0, agi: 0, int: 0 },
    levelGains: { str: 1, agi: 1, int: 1 },
    attacks: ['shoot'],
  },
};

// Per attribute point. Keys ending in "Mult" multiply the named stat by (1 + total);
// "fireRateMult" divides attack cooldowns. All other keys add flat to that stat.
export const ATTRIBUTE_EFFECTS = {
  str: { damage: 1, maxHp: 1 },
  agi: { speed: 2, turnRateMult: 0.05 },
  int: { bulletRange: 10, fireRateMult: 0.03 },
};

export const ATTACKS = {
  shoot: { type: 'projectile', cooldown: 0.35, damageMult: 1.0, projectiles: 1, spreadAngle: 0 },
};

export const ATTRIBUTE_NAMES = { str: 'Strength', agi: 'Agility', int: 'Intelligence' };
export const STAT_NAMES = {
  maxHp: 'Max HP', speed: 'Speed', damage: 'Damage', bulletSpeed: 'Bullet Speed',
  bulletRange: 'Range', turnRate: 'Turn Rate', pierce: 'Pierce',
  str: 'Strength', agi: 'Agility', int: 'Intelligence',
};

export const ENEMY_TYPES = {
  grunt:  { hp: 20, damage: 8,  speed: 90,  xp: 5,  money: 5,  unlockWave: 1,
            shape: { kind: 'circle', r: 14 }, color: '#c46a3a' },
  runner: { hp: 12, damage: 5,  speed: 170, xp: 7,  money: 6,  unlockWave: 3,
            shape: { kind: 'circle', r: 10 }, color: '#c4b03a', wobble: true },
  tank:   { hp: 80, damage: 20, speed: 55,  xp: 20, money: 18, unlockWave: 6,
            shape: { kind: 'rect', w: 44, h: 44 }, color: '#7a4ac4' },
};

export const WAVES = {
  count: n => 5 + 3 * n,
  spawnInterval: n => Math.max(0.2, 1.2 - 0.05 * n),
  hpScale: n => 1 + 0.12 * n,
  damageScale: n => 1 + 0.06 * n,
  spawnDistance: 620,          // px from player; just beyond the view half-diagonal
  spawnEdgeMargin: 30,         // px spawns are clamped away from the world border
  enemyHitCooldown: 0.5,       // s between contact hits from the same enemy
};

// Path wobble for enemies with the wobble flag (runners).
export const WOBBLE = { freq: 4, amp: 0.6 }; // rad/s oscillation, radians of sway

export const xpForLevel = lvl => Math.floor(20 * Math.pow(lvl, 1.5)); // XP to go lvl -> lvl+1

// Item mods are additive deltas onto player stats; attribute keys (str/agi/int)
// add attribute points and flow through ATTRIBUTE_EFFECTS like any other point.
export const ITEMS = [
  { id: 'iron_plate',   name: 'Iron Plate',   icon: '\u{1F6E1}️', price: 30,  mods: { maxHp: 25 } },
  { id: 'swift_boots',  name: 'Swift Boots',  icon: '\u{1F462}',       price: 35,  mods: { speed: 40 } },
  { id: 'sharp_rounds', name: 'Sharp Rounds', icon: '\u{1F3AF}',       price: 40,  mods: { damage: 4 } },
  { id: 'piercing_tip', name: 'Piercing Tip', icon: '\u{1F3F9}',       price: 100, mods: { pierce: 1 } },
  { id: 'warrior_band', name: 'Warrior Band', icon: '\u{1F4AA}',       price: 50,  mods: { str: 3 } },
  { id: 'scout_charm',  name: 'Scout Charm',  icon: '\u{1FAB6}',       price: 50,  mods: { agi: 3 } },
  { id: 'sage_focus',   name: 'Sage Focus',   icon: '\u{1F52E}',       price: 50,  mods: { int: 3 } },
  { id: 'vampire_fang', name: 'Vampire Fang', icon: '\u{1F9DB}',       price: 70,  mods: { damage: 3, maxHp: 10 } },
];

export const PLAYER = {
  shape: { kind: 'circle', r: 16 },
  color: '#4da0e4',
  bulletShape: { kind: 'circle', r: 4 },
  bulletColor: '#e8e8ee',
  muzzleOffset: 6, // px beyond the player radius where bullets spawn
};
