import { ATTACKS, JOBS } from './config.js';
import { createBullet } from './bullet.js';

// Executors keyed by attack `type`. A new attack behavior (melee arc, AoE...)
// is one new function here; new data-only variants need no code at all.
const EXECUTORS = {
  projectile(player, def, world) {
    const n = def.projectiles;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0 : i / (n - 1) - 0.5;
      world.bullets.push(createBullet(player, player.facing + t * def.spreadAngle, def));
    }
  },
};

export function initAttacks(player) {
  player.attacks = JOBS[player.jobId].attacks.map(id => ({ id, def: ATTACKS[id], cd: 0 }));
}

// v1 wires only attack slot 0 to the fire input; extra slots would bind to
// their own inputs here later.
export function updateAttacks(player, world, dt, firing) {
  for (const a of player.attacks) {
    a.cd -= dt;
    if (firing && a === player.attacks[0] && a.cd <= 0) {
      EXECUTORS[a.def.type](player, a.def, world);
      a.cd = a.def.cooldown / player.stats.fireRateMult;
    }
  }
}
