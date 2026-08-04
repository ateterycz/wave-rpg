import { WAVES } from './config.js';

// Shape-aware overlap tests. Entities are {x, y, shape} where shape is
// {kind:'circle', r} or {kind:'rect', w, h} (axis-aligned, centered on x/y).
// Brute-force pair checks are fine at this scale; if waves ever exceed ~500
// enemies, insert a uniform grid behind these same signatures.

function circleCircle(a, b) {
  const dx = a.x - b.x, dy = a.y - b.y, r = a.shape.r + b.shape.r;
  return dx * dx + dy * dy < r * r;
}

function circleRect(c, r) {
  const hw = r.shape.w / 2, hh = r.shape.h / 2;
  const cx = Math.max(r.x - hw, Math.min(c.x, r.x + hw));
  const cy = Math.max(r.y - hh, Math.min(c.y, r.y + hh));
  const dx = c.x - cx, dy = c.y - cy;
  return dx * dx + dy * dy < c.shape.r * c.shape.r;
}

function rectRect(a, b) {
  return Math.abs(a.x - b.x) < (a.shape.w + b.shape.w) / 2 &&
         Math.abs(a.y - b.y) < (a.shape.h + b.shape.h) / 2;
}

export function overlaps(a, b) {
  if (a.shape.kind === 'circle') {
    return b.shape.kind === 'circle' ? circleCircle(a, b) : circleRect(a, b);
  }
  return b.shape.kind === 'circle' ? circleRect(b, a) : rectRect(a, b);
}

// Bullets damage enemies; each bullet hits a given enemy at most once and
// dies once pierceLeft runs out (bullet.js culls it). onDeath(enemy) grants rewards.
export function bulletsVsEnemies(bullets, enemies, onDeath) {
  for (const b of bullets) {
    if (b.pierceLeft <= 0) continue;
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (b.hitIds.has(e.id) || !overlaps(b, e)) continue;
      b.hitIds.add(e.id);
      b.pierceLeft--;
      e.hp -= b.damage;
      if (e.hp <= 0) {
        enemies.splice(i, 1);
        onDeath(e);
      }
      if (b.pierceLeft <= 0) break;
    }
  }
}

// Contact damage, gated per-enemy so overlap doesn't drain HP every tick.
export function enemiesVsPlayer(enemies, player) {
  for (const e of enemies) {
    if (e.hitCd <= 0 && overlaps(e, player)) {
      player.hp -= e.damage;
      e.hitCd = WAVES.enemyHitCooldown;
    }
  }
}
