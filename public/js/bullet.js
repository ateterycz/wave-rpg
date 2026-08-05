import { PLAYER, WORLD } from './config.js';

let nextId = 1;

export function createBullet(p, angle, attackDef) {
  const s = p.stats;
  return {
    id: nextId++,
    x: p.x + Math.cos(angle) * (p.shape.r + PLAYER.muzzleOffset),
    y: p.y + Math.sin(angle) * (p.shape.r + PLAYER.muzzleOffset),
    vx: Math.cos(angle) * s.bulletSpeed,
    vy: Math.sin(angle) * s.bulletSpeed,
    shape: PLAYER.bulletShape,
    damage: s.damage * attackDef.damageMult,
    pierceLeft: s.pierce,
    hitIds: new Set(),
    traveled: 0,
    range: s.bulletRange,
  };
}

export function updateBullets(bullets, dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.traveled += Math.hypot(b.vx, b.vy) * dt;
    if (b.traveled >= b.range || b.pierceLeft <= 0 ||
        b.x < 0 || b.y < 0 || b.x > WORLD.w || b.y > WORLD.h) {
      bullets.splice(i, 1);
    }
  }
}

export function drawBullets(ctx, bullets) {
  ctx.fillStyle = PLAYER.bulletColor;
  for (const b of bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.shape.r, 0, 2 * Math.PI);
    ctx.fill();
  }
}
