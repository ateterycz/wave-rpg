import { ENEMY_TYPES, WAVES, WORLD } from './config.js';
import { createEnemy } from './enemy.js';

export function createWaveState() {
  return { wave: 0, queue: [], spawnTimer: 0 };
}

export function startWave(ws, n, mutatorEffects = {}) {
  ws.wave = n;
  ws.spawnTimer = 0;
  ws.queue = [];
  const available = Object.keys(ENEMY_TYPES).filter(id => ENEMY_TYPES[id].unlockWave <= n);
  const count = Math.round(WAVES.count(n) * (mutatorEffects.countMult ?? 1));
  for (let i = 0; i < count; i++) {
    ws.queue.push(available[Math.floor(Math.random() * available.length)]);
  }
}

function spawnPoint(player) {
  const ang = Math.random() * 2 * Math.PI;
  const margin = WAVES.spawnEdgeMargin;
  return {
    x: Math.max(margin, Math.min(WORLD.w - margin, player.x + Math.cos(ang) * WAVES.spawnDistance)),
    y: Math.max(margin, Math.min(WORLD.h - margin, player.y + Math.sin(ang) * WAVES.spawnDistance)),
  };
}

// Trickle-spawns the queue; returns true when the wave is cleared.
export function updateWave(ws, world, player, dt) {
  if (ws.queue.length > 0) {
    ws.spawnTimer -= dt;
    if (ws.spawnTimer <= 0) {
      const { x, y } = spawnPoint(player);
      world.enemies.push(createEnemy(ws.queue.shift(), x, y, ws.wave, world.mutatorEffects));
      ws.spawnTimer = WAVES.spawnInterval(ws.wave);
    }
  }
  return ws.queue.length === 0 && world.enemies.length === 0;
}
