// Headless integration test: runs the actual game loop modules (no rendering)
// to prove a wave can be fought and cleared, rewards accrue, and contact
// damage can kill the player.
import test from 'node:test';
import assert from 'node:assert/strict';

import { createPlayer, updatePlayer, gainXp } from '../public/js/player.js';
import { initAttacks, updateAttacks } from '../public/js/attacks.js';
import { updateBullets } from '../public/js/bullet.js';
import { createEnemy, updateEnemies } from '../public/js/enemy.js';
import { bulletsVsEnemies, enemiesVsPlayer } from '../public/js/collision.js';
import { createWaveState, startWave, updateWave } from '../public/js/waves.js';

const STEP = 1 / 60;

function nearestEnemy(world, p) {
  let best = null, bestD = Infinity;
  for (const e of world.enemies) {
    const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
    if (d < bestD) { bestD = d; best = e; }
  }
  return best;
}

test('a full wave can be fought and cleared by aiming at enemies', () => {
  const player = createPlayer('gunner');
  initAttacks(player);
  const world = { bullets: [], enemies: [] };
  const ws = createWaveState();
  startWave(ws, 1);

  let cleared = false;
  const maxSteps = 60 * 120; // 2 simulated minutes, far more than needed
  for (let i = 0; i < maxSteps; i++) {
    const target = nearestEnemy(world, player);
    const aim = target ?? { x: player.x + 100, y: player.y };
    updatePlayer(player, STEP, { x: 0, y: 0 }, aim);
    updateAttacks(player, world, STEP, world.enemies.length > 0);
    updateBullets(world.bullets, STEP);
    updateEnemies(world.enemies, player, STEP);
    bulletsVsEnemies(world.bullets, world.enemies, e => {
      player.money += e.money;
      gainXp(player, e.xp);
    });
    enemiesVsPlayer(world.enemies, player);
    assert.ok(player.hp > 0, `player died on step ${i} of wave 1`);
    if (updateWave(ws, world, player, STEP)) { cleared = true; break; }
  }

  assert.ok(cleared, 'wave 1 was not cleared within 2 simulated minutes');
  assert.ok(player.money > 0, 'kills should grant money');
  assert.ok(player.xp > 0 || player.level > 1, 'kills should grant xp');
});

test('pierce lets one bullet kill multiple lined-up enemies', () => {
  const player = createPlayer('gunner');
  initAttacks(player);
  player.stats.pierce = 3;
  player.stats.damage = 1000;
  const world = { bullets: [], enemies: [] };
  for (const dx of [60, 100, 140, 180]) {
    world.enemies.push(createEnemy('grunt', player.x + dx, player.y, 1));
  }
  player.facing = 0; // aiming right, straight through the line

  let killed = 0;
  updateAttacks(player, world, STEP, true); // fires one bullet
  assert.equal(world.bullets.length, 1);
  for (let i = 0; i < 60; i++) {
    updateBullets(world.bullets, STEP);
    bulletsVsEnemies(world.bullets, world.enemies, () => killed++);
  }
  assert.equal(killed, 3, 'pierce 3 bullet should kill exactly 3 of the 4 enemies');
  assert.equal(world.enemies.length, 1);
});

test('contact damage respects the per-enemy hit cooldown and can kill', () => {
  const player = createPlayer('gunner');
  initAttacks(player);
  const tank = createEnemy('tank', player.x, player.y, 1);
  const world = { bullets: [], enemies: [tank] };

  // 1.05 simulated seconds of overlap -> hits at t=0, 0.5, 1.0: exactly 3
  for (let i = 0; i < 63; i++) {
    updateEnemies(world.enemies, player, STEP);
    enemiesVsPlayer(world.enemies, player);
  }
  const maxHp = player.stats.maxHp;
  assert.equal(player.hp, maxHp - 3 * tank.damage, 'expected exactly 3 cooldown-gated hits');

  // and sustained contact eventually kills
  let steps = 0;
  while (player.hp > 0 && steps < 60 * 30) {
    updateEnemies(world.enemies, player, STEP);
    enemiesVsPlayer(world.enemies, player);
    steps++;
  }
  assert.ok(player.hp <= 0, 'sustained contact should kill the player');
});
