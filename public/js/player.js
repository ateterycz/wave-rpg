import { JOBS, ATTRIBUTE_EFFECTS, PLAYER, WORLD, INVENTORY_SIZE, xpForLevel } from './config.js';
import { createInventory, aggregateMods } from './items.js';

export function createPlayer(jobId) {
  const p = {
    jobId,
    x: WORLD.w / 2,
    y: WORLD.h / 2,
    facing: 0,
    shape: PLAYER.shape,
    level: 1,
    xp: 0,
    money: 0,
    inventory: createInventory(INVENTORY_SIZE),
    attributes: {},
    stats: {},
    attacks: [], // filled by attacks.js
    hp: 0,
  };
  recomputeStats(p);
  p.hp = p.stats.maxHp;
  return p;
}

// Effective stats = job base + attribute effects + item mods.
// Attribute points come from: job base + levelGains*(level-1) + item attribute mods.
// "xxxMult" effect keys multiply stat xxx by (1 + total); fireRateMult is kept
// as a stat and divides attack cooldowns in attacks.js.
export function recomputeStats(p) {
  const job = JOBS[p.jobId];
  const attrKeys = Object.keys(job.baseAttributes);
  const itemMods = aggregateMods(p.inventory, attrKeys);

  const attrs = {};
  for (const k of attrKeys) {
    attrs[k] = job.baseAttributes[k] + job.levelGains[k] * (p.level - 1) + (itemMods.attrs[k] ?? 0);
  }

  const stats = { ...job.baseStats };
  const mults = { fireRate: 1 };
  for (const [attr, effects] of Object.entries(ATTRIBUTE_EFFECTS)) {
    for (const [key, perPoint] of Object.entries(effects)) {
      if (key.endsWith('Mult')) {
        const stat = key.slice(0, -4);
        mults[stat] = (mults[stat] ?? 1) + perPoint * attrs[attr];
      } else {
        stats[key] = (stats[key] ?? 0) + perPoint * attrs[attr];
      }
    }
  }
  for (const [key, delta] of Object.entries(itemMods.stats)) {
    stats[key] = (stats[key] ?? 0) + delta;
  }
  for (const [stat, m] of Object.entries(mults)) {
    if (stat === 'fireRate') stats.fireRateMult = m;
    else if (stats[stat] !== undefined) stats[stat] *= m;
  }

  p.attributes = attrs;
  p.stats = stats;
  if (p.hp > stats.maxHp) p.hp = stats.maxHp;
}

// Returns number of levels gained (HUD may want to flash on level-up).
export function gainXp(p, amount) {
  p.xp += amount;
  let levels = 0;
  while (p.xp >= xpForLevel(p.level)) {
    p.xp -= xpForLevel(p.level);
    p.level++;
    levels++;
  }
  if (levels > 0) {
    const oldMax = p.stats.maxHp;
    recomputeStats(p);
    p.hp = Math.min(p.stats.maxHp, p.hp + (p.stats.maxHp - oldMax)); // heal by the gain
  }
  return levels;
}

export function updatePlayer(p, dt, move, aimWorld) {
  p.x = Math.max(p.shape.r, Math.min(WORLD.w - p.shape.r, p.x + move.x * p.stats.speed * dt));
  p.y = Math.max(p.shape.r, Math.min(WORLD.h - p.shape.r, p.y + move.y * p.stats.speed * dt));

  // Rotate facing toward the aim point, capped at turnRate rad/s.
  const target = Math.atan2(aimWorld.y - p.y, aimWorld.x - p.x);
  let diff = target - p.facing;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const maxStep = p.stats.turnRate * dt;
  p.facing += Math.abs(diff) <= maxStep ? diff : Math.sign(diff) * maxStep;
}

export function drawPlayer(ctx, p) {
  ctx.fillStyle = p.color ?? PLAYER.color; // equipped appearance overrides via p.color
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.shape.r, 0, 2 * Math.PI);
  ctx.fill();
  // facing indicator
  ctx.strokeStyle = '#e8e8ee';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(p.x + Math.cos(p.facing) * (p.shape.r - 4), p.y + Math.sin(p.facing) * (p.shape.r - 4));
  ctx.lineTo(p.x + Math.cos(p.facing) * (p.shape.r + 10), p.y + Math.sin(p.facing) * (p.shape.r + 10));
  ctx.stroke();
}
